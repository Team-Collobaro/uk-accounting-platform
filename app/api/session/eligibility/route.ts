import { NextRequest, NextResponse } from 'next/server'
import { RequestAuthError, resolveRequestAuth } from '@/lib/auth/request-user'
import { classifyAccount } from '@/lib/auth/account-role'
import { accountRoleDeps } from '@/lib/auth/account-role-deps'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = { 'Cache-Control': 'no-store' }
const reply = (status: number, body: Record<string, unknown>) => NextResponse.json(body, { status, headers: NO_STORE })

/**
 * Desktop student-only product check. Read-only.
 *
 * Verifies the bearer token server-side and classifies THAT token's account only. No query
 * parameter, header or body can name a user or a role. The response says only whether the caller
 * is eligible for the desktop app. It excludes known non-students; it is not a course entitlement
 * and every course route still enforces its own access rules.
 *
 * Lives under the public /api/session prefix (like register and heartbeat) because the check must
 * run before the session is registered; the route verifies the token itself.
 */
export async function GET(req: NextRequest) {
  // Bearer credentials only. Cookie sessions are never accepted here.
  if (!req.headers.get('authorization')) return reply(401, { eligible: false, reason: 'unauthorized' })

  let auth
  try {
    auth = await resolveRequestAuth(req)
  } catch (err) {
    if (err instanceof RequestAuthError) return reply(401, { eligible: false, reason: 'unauthorized' })
    return reply(503, { eligible: false, reason: 'unavailable' })
  }
  if (!auth || auth.method !== 'bearer') return reply(401, { eligible: false, reason: 'unauthorized' })

  try {
    const result = await classifyAccount(auth.user, accountRoleDeps)
    if (result.status === 'unavailable') return reply(503, { eligible: false, reason: 'unavailable' })
    if (result.role === 'student') return reply(200, { eligible: true, role: 'student' })
    // The caller is not told whether they are an administrator or an employer.
    return reply(200, { eligible: false, reason: 'not_student' })
  } catch {
    return reply(503, { eligible: false, reason: 'unavailable' })
  }
}
