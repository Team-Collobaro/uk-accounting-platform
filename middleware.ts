import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'
import { applyCorsHeaders } from '@/lib/http/cors'
import { parseBearerHeader, sessionIdFromVerifiedToken, type BearerParseResult } from '@/lib/auth/session-token'

// Public paths — no auth required
function isPublicPath(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/index.html' ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/verify') ||
    pathname.startsWith('/api/verify') ||
    pathname.startsWith('/api/webhook') ||
    pathname.startsWith('/api/proctor-session') ||
    pathname.startsWith('/api/session') ||
    pathname.startsWith('/api/dev-config') ||
    pathname.startsWith('/api/proctor-analyze') ||
    pathname.startsWith('/api/inngest') ||
    pathname.startsWith('/downloads/') ||
    pathname.startsWith('/download') ||
    pathname.startsWith('/_next') ||
    pathname === '/kokoro-worker.js' ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/update-password') ||
    pathname.startsWith('/auth/callback') ||
    pathname.startsWith('/employers') ||
    pathname.startsWith('/api/employers/public') ||
    pathname.startsWith('/superadmin/login') ||
    pathname.startsWith('/api/superadmin')
  )
}

function apiError(status: number, code: string, error: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error, code, ...extra }, { status })
}

/**
 * Bearer-authenticated API requests (desktop client). Mirrors the cookie
 * path: verify identity server-side, then enforce the single student session.
 *
 * Session rule for bearer callers: the token's session must be one of the
 * user's currently registered active sessions. Desktop shares the `web` slot,
 * so a newer browser login supersedes the desktop session and vice versa.
 * The desktop client must call /api/session/register right after sign-in.
 * Route handlers still re-verify the token; this is not the only check.
 */
