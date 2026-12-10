import { describe, it, expect, vi, beforeEach } from 'vitest'
import { resolveRequestAuth, requireRequestUser, RequestAuthError } from './request-user'
import { NextResponse } from 'next/server'

vi.mock('../supabase-server', () => {
  return {
    createServerSupabaseClient: vi.fn(),
    supabaseAdmin: {
      auth: {
        getUser: vi.fn(),
      },
    },
  }
})

import { createServerSupabaseClient, supabaseAdmin } from '../supabase-server'

describe('resolveRequestAuth & requireRequestUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-test'
  })

  it('rejects malformed Bearer headers and does NOT fall back to cookies', async () => {
    const req = new Request('https://api.ukati.ac.uk/api/chat', {
      headers: { Authorization: 'Bearer' },
    })

    await expect(resolveRequestAuth(req)).rejects.toThrow(RequestAuthError)
    expect(createServerSupabaseClient).not.toHaveBeenCalled()

    const res = await requireRequestUser(req)
    expect(res).toBeInstanceOf(NextResponse)
    const json = await (res as NextResponse).json()
    expect(json.code).toBe('INVALID_TOKEN')
  })

  it('authenticates valid Bearer tokens and returns user-scoped supabase client', async () => {
    const claims = { sub: 'student-uuid-1', session_id: 'session-uuid-1' }
    const token = `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`

    vi.mocked(supabaseAdmin.auth.getUser).mockResolvedValueOnce({
      data: { user: { id: 'student-uuid-1', email: 'student@example.com' } as any },
      error: null,
    })

    const req = new Request('https://api.ukati.ac.uk/api/chat', {
      headers: { Authorization: `Bearer ${token}` },
    })

    const auth = await resolveRequestAuth(req)
    expect(auth).not.toBeNull()
    expect(auth?.user.id).toBe('student-uuid-1')
    expect(auth?.method).toBe('bearer')
    expect(auth?.sessionId).toBe('session-uuid-1')
    expect(auth?.supabase).toBeDefined()
    expect(createServerSupabaseClient).not.toHaveBeenCalled()
  })

  it('rejects invalid/expired Bearer tokens without falling back to cookies', async () => {
    vi.mocked(supabaseAdmin.auth.getUser).mockResolvedValue({
      data: { user: null },
      error: { message: 'token expired' } as any,
    })

    const req = new Request('https://api.ukati.ac.uk/api/chat', {
      headers: { Authorization: 'Bearer expired-or-tampered-token' },
    })

    await expect(resolveRequestAuth(req)).rejects.toThrow(RequestAuthError)
    expect(createServerSupabaseClient).not.toHaveBeenCalled()

    const res = await requireRequestUser(req)
    expect(res).toBeInstanceOf(NextResponse)
    const json = await (res as NextResponse).json()
    expect(json.code).toBe('INVALID_TOKEN')
  })

  it('falls back to browser cookies only when Authorization header is absent', async () => {
    const mockCookieSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: { id: 'web-student-id', email: 'web@example.com' } },
          error: null,
        }),
        getSession: vi.fn().mockResolvedValue({
          data: { session: { access_token: `h.${Buffer.from(JSON.stringify({ session_id: 's-web' })).toString('base64url')}.s` } },
        }),
      },
    }
    vi.mocked(createServerSupabaseClient).mockResolvedValueOnce(mockCookieSupabase as any)

    const req = new Request('https://api.ukati.ac.uk/api/chat') // No Authorization header

    const auth = await resolveRequestAuth(req)
    expect(auth?.method).toBe('cookie')
    expect(auth?.user.id).toBe('web-student-id')
    expect(auth?.sessionId).toBe('s-web')
  })

  it('returns 401 AUTH_REQUIRED when neither Bearer nor cookie session exists', async () => {
    const mockCookieSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { message: 'no session' },
        }),
      },
    }
    vi.mocked(createServerSupabaseClient).mockResolvedValueOnce(mockCookieSupabase as any)

    const req = new Request('https://api.ukati.ac.uk/api/chat')
    const res = await requireRequestUser(req)

    expect(res).toBeInstanceOf(NextResponse)
    const json = await (res as NextResponse).json()
    expect(json.code).toBe('AUTH_REQUIRED')
  })
})
