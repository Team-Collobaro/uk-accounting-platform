import { describe, it, expect, vi } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { classifyAccount, type AccountRoleDeps } from './account-role'

function user(over: Record<string, unknown> = {}): User {
  return {
    id: 'u1', email: 'learner@example.test', email_confirmed_at: '2026-01-01T00:00:00Z',
    aud: 'authenticated', created_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, ...over,
  } as unknown as User
}

function deps(over: Partial<AccountRoleDeps> = {}) {
  return {
    adminEmails: vi.fn(() => ['ops@example.test']),
    isSuperadminRecord: vi.fn(async () => false),
    ownsEmployerRecord: vi.fn(async () => false),
    hasLegacyEmployerRecord: vi.fn(async () => false),
    ...over,
  } satisfies AccountRoleDeps
}
const boom = () => Promise.reject(new Error('lookup failed'))

describe('classifyAccount: learners', () => {
  it('treats an ordinary account with no privileged evidence as a learner (exclusion check only)', async () => {
    expect(await classifyAccount(user(), deps())).toEqual({ status: 'classified', role: 'student' })
  })

  it('keeps an employer-sponsored student eligible (employer_id metadata, no employers row)', async () => {
    const sponsored = user({ user_metadata: { employer_id: 'emp-1', role: 'student' } })
    expect(await classifyAccount(sponsored, deps())).toEqual({ status: 'classified', role: 'student' })
  })

  it('accepts a recognised app_metadata learner role', async () => {
    expect(await classifyAccount(user({ app_metadata: { role: 'student' } }), deps())).toEqual({ status: 'classified', role: 'student' })
  })
})

describe('classifyAccount: administrators', () => {
  it('admin by email allowlist (case-insensitive), without touching the database', async () => {
    const d = deps()
    expect(await classifyAccount(user({ email: 'OPS@Example.test' }), d)).toEqual({ status: 'classified', role: 'admin' })
    expect(d.isSuperadminRecord).not.toHaveBeenCalled()
  })
  it('admin by server-managed app_metadata', async () => {
    expect(await classifyAccount(user({ app_metadata: { role: 'superadmin' } }), deps())).toEqual({ status: 'classified', role: 'admin' })
  })
  it('admin by superadmins table membership', async () => {
    const d = deps({ isSuperadminRecord: vi.fn(async () => true) })
    expect(await classifyAccount(user(), d)).toEqual({ status: 'classified', role: 'admin' })
    expect(d.isSuperadminRecord).toHaveBeenCalledWith('u1')
  })
})

describe('classifyAccount: employers', () => {
  it('employer by ownership of an employers row', async () => {
    expect(await classifyAccount(user(), deps({ ownsEmployerRecord: vi.fn(async () => true) }))).toEqual({ status: 'classified', role: 'employer' })
  })
  it('employer by server-managed app_metadata', async () => {
    expect(await classifyAccount(user({ app_metadata: { role: 'employer' } }), deps())).toEqual({ status: 'classified', role: 'employer' })
  })
  it('legacy employer: null-owner record matching the verified, lower-cased email', async () => {
    const d = deps({ hasLegacyEmployerRecord: vi.fn(async () => true) })
    expect(await classifyAccount(user({ email: 'Boss@Company.TEST' }), d)).toEqual({ status: 'classified', role: 'employer' })
    expect(d.hasLegacyEmployerRecord).toHaveBeenCalledWith('boss@company.test')
  })
  it('does not use the legacy email match for an unverified email', async () => {
    const d = deps({ hasLegacyEmployerRecord: vi.fn(async () => true) })
    expect(await classifyAccount(user({ email_confirmed_at: null }), d)).toEqual({ status: 'classified', role: 'student' })
    expect(d.hasLegacyEmployerRecord).not.toHaveBeenCalled()
  })
})

describe('classifyAccount: precedence and forged data', () => {
  it('admin outranks employer when both kinds of evidence exist', async () => {
    const d = deps({ isSuperadminRecord: vi.fn(async () => true), ownsEmployerRecord: vi.fn(async () => true) })
    expect(await classifyAccount(user(), d)).toEqual({ status: 'classified', role: 'admin' })
  })
  it('allowlisted admin who also owns an employer record is an admin', async () => {
    const d = deps({ ownsEmployerRecord: vi.fn(async () => true) })
    expect(await classifyAccount(user({ email: 'ops@example.test' }), d)).toEqual({ status: 'classified', role: 'admin' })
  })

  for (const forged of ['superadmin', 'employer', 'admin']) {
    it(`ignores forged user_metadata.role = ${forged}`, async () => {
      expect(await classifyAccount(user({ user_metadata: { role: forged } }), deps())).toEqual({ status: 'classified', role: 'student' })
    })
  }

  it('never grants anything for admin-like email prefixes', async () => {
    for (const email of ['admin@example.test', 'superadmin@example.test', 'administrator@example.test']) {
      expect(await classifyAccount(user({ email }), deps())).toEqual({ status: 'classified', role: 'student' })
    }
  })
})

describe('classifyAccount: failures are never silently a learner', () => {
  for (const role of ['owner', 'Admin', 'admin', 'teacher', 'STUDENT', ' ', 0, 1, true, {}, []]) {
    it(`unknown app_metadata role ${JSON.stringify(role)} is unavailable`, async () => {
      expect(await classifyAccount(user({ app_metadata: { role } }), deps())).toEqual({ status: 'unavailable', reason: 'unknown_app_role' })
    })
  }
  it('treats an empty or absent app_metadata role as no role', async () => {
    expect((await classifyAccount(user({ app_metadata: { role: '' } }), deps())).status).toBe('classified')
    expect((await classifyAccount(user({ app_metadata: { role: null } }), deps())).status).toBe('classified')
  })

  const lookups = ['isSuperadminRecord', 'ownsEmployerRecord', 'hasLegacyEmployerRecord'] as const
  for (const name of lookups) {
    it(`${name} failing with no other evidence is unavailable`, async () => {
      expect(await classifyAccount(user(), deps({ [name]: boom }))).toEqual({ status: 'unavailable', reason: 'lookup_failed' })
    })
    it(`${name} throwing synchronously is unavailable`, async () => {
      expect(await classifyAccount(user(), deps({ [name]: () => { throw new Error('sync') } }))).toEqual({ status: 'unavailable', reason: 'lookup_failed' })
    })
  }

  it('a failed lookup does not hide admin evidence found by another lookup', async () => {
    const d = deps({ isSuperadminRecord: vi.fn(async () => true), ownsEmployerRecord: boom })
    expect(await classifyAccount(user(), d)).toEqual({ status: 'classified', role: 'admin' })
  })
  it('confirmed employer evidence is a definitive exclusion even if the admin lookup failed', async () => {
    const d = deps({ isSuperadminRecord: boom, ownsEmployerRecord: vi.fn(async () => true) })
    expect(await classifyAccount(user(), d)).toEqual({ status: 'classified', role: 'employer' })
  })
  it('a failing allowlist read is unavailable', async () => {
    expect(await classifyAccount(user(), deps({ adminEmails: () => { throw new Error('config') } }))).toEqual({ status: 'unavailable', reason: 'lookup_failed' })
  })
  it('an account with no email cannot be classified', async () => {
    expect(await classifyAccount(user({ email: undefined }), deps())).toEqual({ status: 'unavailable', reason: 'no_email' })
    expect(await classifyAccount(user({ email: '   ' }), deps())).toEqual({ status: 'unavailable', reason: 'no_email' })
  })
})
