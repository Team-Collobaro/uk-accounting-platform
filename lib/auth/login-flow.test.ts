import { describe, it, expect, vi, afterEach } from 'vitest'
import { runPostSignIn, type PostSignInEffects, type PostSignInInput } from './login-flow'
import {
  checkDesktopEligibility, desktopLoginGate, DESKTOP_NOT_STUDENT_MESSAGE, DESKTOP_UNVERIFIED_MESSAGE,
  ELIGIBILITY_TIMEOUT_MS, SIGN_OUT_TIMEOUT_MS,
} from './desktop-eligibility'

// These tests call the SAME runPostSignIn the login page calls. Only the effects (network, Supabase)
// are replaced with spies; the decision logic under test is the production code.

afterEach(() => { vi.useRealTimers() })

const forbidden = (what: string) => () => { throw new Error(`${what} must not be read on this path`) }

function effects(over: Partial<PostSignInEffects> = {}) {
  const calls: string[] = []
  const track = <T,>(name: string, value: T) => vi.fn(async () => { calls.push(name); return value })
  const e = {
    checkAdmin: track('checkAdmin', false),
    probeLegacyEmployer: track('probeLegacyEmployer', false),
    provisionEmployer: track<void>('provisionEmployer', undefined),
    registerSession: track<void>('registerSession', undefined),
    signOutGlobal: track('signOutGlobal', {}),
    signOutLocal: track('signOutLocal', {}),
    desktopGate: vi.fn(async () => { calls.push('gate'); return { proceed: true as const } }),
    ...over,
  }
  return { e: e as unknown as PostSignInEffects & typeof e, calls }
}

function input(over: Partial<PostSignInInput> = {}): PostSignInInput {
  return { desktop: false, selectedRole: 'student', requestedRedirect: null, accessToken: 'tok', appMetadataRole: () => undefined, userMetadataRole: () => undefined, ...over }
}

// Everything the website path does that the desktop path must never do.
const websiteOnly = ['checkAdmin', 'probeLegacyEmployer', 'provisionEmployer', 'signOutGlobal'] as const

function expectNoWebsiteEffects(e: ReturnType<typeof effects>['e']) {
  for (const name of websiteOnly) expect(e[name], name).not.toHaveBeenCalled()
}

describe('desktop: an eligible account is a learner, and editable metadata cannot change that', () => {
  const desktopInput = (over: Partial<PostSignInInput> = {}) =>
    input({ desktop: true, selectedRole: 'student', appMetadataRole: forbidden('app_metadata'), userMetadataRole: forbidden('user_metadata'), ...over })

  it('learner with user_metadata.role = employer reaches the student flow', async () => {
    const { e } = effects()
    const out = await runPostSignIn(desktopInput({ requestedRedirect: '/progress' }), e)
    expect(out).toEqual({ kind: 'proceed', accountRole: 'student', redirectTo: '/progress' })
    expect(e.registerSession).toHaveBeenCalledTimes(1)
    expectNoWebsiteEffects(e)
  })

  it('learner with forged superadmin metadata reaches the student flow', async () => {
    const { e } = effects()
    const out = await runPostSignIn(desktopInput({ userMetadataRole: forbidden('forged superadmin') }), e)
    expect(out).toEqual({ kind: 'proceed', accountRole: 'student', redirectTo: '/dashboard' })
    expect(e.registerSession).toHaveBeenCalledTimes(1)
    expectNoWebsiteEffects(e)
  })

  it('never reads app_metadata or user_metadata at all (the getters throw if touched)', async () => {
    const { e } = effects()
    await expect(runPostSignIn(desktopInput(), e)).resolves.toMatchObject({ kind: 'proceed' })
  })

  it('never calls admin checks, employer endpoints or a global sign-out, for any metadata', async () => {
    for (const metadata of ['employer', 'superadmin', 'admin', 'student', undefined]) {
      const { e } = effects()
      await runPostSignIn(desktopInput({ userMetadataRole: () => metadata, appMetadataRole: () => metadata }), e)
      expectNoWebsiteEffects(e)
      expect(e.signOutLocal).not.toHaveBeenCalled()
    }
  })

  it('does not depend on the selected role tab', async () => {
    for (const selectedRole of ['student', 'employer', 'admin'] as const) {
      const { e } = effects()
      expect(await runPostSignIn(desktopInput({ selectedRole }), e)).toMatchObject({ kind: 'proceed', accountRole: 'student' })
      expectNoWebsiteEffects(e)
    }
  })

  it('runs the eligibility gate first, then registers the session, in that order', async () => {
    const { e, calls } = effects()
    await runPostSignIn(desktopInput(), e)
    expect(calls).toEqual(['gate', 'registerSession'])
  })

  it('passes the access token and the local sign-out to the gate, and nothing else', async () => {
    const { e } = effects()
    await runPostSignIn(desktopInput({ accessToken: 'abc.def.ghi' }), e)
    const gate = e.desktopGate as unknown as ReturnType<typeof vi.fn>
    const arg = gate.mock.calls[0][0] as { accessToken: string; signOutLocal: unknown }
    expect(arg.accessToken).toBe('abc.def.ghi')
    expect(arg.signOutLocal).toBe(e.signOutLocal)
  })

  it('applies the safe student redirect to whatever was requested', async () => {
    const cases: Array<[string | null, string]> = [
      ['/employer', '/dashboard'], ['/superadmin', '/dashboard'], ['//evil.test', '/dashboard'], ['https://evil.test', '/dashboard'],
      ['/course/m13?x=1#y', '/course/m13'], ['/courses', '/courses'], [null, '/dashboard'],
    ]
    for (const [requested, expected] of cases) {
      const { e } = effects()
      expect(await runPostSignIn(desktopInput({ requestedRedirect: requested }), e)).toMatchObject({ redirectTo: expected })
    }
  })

  it('still proceeds when session registration fails (existing behaviour), without any website effect', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { e } = effects({ registerSession: vi.fn(async () => { throw new Error('register down') }) })
    expect(await runPostSignIn(desktopInput(), e)).toMatchObject({ kind: 'proceed' })
    expectNoWebsiteEffects(e)
    warn.mockRestore()
  })
})