async function handleBearerApiRequest(
  request: NextRequest,
  pathname: string,
  bearer: Exclude<BearerParseResult, { kind: 'absent' }>
): Promise<NextResponse> {
  // Public endpoints (session register/heartbeat, mobile proctoring) verify
  // the bearer token themselves.
  if (isPublicPath(pathname)) return NextResponse.next({ request })

  if (bearer.kind === 'invalid') {
    return apiError(401, 'INVALID_TOKEN', 'Malformed Authorization header')
  }

  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${bearer.token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }
  )

  const { data: { user }, error: userError } = await client.auth.getUser(bearer.token)
  if (userError || !user) {
    return apiError(401, 'INVALID_TOKEN', 'Invalid or expired access token')
  }

  const sessionId = sessionIdFromVerifiedToken(bearer.token)
  try {
    const { data: rows, error: rowsError } = await client
      .from('active_sessions')
      .select('session_id')
      .eq('user_id', user.id)

    if (!rowsError) {
      if (!rows || rows.length === 0) {
        return apiError(409, 'SESSION_NOT_REGISTERED', 'Register this session before calling the API.', {
          reason: 'not_registered',
        })
      }
      if (!sessionId || !rows.some((row: { session_id: string }) => row.session_id === sessionId)) {
        return apiError(409, 'SESSION_SUPERSEDED', 'Your account was logged in from another device or window.', {
          reason: 'superseded',
        })
      }
    }
  } catch {
    // Table not migrated or transient error: fail open, matching the cookie path.
  }

  return NextResponse.next({ request })
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Normalize Tauri or web /index.html requests to root /
  if (pathname === '/index.html') {
    const rootUrl = request.nextUrl.clone()
    rootUrl.pathname = '/'
    return NextResponse.redirect(rootUrl)
  }

  const isApi = pathname.startsWith('/api/')
  const origin = request.headers.get('origin')
  const finalize = (response: NextResponse) => {
    if (isApi) applyCorsHeaders(response.headers, origin, pathname)
    return response
  }

  // CORS preflight must be answered before any auth/redirect logic.
  if (isApi && request.method === 'OPTIONS') {
    return finalize(new NextResponse(null, { status: 204 }))
  }

  // An Authorization header is the only credential considered when present.
  if (isApi) {
    const bearer = parseBearerHeader(request.headers.get('authorization'))
    if (bearer.kind !== 'absent') {
      return finalize(await handleBearerApiRequest(request, pathname, bearer))
    }
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet: { name: string; value: string; options?: Record<string, unknown> }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options as Parameters<typeof supabaseResponse.cookies.set>[2])
          )
        },
      },
    }
  )

  if (isPublicPath(pathname)) {
    return finalize(supabaseResponse)
  }

  // Refresh session & authenticate user with Supabase server
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    // API callers get a JSON status, never an HTML login redirect.
    if (isApi) return finalize(apiError(401, 'AUTH_REQUIRED', 'Unauthorized'))
    const loginUrl = request.nextUrl.clone()
    loginUrl.pathname = '/login'
    loginUrl.searchParams.set('redirectTo', pathname)
    if (pathname.startsWith('/superadmin')) {
      loginUrl.searchParams.set('role', 'admin')
    }
    return NextResponse.redirect(loginUrl)
  }

  // Single active session enforcement: applies to students only
  const role = user.user_metadata?.role ?? user.app_metadata?.role
  const isStudent = role !== 'employer' && role !== 'superadmin' && !user.email?.toLowerCase().startsWith('superadmin') && !user.email?.toLowerCase().startsWith('admin')

  if (isStudent) {
    const { data: sessionData } = await supabase.auth.getSession()
    const accessToken = sessionData.session?.access_token
    let sessionId: string | null = null

    if (accessToken) {
      try {
        const tokenPart = accessToken.split('.')[1]
        if (tokenPart) {
          const payload = JSON.parse(Buffer.from(tokenPart, 'base64').toString('utf-8'))
          sessionId = (payload.session_id as string) ?? (payload.sub as string) ?? null
        }
      } catch {
        // ignore decode error
      }
    }

    if (sessionId) {
      try {
        const { data: activeRow, error: sessionErr } = await supabase
          .from('active_sessions')
          .select('session_id')
          .eq('user_id', user.id)
          .eq('platform', 'web')
          .maybeSingle()

        if (!sessionErr && activeRow) {
          if (activeRow.session_id !== sessionId) {
            // A newer web login occurred elsewhere. Invalidate this session!
            const loginUrl = request.nextUrl.clone()
            loginUrl.pathname = '/login'
            loginUrl.searchParams.set('reason', 'signed_in_elsewhere')
            const redirectResponse = isApi
              ? apiError(409, 'SESSION_SUPERSEDED', 'Your account was logged in from another device or window.', {
                  reason: 'superseded',
                })
              : NextResponse.redirect(loginUrl)
            // Clear session cookies on redirect
            request.cookies.getAll().forEach(c => {
              if (c.name.includes('supabase') || c.name.includes('sb-')) {
                redirectResponse.cookies.delete(c.name)
              }
            })
            return finalize(redirectResponse)
          }
        } else if (!sessionErr && !activeRow) {
          // Rollout migration: Register existing active session automatically
          const forwarded = request.headers.get('x-forwarded-for')
          const ip = (forwarded ? forwarded.split(',')[0].trim() : null) ?? request.headers.get('x-real-ip') ?? '127.0.0.1'
          const country = request.headers.get('x-vercel-ip-country') ?? null
          const city = request.headers.get('x-vercel-ip-city') ?? null
          const userAgent = request.headers.get('user-agent') ?? 'unknown'

          await supabase.from('active_sessions').insert({
            user_id: user.id,
            platform: 'web',
            session_id: sessionId,
            current_ip: ip,
            current_country: country,
            current_city: city,
            user_agent: userAgent,
          })
        }
      } catch {
        // If table is not migrated yet or network transient error, fail open to avoid student lockout
      }
    }
  }

  return finalize(supabaseResponse)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
