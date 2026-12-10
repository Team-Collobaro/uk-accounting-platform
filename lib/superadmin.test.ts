import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { User } from '@supabase/supabase-js'

// supabase-server is replaced entirely: no network, no database.
const db = vi.hoisted(() => ({
  lookup: vi.fn(),
  tables: [] as string[],
}))
vi.mock('@/lib/supabase-server', () => ({
  supabaseAdmin: {
    from: (table: string) => {
      db.tables.push(table)
      return { select: () => ({ eq: (column: string, value: string) => ({ maybeSingle: () => db.lookup(table, column, value) }) }) }
    },
  },
  createServerSupabaseClient: vi.fn(),
}))

import { getSuperAdminEmails, isSuperAdmin } from './superadmin'

function user(over: Partial<Omit<User, 'email'>> & { email?: string | null } = {}): User {
  return {
    id: 'user-1',
    email: 'someone@example.test',
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00Z',
    app_metadata: {},
    user_metadata: {},
    ...over,
  } as User
}

beforeEach(() => {
  db.tables.length = 0
  db.lookup.mockReset()
  db.lookup.mockResolvedValue({ data: null, error: null })
  delete process.env.SUPERADMIN_EMAILS
})
afterEach(() => { vi.unstubAllEnvs() })

describe('isSuperAdmin: forged editable metadata', () => {
  it('does not grant access for user_metadata.role = superadmin', async () => {
    expect(await isSuperAdmin(user({ user_metadata: { role: 'superadmin' } }))).toBe(false)
  })

  it('still denies when the forged metadata is combined with a failing table lookup', async () => {
    db.lookup.mockResolvedValue({ data: null, error: { message: 'relation does not exist' } })
    expect(await isSuperAdmin(user({ user_metadata: { role: 'superadmin' } }))).toBe(false)
  })

  it('ignores user_metadata even when app_metadata says something else', async () => {
    expect(await isSuperAdmin(user({ user_metadata: { role: 'superadmin' }, app_metadata: { role: 'employer' } }))).toBe(false)
  })
})

describe('isSuperAdmin: admin-like email prefixes', () => {
  const emails = ['admin@example.test', 'superadmin@example.test', 'administrator@example.test', 'Admin.Support@Example.test']

  for (const env of ['development', 'test', 'production']) {
    it(`grants nothing in NODE_ENV=${env}`, async () => {
      vi.stubEnv('NODE_ENV', env)
      for (const email of emails) {
        expect(await isSuperAdmin(user({ email }))).toBe(false)
      }
    })
  }
})

describe('isSuperAdmin: legitimate protected evidence still works', () => {
  it('grants access to an email on the SUPERADMIN_EMAILS allowlist (case-insensitive)', async () => {
    process.env.SUPERADMIN_EMAILS = ' Ops@Example.test , other@example.test '
    expect(await isSuperAdmin(user({ email: 'ops@example.test' }))).toBe(true)
    expect(await isSuperAdmin(user({ email: 'OTHER@example.test' }))).toBe(true)
  })

  it('keeps the existing built-in allowlisted address', async () => {
    expect(await isSuperAdmin(user({ email: 'naja@teamcollaboro.com' }))).toBe(true)
  })

  it('grants access for server-managed app_metadata.role = superadmin', async () => {
    expect(await isSuperAdmin(user({ app_metadata: { role: 'superadmin' } }))).toBe(true)
  })

  it('grants access when the superadmins table has a row for the user id', async () => {
    db.lookup.mockResolvedValue({ data: { user_id: 'user-1' }, error: null })
    expect(await isSuperAdmin(user())).toBe(true)
    expect(db.lookup).toHaveBeenCalledWith('superadmins', 'user_id', 'user-1')
  })

  it('does not treat an absent table row as access', async () => {
    expect(await isSuperAdmin(user())).toBe(false)
  })
})

describe('isSuperAdmin: failures never grant access', () => {
  it('denies when the lookup returns an error', async () => {
    db.lookup.mockResolvedValue({ data: { user_id: 'user-1' }, error: { message: 'boom' } })
    expect(await isSuperAdmin(user())).toBe(false)
  })

  it('denies when the lookup throws', async () => {
    db.lookup.mockRejectedValue(new Error('network down'))
    expect(await isSuperAdmin(user())).toBe(false)
  })

  it('denies a missing user or a user without an email, without querying', async () => {
    expect(await isSuperAdmin(null)).toBe(false)
    expect(await isSuperAdmin(user({ email: null }))).toBe(false)
    expect(db.tables).toEqual([])
  })
})

describe('allowlist is not expanded', () => {
  it('is exactly SUPERADMIN_EMAILS plus the one built-in address', () => {
    process.env.SUPERADMIN_EMAILS = 'a@example.test, b@example.test'
    expect(getSuperAdminEmails().sort()).toEqual(['a@example.test', 'b@example.test', 'naja@teamcollaboro.com'])
  })

  it('is only the built-in address when the variable is unset', () => {
    expect(getSuperAdminEmails()).toEqual(['naja@teamcollaboro.com'])
  })
})
