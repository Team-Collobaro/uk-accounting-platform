import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import { createServerSupabaseClient, supabaseAdmin } from '../supabase-server'
import { parseBearerHeader, sessionIdFromVerifiedToken } from './session-token'

/**
 * Shared request authentication for API route handlers.
 *
 * Rule:
 *   1. If an Authorization header is present, it is the ONLY credential
 *      considered. It must be a well-formed bearer token that Supabase verifies.
 *      An invalid/expired bearer token is rejected. It never falls back to
 *      cookies, so a broken desktop client can't act as another user via
 *      leftover cookies.
 *   2. Otherwise the existing browser cookie session is used (unchanged web
 *      behaviour).
 *
 * The returned `supabase` client is user-scoped (anon key + the caller's JWT),
 * so queries through it are subject to RLS for that user. Use `supabaseAdmin`
 * only for operations that explicitly check ownership/role on the server.
 *
 * Identity, user ID and session ID are always derived from the verified
 * credential, never from the request body.
 */

export type AuthMethod = 'bearer' | 'cookie'

export interface RequestAuth {
  user: User
  /** User-scoped client. RLS applies as this user. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any>
  method: AuthMethod
  /** Verified access token (bearer, or the cookie session's access token). */
  accessToken: string | null
  /** Supabase auth session ID derived from the verified token. */
  sessionId: string | null
}

export type AuthFailureCode = 'AUTH_REQUIRED' | 'INVALID_TOKEN'

export class RequestAuthError extends Error {
  constructor(public readonly code: AuthFailureCode, message: string) {
    super(message)
    this.name = 'RequestAuthError'
  }
}

// Short-lived in-memory cache of recently verified Bearer JWTs so rapid desktop API calls
// (already verified against Supabase + active_sessions in middleware.ts) avoid redundant auth roundtrips.
const BEARER_CACHE_TTL_MS = 30_000
const BEARER_CACHE_MAX = 256
const verifiedBearerCache = new Map<string, { user: User; expiresAt: number }>()

function bearerTokenExpMs(token: string): number {
  try {
    const part = token.split('.')[1]
    if (!part) return 0
    const payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as { exp?: number }
    return typeof payload.exp === 'number' ? payload.exp * 1000 : 0
  } catch {
    return 0
  }
}

function bearerCacheKey(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

function getCachedBearerUser(token: string): User | null {
  if (process.env.VITEST) return null
  const key = bearerCacheKey(token)
  const entry = verifiedBearerCache.get(key)
  if (!entry) return null
  if (Date.now() >= entry.expiresAt) {
    verifiedBearerCache.delete(key)
    return null
  }
  return entry.user
}

function setCachedBearerUser(token: string, user: User): void {
  if (process.env.VITEST) return
  const jwtExp = bearerTokenExpMs(token)
  const now = Date.now()
  const maxUntil = jwtExp > 0 ? jwtExp - 5_000 : now + BEARER_CACHE_TTL_MS
  const expiresAt = Math.min(now + BEARER_CACHE_TTL_MS, maxUntil)
  if (expiresAt <= now) return
  if (verifiedBearerCache.size >= BEARER_CACHE_MAX) {
    const oldest = verifiedBearerCache.keys().next().value
    if (oldest) verifiedBearerCache.delete(oldest)
  }
  verifiedBearerCache.set(bearerCacheKey(token), { user, expiresAt })
}

function createUserScopedClient(accessToken: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }
  )
}

/**
 * Resolves the authenticated caller.
 * @returns null when no credential is supplied at all (anonymous request).
 * @throws RequestAuthError when a bearer credential is supplied but invalid.
 */
export async function resolveRequestAuth(req: Request): Promise<RequestAuth | null> {
  const bearer = parseBearerHeader(req.headers.get('authorization'))

  if (bearer.kind === 'invalid') {
    throw new RequestAuthError('INVALID_TOKEN', 'Malformed Authorization header')
  }

  if (bearer.kind === 'present') {
    let user = getCachedBearerUser(bearer.token)
    if (!user) {
      const { data, error } = await supabaseAdmin.auth.getUser(bearer.token)
      if (error || !data?.user) {
        throw new RequestAuthError('INVALID_TOKEN', 'Invalid or expired access token')
      }
      user = data.user
      setCachedBearerUser(bearer.token, user)
    }
    return {
      user,
      supabase: createUserScopedClient(bearer.token),
      method: 'bearer',
      accessToken: bearer.token,
      sessionId: sessionIdFromVerifiedToken(bearer.token),
    }
  }

  // No Authorization header: existing browser cookie flow.
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return null

  // getUser() has verified the cookie session's access token with Supabase Auth,
  // so the session_id claim read from that same token is trustworthy.
  const { data: { session } } = await supabase.auth.getSession()
  const accessToken = session?.access_token ?? null

  return {
    user,
    supabase,
    method: 'cookie',
    accessToken,
    sessionId: accessToken ? sessionIdFromVerifiedToken(accessToken) : null,
  }
}

export function unauthorizedResponse(code: AuthFailureCode = 'AUTH_REQUIRED', message = 'Unauthorized') {
  return NextResponse.json({ error: message, code }, { status: 401 })
}

/**
 * Route-handler convenience wrapper.
 *
 *   const auth = await requireRequestUser(req)
 *   if (auth instanceof NextResponse) return auth
 *   const { user, supabase } = auth
 */
export async function requireRequestUser(req: Request): Promise<RequestAuth | NextResponse> {
  try {
    const auth = await resolveRequestAuth(req)
    return auth ?? unauthorizedResponse()
  } catch (err) {
    if (err instanceof RequestAuthError) return unauthorizedResponse(err.code, err.message)
    throw err
  }
}
