import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({
  requireSuperAdminUser: vi.fn(),
  listUsers: vi.fn(),
  upsert: vi.fn(),
  updateUserById: vi.fn(),
}))
vi.mock('@/lib/superadmin', () => ({ requireSuperAdminUser: h.requireSuperAdminUser }))
vi.mock('@/lib/supabase-server', () => ({
  supabaseAdmin: {
    auth: { admin: { listUsers: h.listUsers, updateUserById: h.updateUserById } },
    from: () => ({ upsert: h.upsert }),
  },
}))

import { POST } from './route'

const promote = (adminEmail: string) => new NextRequest('http://localhost/api/superadmin/actions', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'promote_admin', adminEmail }),
})

beforeEach(() => {
  Object.values(h).forEach(f => f.mockReset())
  h.requireSuperAdminUser.mockResolvedValue({ email: 'ops@example.test' })
  h.listUsers.mockResolvedValue({ data: { users: [{ id: 'u2', email: 'new.admin@example.test', user_metadata: { name: 'New' } }] } })
  h.updateUserById.mockResolvedValue({ error: null })
})

describe('promote_admin', () => {
  it('rejects callers who are not administrators before touching anything', async () => {
    h.requireSuperAdminUser.mockResolvedValue(null)
    const res = await POST(promote('new.admin@example.test'))
    expect(res.status).toBe(403)
    expect(h.listUsers).not.toHaveBeenCalled()
    expect(h.upsert).not.toHaveBeenCalled()
    expect(h.updateUserById).not.toHaveBeenCalled()
  })

  it('records the appointment in the protected superadmins table', async () => {
    h.upsert.mockResolvedValue({ error: null })
    const res = await POST(promote('New.Admin@example.test'))
    expect(res.status).toBe(200)
    expect(h.upsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'u2', email: 'new.admin@example.test' }), { onConflict: 'user_id' })
  })

  it('fails when the table is missing instead of reporting success on metadata alone', async () => {
    h.upsert.mockResolvedValue({ error: { code: 'PGRST205', message: 'table not found' } })
    const res = await POST(promote('new.admin@example.test'))
    expect(res.status).toBe(500)
    expect(h.updateUserById).not.toHaveBeenCalled()
  })
})
