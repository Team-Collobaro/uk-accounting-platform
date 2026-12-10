import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => {
  class RequestAuthError extends Error { code = 'INVALID_TOKEN' }
  return {
    RequestAuthError,
    resolveRequestAuth: vi.fn(),
    deps: {
      adminEmails: vi.fn(() => ['ops@example.test']),
      isSuperadminRecord: vi.fn(),
      ownsEmployerRecord: vi.fn(),
      hasLegacyEmployerRecord: vi.fn(),
    },
  }
})
vi.mock('@/lib/auth/request-user', () => ({ resolveRequestAuth: h.resolveRequestAuth, RequestAuthError: h.RequestAuthError }))
vi.mock('@/lib/auth/account-role-deps', () => ({ accountRoleDeps: h.deps }))

import { GET } from './route'

const req = (headers: Record<string, string> = { authorization: 'Bearer token' }, url = 'http://localhost/api/session/eligibility') =>
  new NextRequest(url, { method: 'GET', headers })
const as = (over: Record<string, unknown> = {}, method: 'bearer' | 'cookie' = 'bearer') =>
  h.resolveRequestAuth.mockResolvedValue({ method, user: { id: 'token-user', email: 'learner@example.test', email_confirmed_at: '2026-01-01', app_metadata: {}, user_metadata: {}, ...over } })

beforeEach(() => {
  h.resolveRequestAuth.mockReset()
  h.deps.adminEmails.mockClear()
  h.deps.isSuperadminRecord.mockReset().mockResolvedValue(false)
  h.deps.ownsEmployerRecord.mockReset().mockResolvedValue(false)
  h.deps.hasLegacyEmployerRecord.mockReset().mockResolvedValue(false)
})

async function call(r = req()) {
  const res = await GET(r)
  return { status: res.status, cache: res.headers.get('cache-control'), body: await res.json() }
}

describe('GET /api/session/eligibility: authentication', () => {
  it('401 without an Authorization header, and never calls the verifier', async () => {
    const out = await call(req({}))
    expect(out).toEqual({ status: 401, cache: 'no-store', body: { eligible: false, reason: 'unauthorized' } })
    expect(h.resolveRequestAuth).not.toHaveBeenCalled()
  })
  it('401 for an invalid or expired token', async () => {
    h.resolveRequestAuth.mockRejectedValue(new h.RequestAuthError('bad'))
    expect(await call()).toEqual({ status: 401, cache: 'no-store', body: { eligible: false, reason: 'unauthorized' } })
  })
  it('401 when the verifier returns nothing, or a cookie session', async () => {
    h.resolveRequestAuth.mockResolvedValue(null)
    expect((await call()).status).toBe(401)
    as({}, 'cookie')
    expect((await call()).status).toBe(401)
  })
  it('503 when verification itself fails unexpectedly', async () => {
    h.resolveRequestAuth.mockRejectedValue(new Error('network'))
    expect(await call()).toEqual({ status: 503, cache: 'no-store', body: { eligible: false, reason: 'unavailable' } })
  })
})

describe('GET /api/session/eligibility: classification outcomes', () => {
  it('ordinary student is eligible', async () => {
    as()
    expect(await call()).toEqual({ status: 200, cache: 'no-store', body: { eligible: true, role: 'student' } })
  })
  it('employer-sponsored student is eligible', async () => {
    as({ user_metadata: { employer_id: 'emp-1', role: 'student' } })
    expect((await call()).body).toEqual({ eligible: true, role: 'student' })
  })
  it('forged user_metadata does not change the answer', async () => {
    as({ user_metadata: { role: 'superadmin' } })
    expect((await call()).body).toEqual({ eligible: true, role: 'student' })
  })

  const notStudent = { status: 200, cache: 'no-store', body: { eligible: false, reason: 'not_student' } }
  it('administrator (allowlist) is not eligible, and the caller is not told which role', async () => {
    as({ email: 'ops@example.test' })
    expect(await call()).toEqual(notStudent)
  })
  it('administrator (protected table) is not eligible', async () => {
    as(); h.deps.isSuperadminRecord.mockResolvedValue(true)
    expect(await call()).toEqual(notStudent)
  })
  it('employer is not eligible', async () => {
    as(); h.deps.ownsEmployerRecord.mockResolvedValue(true)
    expect(await call()).toEqual(notStudent)
  })
  it('legacy employer (null owner, verified email) is not eligible', async () => {
    as(); h.deps.hasLegacyEmployerRecord.mockResolvedValue(true)
    expect(await call()).toEqual(notStudent)
  })
  it('mixed-role evidence is not eligible', async () => {
    as(); h.deps.isSuperadminRecord.mockResolvedValue(true); h.deps.ownsEmployerRecord.mockResolvedValue(true)
    expect(await call()).toEqual(notStudent)
  })
  it('unknown app_metadata role is unavailable, not a learner', async () => {
    as({ app_metadata: { role: 'owner' } })
    expect(await call()).toEqual({ status: 503, cache: 'no-store', body: { eligible: false, reason: 'unavailable' } })
  })
  it('an evidence lookup failure is unavailable, not a learner', async () => {
    as(); h.deps.ownsEmployerRecord.mockRejectedValue(new Error('db down'))
    expect(await call()).toEqual({ status: 503, cache: 'no-store', body: { eligible: false, reason: 'unavailable' } })
  })
})

describe('GET /api/session/eligibility: caller cannot choose the subject', () => {
  it('classifies the token user and ignores user, role and id supplied in the query', async () => {
    as({ id: 'token-user' })
    const out = await call(req({ authorization: 'Bearer token' }, 'http://localhost/api/session/eligibility?userId=someone-else&id=admin&role=superadmin&email=ops@example.test'))
    expect(out.body).toEqual({ eligible: true, role: 'student' })
    expect(h.deps.isSuperadminRecord).toHaveBeenCalledWith('token-user')
    expect(h.deps.ownsEmployerRecord).toHaveBeenCalledWith('token-user')
  })
  it('never echoes caller data in the response', async () => {
    as({ email: 'ops@example.test' })
    const out = await call()
    expect(JSON.stringify(out.body)).not.toContain('ops@example.test')
    expect(Object.keys(out.body).sort()).toEqual(['eligible', 'reason'])
  })
})