describe('desktop: a rejected eligibility decision never provisions, registers or navigates', () => {
  const rejecting = (message: string) => ({ desktopGate: vi.fn(async () => ({ proceed: false as const, message })) })

  for (const message of [DESKTOP_NOT_STUDENT_MESSAGE, DESKTOP_UNVERIFIED_MESSAGE]) {
    it(`rejects with "${message.slice(0, 32)}…" and does nothing else`, async () => {
      const { e } = effects(rejecting(message))
      const out = await runPostSignIn(input({ desktop: true, appMetadataRole: forbidden('app'), userMetadataRole: forbidden('user') }), e)
      expect(out).toEqual({ kind: 'rejected', message })
      expect(out).not.toHaveProperty('redirectTo')
      expect(e.registerSession).not.toHaveBeenCalled()
      expectNoWebsiteEffects(e)
    })
  }

  it('does not fall through to the website flow even when the account looks like an administrator', async () => {
    const { e } = effects(rejecting(DESKTOP_NOT_STUDENT_MESSAGE))
    const out = await runPostSignIn(input({ desktop: true, appMetadataRole: () => 'superadmin', userMetadataRole: () => 'superadmin', requestedRedirect: '/superadmin' }), e)
    expect(out.kind).toBe('rejected')
    expect(e.registerSession).not.toHaveBeenCalled()
    expectNoWebsiteEffects(e)
  })
})

