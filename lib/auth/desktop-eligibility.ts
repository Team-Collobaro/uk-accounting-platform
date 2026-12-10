import { apiFetch } from '@/lib/apiClient'

export const DESKTOP_NOT_STUDENT_MESSAGE = 'This account can’t be used in the UKATI desktop app. Please sign in on the website.'
export const DESKTOP_UNVERIFIED_MESSAGE = 'We couldn’t verify your account. Check your connection and try again.'

/** Upper bound for the whole check (request plus reading the body). */
export const ELIGIBILITY_TIMEOUT_MS = 8000

/** Upper bound for the local sign-out that follows a rejection. */
export const SIGN_OUT_TIMEOUT_MS = 3000

export type EligibilityDecision = { ok: true } | { ok: false; reason: 'not_student' | 'unverified' }

type FetchLike = (input: string, init: RequestInit) => Promise<Response>

const UNVERIFIED: EligibilityDecision = { ok: false, reason: 'unverified' }

/**
 * Asks the server whether the just-signed-in account may use the desktop app.
 *
 * Only an explicit `{ eligible: true, role: 'student' }` with HTTP 200 admits the account. A
 * non-student answer is `{ eligible: false, reason: 'not_student' }`. Everything else (non-200,
 * malformed or incomplete body, network failure, timeout) is "unverified" and also rejects.
 */
export async function checkDesktopEligibility(
  accessToken: string,
  opts: { fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<EligibilityDecision> {
  const { fetchImpl = apiFetch, timeoutMs = ELIGIBILITY_TIMEOUT_MS } = opts
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('eligibility check timed out'))
    }, timeoutMs)
  })
  timeout.catch(() => {}) // a late rejection must never surface as an unhandled one

  try {
    const res = await Promise.race([
      fetchImpl('/api/session/eligibility', {
        method: 'GET',
        cache: 'no-store',
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: controller.signal,
      }),
      timeout,
    ])
    if (res.status !== 200) return UNVERIFIED

    const body: unknown = await Promise.race([res.json(), timeout])
    if (!body || typeof body !== 'object') return UNVERIFIED
    const { eligible, role, reason } = body as Record<string, unknown>
    if (eligible === true && role === 'student') return { ok: true }
    if (eligible === false && reason === 'not_student') return { ok: false, reason: 'not_student' }
    return UNVERIFIED
  } catch {
    return UNVERIFIED
  } finally {
    clearTimeout(timer)
  }
}

export type DesktopLoginGate = { proceed: true } | { proceed: false; message: string }

/**
 * Runs the local sign-out but never waits for it longer than `timeoutMs`. A sign-out that throws,
 * rejects, or never settles must not keep the form loading; the rejection it follows is already decided.
 */
async function boundedSignOut(signOutLocal: () => Promise<unknown> | unknown, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<void>(resolve => { timer = setTimeout(resolve, timeoutMs) })
  const attempt = Promise.resolve().then(() => signOutLocal())
  attempt.catch(() => {}) // a late rejection from an abandoned attempt must not surface as unhandled
  try {
    await Promise.race([attempt, timeout])
  } catch {
    // A failed sign-out never admits the account.
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Runs immediately after desktop sign-in, before admin routing, session registration or any
 * navigation. A rejection attempts a LOCAL sign-out (a global one would end the person's website
 * sessions) and returns proceed:false regardless of whether that sign-out succeeds, fails or never
 * settles: the sign-out wait is bounded.
 */
export async function desktopLoginGate(args: {
  accessToken: string | null | undefined
  signOutLocal: () => Promise<unknown> | unknown
  check?: (accessToken: string) => Promise<EligibilityDecision>
  signOutTimeoutMs?: number
}): Promise<DesktopLoginGate> {
  const { accessToken, signOutLocal, check = checkDesktopEligibility, signOutTimeoutMs = SIGN_OUT_TIMEOUT_MS } = args

  let decision: EligibilityDecision = UNVERIFIED
  if (accessToken) {
    try {
      decision = await check(accessToken)
    } catch {
      decision = UNVERIFIED
    }
  }
  if (decision.ok) return { proceed: true }

  await boundedSignOut(signOutLocal, signOutTimeoutMs)
  return {
    proceed: false,
    message: decision.reason === 'not_student' ? DESKTOP_NOT_STUDENT_MESSAGE : DESKTOP_UNVERIFIED_MESSAGE,
  }
}
