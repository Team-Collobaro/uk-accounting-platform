import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

// Every way the old route could mutate state is a spy. None of them may ever be called.
const spies = vi.hoisted(() => ({
  imported: false,
  listUsers: vi.fn(), createUser: vi.fn(), updateUserById: vi.fn(), deleteUser: vi.fn(), getUserById: vi.fn(),
  signInWithPassword: vi.fn(), resetPasswordForEmail: vi.fn(),
  upsert: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn(), select: vi.fn(),
}))
vi.mock('@/lib/supabase-server', () => {
  spies.imported = true
  const table = { upsert: spies.upsert, insert: spies.insert, update: spies.update, delete: spies.delete, select: spies.select }
  return {
    supabaseAdmin: {
      auth: { admin: { listUsers: spies.listUsers, createUser: spies.createUser, updateUserById: spies.updateUserById, deleteUser: spies.deleteUser, getUserById: spies.getUserById },
              signInWithPassword: spies.signInWithPassword, resetPasswordForEmail: spies.resetPasswordForEmail },
      from: () => table,
    },
    createServerSupabaseClient: vi.fn(),
  }
})

import * as route from './route'

// The route takes no arguments on purpose. Tests still hand it a request to prove the input is ignored.
const callPost = route.POST as unknown as (req?: Request) => Promise<Response>

const mutators = [
  'listUsers', 'createUser', 'updateUserById', 'deleteUser', 'getUserById', 'signInWithPassword',
  'resetPasswordForEmail', 'upsert', 'insert', 'update', 'delete', 'select',
] as const

function post(body: unknown) {
  return new Request('http://localhost/api/superadmin/setup', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
}

beforeEach(() => { for (const m of mutators) spies[m].mockReset() })

describe('/api/superadmin/setup is disabled', () => {
  it('returns 410 with a fixed message and never echoes input', async () => {
    const res = await callPost(post({ email: 'naja@teamcollaboro.com', password: 'a-new-password' }))
    expect(res.status).toBe(410)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const text = await res.text()
    expect(JSON.parse(text)).toEqual({ error: 'This endpoint has been disabled.' })
    expect(text).not.toContain('naja')
    expect(text).not.toContain('a-new-password')
  })

  it('never mutates accounts or database records, for allowlisted or arbitrary emails', async () => {
    for (const email of ['naja@teamcollaboro.com', 'admin@example.test', 'anyone@example.test']) {
      const res = await callPost(post({ email, password: 'correct-horse-battery' }))
      expect(res.status).toBe(410)
    }
    for (const m of mutators) expect(spies[m], m).not.toHaveBeenCalled()
  })

  it('does not read the request body', async () => {
    const req = post({ email: 'naja@teamcollaboro.com', password: 'x'.repeat(12) })
    await callPost()
    await callPost(req)
    expect(req.bodyUsed).toBe(false)
  })

  it('does not even load the Supabase server module', () => {
    expect(spies.imported).toBe(false)
  })

  it('exports only POST', () => {
    const methods = Object.keys(route).filter(k => ['GET', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].includes(k))
    expect(methods).toEqual([])
  })

  it('static: route source has no account or database operations (guards against re-adding them)', () => {
    // Comments may describe the old behaviour; only executable code is inspected.
    const src = fs.readFileSync(path.join(__dirname, 'route.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
    for (const needle of ['supabase-server', 'supabaseAdmin', 'listUsers', 'createUser', 'updateUserById', 'deleteUser', 'upsert', 'password']) {
      expect(src.includes(needle), needle).toBe(false)
    }
  })
})