describe('desktop: the real gate, real eligibility check and orchestrator together (only the network is faked)', () => {
  const answer = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status })
  const gateWith = (fetchImpl: (u: string, i: RequestInit) => Promise<Response>): PostSignInEffects['desktopGate'] =>
    args => desktopLoginGate({ ...args, check: t => checkDesktopEligibility(t, { fetchImpl }) })
  const run = (e: ReturnType<typeof effects>['e'], over: Partial<PostSignInInput> = {}) =>
    runPostSignIn(input({ desktop: true, appMetadataRole: forbidden('app'), userMetadataRole: forbidden('user'), ...over }), e)

  it('eligible learner: proceeds, registers once, no website effects', async () => {
    const { e } = effects({ desktopGate: gateWith(answer({ eligible: true, role: 'student' })) })
    expect(await run(e)).toMatchObject({ kind: 'proceed', accountRole: 'student' })
    expect(e.registerSession).toHaveBeenCalledTimes(1)
    expect(e.signOutLocal).not.toHaveBeenCalled()
    expectNoWebsiteEffects(e)
  })

  it('non-student: rejected, local sign-out only, nothing registered', async () => {
    const { e } = effects({ desktopGate: gateWith(answer({ eligible: false, reason: 'not_student' })) })
    expect(await run(e)).toEqual({ kind: 'rejected', message: DESKTOP_NOT_STUDENT_MESSAGE })
    expect(e.signOutLocal).toHaveBeenCalledTimes(1)
    expect(e.registerSession).not.toHaveBeenCalled()
    expectNoWebsiteEffects(e)
  })

  for (const [label, impl] of [
    ['503', answer({ eligible: false, reason: 'unavailable' }, 503)],
    ['malformed body', async () => new Response('nope', { status: 200 })],
    ['network failure', async () => { throw new TypeError('Failed to fetch') }],
  ] as const) {
    it(`${label}: rejected as unverified, nothing registered, no global sign-out`, async () => {
      const { e } = effects({ desktopGate: gateWith(impl) })
      expect(await run(e)).toEqual({ kind: 'rejected', message: DESKTOP_UNVERIFIED_MESSAGE })
      expect(e.signOutLocal).toHaveBeenCalledTimes(1)
      expect(e.registerSession).not.toHaveBeenCalled()
      expectNoWebsiteEffects(e)
    })
  }

  it('a local sign-out that throws still rejects', async () => {
    const { e } = effects({ desktopGate: gateWith(answer({ eligible: false, reason: 'not_student' })), signOutLocal: vi.fn(async () => { throw new Error('storage') }) })
    expect(await run(e)).toEqual({ kind: 'rejected', message: DESKTOP_NOT_STUDENT_MESSAGE })
    expect(e.registerSession).not.toHaveBeenCalled()
  })

  it('a hanging check and a never-settling sign-out still end in a rejection within the bounds, with no timers left', async () => {
    vi.useFakeTimers()
    const hang = () => new Promise<Response>(() => {})
    const { e } = effects({ desktopGate: gateWith(hang), signOutLocal: vi.fn(() => new Promise(() => {})) })
    let result: unknown
    const pending = run(e).then(r => { result = r })
    await vi.advanceTimersByTimeAsync(ELIGIBILITY_TIMEOUT_MS + 1)
    expect(result).toBeUndefined()                       // check timed out; sign-out wait is now running
    await vi.advanceTimersByTimeAsync(SIGN_OUT_TIMEOUT_MS + 1)
    await pending
    expect(result).toEqual({ kind: 'rejected', message: DESKTOP_UNVERIFIED_MESSAGE })
    expect(e.registerSession).not.toHaveBeenCalled()
    expectNoWebsiteEffects(e)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('uses the production gate by default (no override) and asks the eligibility endpoint', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ eligible: false, reason: 'not_student' }), { status: 200 }))
    // desktopGate left unset: this goes through the real default gate; only apiFetch's network call is stubbed.
    vi.stubGlobal('fetch', f)
    try {
      const { e } = effects({ desktopGate: undefined })
      const out = await run(e, { accessToken: 'real.token.value' })
      expect(out).toEqual({ kind: 'rejected', message: DESKTOP_NOT_STUDENT_MESSAGE })
      const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
      expect(String(url)).toContain('/api/session/eligibility')
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer real.token.value')
    } finally { vi.unstubAllGlobals() }
  })
})

