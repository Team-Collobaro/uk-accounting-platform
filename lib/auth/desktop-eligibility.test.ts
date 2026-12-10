import { describe, it, expect, vi, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import {
  checkDesktopEligibility, desktopLoginGate, DESKTOP_NOT_STUDENT_MESSAGE, DESKTOP_UNVERIFIED_MESSAGE,
  SIGN_OUT_TIMEOUT_MS, type EligibilityDecision,
} from './desktop-eligibility'

afterEach(() => { vi.useRealTimers() })

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const fetchReturning = (res: Response | Promise<Response>) => vi.fn(async () => res)
const unverified: EligibilityDecision = { ok: false, reason: 'unverified' }

describe('checkDesktopEligibility: server answers', () => {
  it('admits only an explicit eligible student answer', async () => {
    expect(await checkDesktopEligibility('t', { fetchImpl: fetchReturning(json({ eligible: true, role: 'student' })) })).toEqual({ ok: true })
  })

  it('sends the access token as a bearer credential to the eligibility endpoint, no-store, with a signal', async () => {
    const f = fetchReturning(json({ eligible: true, role: 'student' }))
    await checkDesktopEligibility('abc.def', { fetchImpl: f })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/session/eligibility')
    expect(init.method).toBe('GET')
    expect(init.cache).toBe('no-store')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer abc.def')
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('reports an explicit non-student answer as not_student', async () => {
    expect(await checkDesktopEligibility('t', { fetchImpl: fetchReturning(json({ eligible: false, reason: 'not_student' })) })).toEqual({ ok: false, reason: 'not_student' })
  })

  const bad: Array<[string, () => Response]> = [
    ['401', () => json({ eligible: false, reason: 'unauthorized' }, 401)],
    ['503', () => json({ eligible: false, reason: 'unavailable' }, 503)],
    ['500', () => json({}, 500)],
    ['200 with eligible:true but no role', () => json({ eligible: true })],
    ['200 with a different role', () => json({ eligible: true, role: 'employer' })],
    ['200 with eligible as a string', () => json({ eligible: 'true', role: 'student' })],
    ['200 not_student with a wrong reason', () => json({ eligible: false, reason: 'unavailable' })],
    ['200 empty object', () => json({})],
    ['200 null', () => json(null)],
    ['200 array', () => json([{ eligible: true, role: 'student' }])],
    ['200 invalid JSON', () => new Response('not json', { status: 200 })],
    ['200 empty body', () => new Response('', { status: 200 })],
  ]
  for (const [label, make] of bad) {
    it(`is unverified for ${label}`, async () => {
      expect(await checkDesktopEligibility('t', { fetchImpl: fetchReturning(make()) })).toEqual(unverified)
    })
  }

  it('is unverified when the network call fails', async () => {
    expect(await checkDesktopEligibility('t', { fetchImpl: vi.fn(async () => { throw new TypeError('Failed to fetch') }) })).toEqual(unverified)
  })
})

describe('checkDesktopEligibility: bounded timeout and cleanup', () => {
  it('times out, aborts the request and leaves no timer behind', async () => {
    vi.useFakeTimers()
    let signal: AbortSignal | undefined
    const never = vi.fn((_u: string, init: RequestInit) => { signal = init.signal as AbortSignal; return new Promise<Response>(() => {}) })
    const pending = checkDesktopEligibility('t', { fetchImpl: never, timeoutMs: 8000 })
    await vi.advanceTimersByTimeAsync(7999)
    expect(signal?.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(2)
    expect(await pending).toEqual(unverified)
    expect(signal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('times out even if the body read hangs after headers arrive', async () => {
    vi.useFakeTimers()
    const hangingBody = { status: 200, json: () => new Promise(() => {}) } as unknown as Response
    const pending = checkDesktopEligibility('t', { fetchImpl: fetchReturning(hangingBody), timeoutMs: 1000 })
    await vi.advanceTimersByTimeAsync(1001)
    expect(await pending).toEqual(unverified)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('clears its timer after a successful answer and never aborts the request', async () => {
    vi.useFakeTimers()
    let signal: AbortSignal | undefined
    const ok = vi.fn(async (_u: string, init: RequestInit) => { signal = init.signal as AbortSignal; return json({ eligible: true, role: 'student' }) })
    expect(await checkDesktopEligibility('t', { fetchImpl: ok, timeoutMs: 8000 })).toEqual({ ok: true })
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(20000)
    expect(signal?.aborted).toBe(false)
  })

  it('clears its timer after a failure too', async () => {
    vi.useFakeTimers()
    await checkDesktopEligibility('t', { fetchImpl: vi.fn(async () => { throw new Error('x') }) })
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('desktopLoginGate: rejection never proceeds', () => {
  const eligible = vi.fn(async () => ({ ok: true }) as EligibilityDecision)
  const notStudent = vi.fn(async () => ({ ok: false, reason: 'not_student' }) as EligibilityDecision)

  it('lets an eligible student proceed without signing out', async () => {
    const signOut = vi.fn()
    expect(await desktopLoginGate({ accessToken: 't', signOutLocal: signOut, check: eligible })).toEqual({ proceed: true })
    expect(signOut).not.toHaveBeenCalled()
  })

  it('rejects a non-student with the website message and signs out once', async () => {
    const signOut = vi.fn()
    expect(await desktopLoginGate({ accessToken: 't', signOutLocal: signOut, check: notStudent }))
      .toEqual({ proceed: false, message: DESKTOP_NOT_STUDENT_MESSAGE })
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('rejects a failed verification with the connection message', async () => {
    const signOut = vi.fn()
    const out = await desktopLoginGate({ accessToken: 't', signOutLocal: signOut, check: async () => unverified })
    expect(out).toEqual({ proceed: false, message: DESKTOP_UNVERIFIED_MESSAGE })
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('rejects when the check itself throws', async () => {
    const out = await desktopLoginGate({ accessToken: 't', signOutLocal: vi.fn(), check: async () => { throw new Error('boom') } })
    expect(out).toEqual({ proceed: false, message: DESKTOP_UNVERIFIED_MESSAGE })
  })

  it('rejects without any request when there is no access token, and still signs out', async () => {
    const check = vi.fn(), signOut = vi.fn()
    expect(await desktopLoginGate({ accessToken: undefined, signOutLocal: signOut, check })).toEqual({ proceed: false, message: DESKTOP_UNVERIFIED_MESSAGE })
    expect(check).not.toHaveBeenCalled()
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('still rejects when the local sign-out throws', async () => {
    const out = await desktopLoginGate({ accessToken: 't', signOutLocal: () => { throw new Error('storage unavailable') }, check: notStudent })
    expect(out).toEqual({ proceed: false, message: DESKTOP_NOT_STUDENT_MESSAGE })
  })

  it('still rejects when the local sign-out rejects or reports an error', async () => {
    expect((await desktopLoginGate({ accessToken: 't', signOutLocal: async () => { throw new Error('x') }, check: notStudent })).proceed).toBe(false)
    expect((await desktopLoginGate({ accessToken: 't', signOutLocal: async () => ({ error: { message: 'x' } }), check: notStudent })).proceed).toBe(false)
  })

  it('uses the exact required messages', () => {
    expect(DESKTOP_NOT_STUDENT_MESSAGE).toBe('This account can’t be used in the UKATI desktop app. Please sign in on the website.')
    expect(DESKTOP_UNVERIFIED_MESSAGE).toBe('We couldn’t verify your account. Check your connection and try again.')
  })
})

describe('desktopLoginGate: the sign-out wait is bounded', () => {
  const notStudent = async () => ({ ok: false, reason: 'not_student' }) as EligibilityDecision
  const rejection = { proceed: false, message: DESKTOP_NOT_STUDENT_MESSAGE }

  it('a local sign-out that never settles does not block the rejection', async () => {
    vi.useFakeTimers()
    let settled = false
    const pending = desktopLoginGate({ accessToken: 't', signOutLocal: () => new Promise(() => {}), check: notStudent, signOutTimeoutMs: 3000 })
      .then(r => { settled = true; return r })
    await vi.advanceTimersByTimeAsync(2999)
    expect(settled).toBe(false)
    await vi.advanceTimersByTimeAsync(2)
    expect(await pending).toEqual(rejection)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('uses a 3 second bound by default', async () => {
    expect(SIGN_OUT_TIMEOUT_MS).toBe(3000)
    vi.useFakeTimers()
    const pending = desktopLoginGate({ accessToken: 't', signOutLocal: () => new Promise(() => {}), check: notStudent })
    await vi.advanceTimersByTimeAsync(SIGN_OUT_TIMEOUT_MS + 1)
    expect(await pending).toEqual(rejection)
  })

  it('keeps the unverified message when verification failed and the sign-out also hangs', async () => {
    vi.useFakeTimers()
    const pending = desktopLoginGate({ accessToken: 't', signOutLocal: () => new Promise(() => {}), check: async () => unverified, signOutTimeoutMs: 500 })
    await vi.advanceTimersByTimeAsync(501)
    expect(await pending).toEqual({ proceed: false, message: DESKTOP_UNVERIFIED_MESSAGE })
  })

  it('an abandoned sign-out that rejects later causes no unhandled rejection', async () => {
    vi.useFakeTimers()
    const late = () => new Promise((_, reject) => setTimeout(() => reject(new Error('late failure')), 10_000))
    const pending = desktopLoginGate({ accessToken: 't', signOutLocal: late, check: notStudent, signOutTimeoutMs: 1000 })
    await vi.advanceTimersByTimeAsync(1001)
    expect(await pending).toEqual(rejection)
    await vi.advanceTimersByTimeAsync(20_000) // the abandoned attempt rejects now; the test run fails if it is unhandled
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a sign-out that finishes quickly does not wait for the bound and leaves no timer', async () => {
    vi.useFakeTimers()
    const out = await desktopLoginGate({ accessToken: 't', signOutLocal: async () => ({}), check: notStudent, signOutTimeoutMs: 3000 })
    expect(out).toEqual(rejection)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('an eligible account never starts a sign-out timer', async () => {
    vi.useFakeTimers()
    const signOut = vi.fn()
    expect(await desktopLoginGate({ accessToken: 't', signOutLocal: signOut, check: async () => ({ ok: true }) })).toEqual({ proceed: true })
    expect(signOut).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('static source guards: how the login page is wired (reads source, runs nothing)', () => {
  const login = fs.readFileSync(path.resolve(__dirname, '../../app/(auth)/login/page.tsx'), 'utf8')

  it('hands the whole post-sign-in decision to runPostSignIn, with a LOCAL sign-out for desktop rejection', () => {
    expect(login.match(/runPostSignIn\(/g)?.length).toBe(1)
    expect(login).toContain("signOutLocal: () => supabase.auth.signOut({ scope: 'local' })")
    expect(login).toContain('signOutGlobal: () => supabase.auth.signOut()')
    expect(login).toMatch(/if \(outcome\.kind === 'rejected'\) \{ setError\(outcome\.message\); return \}/)
  })

  it('the submit handler decides nothing itself: no gate, redirect helper or role comparison', () => {
    // Only the handler is inspected; the page's role-tab UI state legitimately mentions roles.
    const start = login.indexOf('async function handleSubmit')
    const handler = login.slice(start, login.indexOf('const inputStyle', start))
    expect(start).toBeGreaterThan(-1)
    for (const needle of ['desktopLoginGate', 'safeStudentRedirect', 'accountRole', 'userIsAdmin', "=== 'superadmin'", "=== 'employer'", 'role === ']) {
      expect(handler.includes(needle), needle).toBe(false)
    }
  })

  it('reads user_metadata in exactly one place: the lazy getter handed to the website path', () => {
    expect(login.match(/user_metadata/g)?.length).toBe(1)
    expect(login).toContain('userMetadataRole: () => data.user?.user_metadata?.role')
  })

  it('navigates only from the decision returned by runPostSignIn', () => {
    expect(login.match(/router\.push\(/g)?.length).toBe(1)
    expect(login).toContain('router.push(redirectTo)')
    expect(login).toContain('const redirectTo = outcome.redirectTo')
  })
})
