import { describe, it, expect, vi, beforeEach } from 'vitest'

// Records the query each lookup builds against a mocked service-role client. No database.
const q = vi.hoisted(() => ({ calls: [] as Array<[string, ...unknown[]]>, result: { data: null as unknown, error: null as unknown } }))
vi.mock('@/lib/supabase-server', () => {
  const chain: Record<string, unknown> = {}
  const record = (name: string) => (...args: unknown[]) => { q.calls.push([name, ...args]); return chain }
  for (const m of ['select', 'eq', 'is', 'ilike', 'limit']) chain[m] = record(m)
  chain.maybeSingle = () => { q.calls.push(['maybeSingle']); return Promise.resolve(q.result) }
  chain.then = (res: (v: unknown) => unknown) => Promise.resolve(q.result).then(res)
  return { supabaseAdmin: { from: (t: string) => { q.calls.push(['from', t]); return chain } }, createServerSupabaseClient: vi.fn() }
})

import { accountRoleDeps } from './account-role-deps'

beforeEach(() => { q.calls.length = 0; q.result = { data: null, error: null } })

describe('account-role-deps queries', () => {
  it('superadmin membership: superadmins table, by user_id', async () => {
    q.result = { data: { user_id: 'u1' }, error: null }
    expect(await accountRoleDeps.isSuperadminRecord('u1')).toBe(true)
    expect(q.calls).toContainEqual(['from', 'superadmins'])
    expect(q.calls).toContainEqual(['eq', 'user_id', 'u1'])
  })

  it('employer ownership: employers table, by owner_id', async () => {
    q.result = { data: [{ id: 'e1' }], error: null }
    expect(await accountRoleDeps.ownsEmployerRecord('u1')).toBe(true)
    expect(q.calls).toContainEqual(['from', 'employers'])
    expect(q.calls).toContainEqual(['eq', 'owner_id', 'u1'])
  })

  it('legacy employer: only rows with a NULL owner_id, matched on the email literally', async () => {
    q.result = { data: [{ id: 'e1' }], error: null }
    expect(await accountRoleDeps.hasLegacyEmployerRecord('a_b%c@example.test')).toBe(true)
    expect(q.calls).toContainEqual(['is', 'owner_id', null])
    expect(q.calls).toContainEqual(['ilike', 'email', 'a\\_b\\%c@example.test'])
  })

  it('returns false when nothing matches', async () => {
    expect(await accountRoleDeps.isSuperadminRecord('u1')).toBe(false)
    q.result = { data: [], error: null }
    expect(await accountRoleDeps.ownsEmployerRecord('u1')).toBe(false)
    expect(await accountRoleDeps.hasLegacyEmployerRecord('a@example.test')).toBe(false)
  })

  it('throws on any lookup error instead of answering false', async () => {
    q.result = { data: null, error: { message: 'boom' } }
    await expect(accountRoleDeps.isSuperadminRecord('u1')).rejects.toBeTruthy()
    await expect(accountRoleDeps.ownsEmployerRecord('u1')).rejects.toBeTruthy()
    await expect(accountRoleDeps.hasLegacyEmployerRecord('a@example.test')).rejects.toBeTruthy()
  })

  it('reuses the existing allowlist without extending it', () => {
    delete process.env.SUPERADMIN_EMAILS
    expect(accountRoleDeps.adminEmails()).toEqual(['naja@teamcollaboro.com'])
  })
})