describe('website: behaviour preserved and untouched by the desktop path', () => {
  it('never runs the desktop gate or a local sign-out', async () => {
    const { e } = effects()
    await runPostSignIn(input(), e)
    expect(e.desktopGate).not.toHaveBeenCalled()
    expect(e.signOutLocal).not.toHaveBeenCalled()
  })

  it('student tab, student account: admin check, registration, /dashboard', async () => {
    const { e, calls } = effects()
    expect(await runPostSignIn(input(), e)).toEqual({ kind: 'proceed', accountRole: 'student', redirectTo: '/dashboard' })
    expect(calls).toEqual(['checkAdmin', 'registerSession'])
    expect(e.checkAdmin).toHaveBeenCalledWith('tok')
  })

  it('student tab, employer metadata: told to switch tabs, global sign-out, nothing registered', async () => {
    const { e } = effects()
    const out = await runPostSignIn(input({ userMetadataRole: () => 'employer' }), e)
    expect(out).toEqual({ kind: 'rejected', message: 'This is an employer account. Switch to the Employer tab to sign in.' })
    expect(e.signOutGlobal).toHaveBeenCalledTimes(1)
    expect(e.registerSession).not.toHaveBeenCalled()
  })

  it('employer tab, employer metadata: provisions the employer, registers, /employer', async () => {
    const { e, calls } = effects()
    const out = await runPostSignIn(input({ selectedRole: 'employer', userMetadataRole: () => 'employer' }), e)
    expect(out).toEqual({ kind: 'proceed', accountRole: 'employer', redirectTo: '/employer' })
    expect(calls).toEqual(['checkAdmin', 'provisionEmployer', 'registerSession'])
    expect(e.probeLegacyEmployer).not.toHaveBeenCalled()
  })

  it('employer tab, legacy employer (no metadata): probe succeeds, no re-provisioning, /employer', async () => {
    const { e } = effects({ probeLegacyEmployer: vi.fn(async () => true) })
    const out = await runPostSignIn(input({ selectedRole: 'employer' }), e)
    expect(out).toEqual({ kind: 'proceed', accountRole: 'employer', redirectTo: '/employer' })
    expect(e.provisionEmployer).not.toHaveBeenCalled()
  })

  it('employer tab, student account: probe fails, told to switch to the Student tab', async () => {
    const { e } = effects()
    const out = await runPostSignIn(input({ selectedRole: 'employer' }), e)
    expect(out).toEqual({ kind: 'rejected', message: 'This is a student account. Switch to the Student tab to sign in.' })
    expect(e.signOutGlobal).toHaveBeenCalledTimes(1)
  })

  it('admin tab, administrator: /superadmin', async () => {
    const { e } = effects({ checkAdmin: vi.fn(async () => true) })
    expect(await runPostSignIn(input({ selectedRole: 'admin' }), e)).toEqual({ kind: 'proceed', accountRole: 'admin', redirectTo: '/superadmin' })
  })

  it('admin tab, not an administrator: no privileges message and a global sign-out', async () => {
    const { e } = effects()
    expect(await runPostSignIn(input({ selectedRole: 'admin' }), e)).toEqual({ kind: 'rejected', message: 'This account does not have Superadmin privileges.' })
    expect(e.signOutGlobal).toHaveBeenCalledTimes(1)
    expect(e.registerSession).not.toHaveBeenCalled()
  })

  it('an administrator signing in under any tab is routed as admin (existing rule)', async () => {
    for (const selectedRole of ['student', 'employer'] as const) {
      const { e } = effects({ checkAdmin: vi.fn(async () => true) })
      expect(await runPostSignIn(input({ selectedRole }), e)).toMatchObject({ accountRole: 'admin', redirectTo: '/superadmin' })
    }
  })

  it('app_metadata superadmin skips the server check', async () => {
    const { e } = effects()
    expect(await runPostSignIn(input({ appMetadataRole: () => 'superadmin' }), e)).toMatchObject({ accountRole: 'admin' })
    expect(e.checkAdmin).not.toHaveBeenCalled()
  })

  it('forged user_metadata superadmin does not make an administrator on the website', async () => {
    const { e } = effects()
    const out = await runPostSignIn(input({ userMetadataRole: () => 'superadmin' }), e)
    expect(out).toEqual({ kind: 'proceed', accountRole: 'student', redirectTo: '/dashboard' })
  })

  it('a failing admin check is treated as not an administrator', async () => {
    const { e } = effects({ checkAdmin: vi.fn(async () => { throw new Error('down') }) })
    expect(await runPostSignIn(input(), e)).toMatchObject({ kind: 'proceed', accountRole: 'student' })
  })

  it('keeps website redirect handling: honours requested paths, ignores / and /index.html', async () => {
    const run = async (requested: string | null) => (await runPostSignIn(input({ requestedRedirect: requested }), effects().e) as { redirectTo: string }).redirectTo
    expect(await run('/progress')).toBe('/progress')
    expect(await run('/course/m13?tab=1')).toBe('/course/m13?tab=1')
    expect(await run('/')).toBe('/dashboard')
    expect(await run('/index.html')).toBe('/dashboard')
    expect(await run('/index.html?x=1')).toBe('/dashboard')
    expect(await run(null)).toBe('/dashboard')
  })

  it('lets website failures in the legacy probe propagate, as before', async () => {
    const { e } = effects({ probeLegacyEmployer: vi.fn(async () => { throw new Error('network') }) })
    await expect(runPostSignIn(input({ selectedRole: 'employer' }), e)).rejects.toThrow('network')
  })
})
