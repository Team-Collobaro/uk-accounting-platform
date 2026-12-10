/**
 * Edge-safe helpers for reading Authorization headers and Supabase JWT claims.
 *
 * IMPORTANT: decoding a JWT here does NOT verify it. Only call
 * `sessionIdFromVerifiedToken` after the token has been verified with
 * `supabase.auth.getUser(token)`.
 */

export type BearerParseResult =
  | { kind: 'absent' }
  | { kind: 'invalid' }
  | { kind: 'present'; token: string }

/**
 * Distinguishes "no Authorization header" from "a malformed one". A malformed
 * or empty bearer header must be rejected, never silently treated as absent,
 * otherwise a broken desktop client could fall back to unrelated cookies.
 */
export function parseBearerHeader(value: string | null): BearerParseResult {
  if (value === null) return { kind: 'absent' }
  const match = /^Bearer\s+(\S+)\s*$/i.exec(value)
  if (!match) return { kind: 'invalid' }
  return { kind: 'present', token: match[1] }
}

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  return atob(padded)
}

/** Reads the Supabase `session_id` claim (falls back to `sub`, matching existing behaviour). */
export function sessionIdFromVerifiedToken(token: string): string | null {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    const claims = JSON.parse(decodeBase64Url(payload)) as Record<string, unknown>
    const sessionId = claims.session_id ?? claims.sub
    return typeof sessionId === 'string' && sessionId.length > 0 ? sessionId : null
  } catch {
    return null
  }
}

export type ClientKind = 'browser' | 'desktop' | 'mobile'

/**
 * Client kind is descriptive metadata for audit logs only. It is supplied by
 * the client and must never be used as authorization evidence.
 */
export function parseClientKind(value: string | null | undefined): ClientKind | null {
  if (value === 'desktop' || value === 'browser' || value === 'mobile') return value
  return null
}
