import type { AuthRole } from '@/components/auth/RoleToggle'
import { desktopLoginGate } from './desktop-eligibility'
import { safeStudentRedirect } from './safe-redirect'

/**
 * Everything that happens AFTER a successful password sign-in, as one decision. The login page calls
 * this exact function; tests call it with spies. The two clients are separate paths:
 *
 *   desktop: the server-verified eligibility decision is final. An eligible account is a learner for
 *            this flow, full stop. Editable user_metadata is never read, and the website's admin
 *            check, legacy-employer probe, role-mismatch handling and employer provisioning are never
 *            run. Rejection signs out LOCALLY and never registers a session or navigates.
 *   website: unchanged behaviour (admin check, role tabs, mismatch handling, employer provisioning,
 *            role-based default destinations).
 */

export interface PostSignInInput {
  desktop: boolean
  /** The selected role tab. Only the website path reads it. */
  selectedRole: AuthRole
  /** Raw `redirectTo` query value. */
  requestedRedirect: string | null
  accessToken: string | null | undefined
  /** Lazy so the desktop path provably never reads them. */
  appMetadataRole: () => unknown
  userMetadataRole: () => unknown
}

export interface PostSignInEffects {
  /** Website: GET /api/superadmin/check. */
  checkAdmin(accessToken: string | undefined): Promise<boolean>
  /** Website: legacy employer probe (GET /api/employer). */
  probeLegacyEmployer(): Promise<boolean>
  /** Website: ensure the employer company record exists. */
  provisionEmployer(): Promise<void>
  /** POST /api/session/register, with the existing session id handling. */
  registerSession(accessToken: string | undefined): Promise<void>
  /** Website role-mismatch handling: global sign-out (existing behaviour). */
  signOutGlobal(): Promise<unknown> | unknown
  /** Desktop rejection: local sign-out only. */
  signOutLocal(): Promise<unknown> | unknown
  /** Overridable for tests; defaults to the real gate. */
  desktopGate?: typeof desktopLoginGate
}

export type PostSignInResult =
  | { kind: 'rejected'; message: string }
  | { kind: 'proceed'; accountRole: AuthRole; redirectTo: string }

async function register(effects: PostSignInEffects, accessToken: string | undefined) {
  try {
    await effects.registerSession(accessToken)
  } catch (err) {
    console.warn('Session registration error:', err)
  }
}

export async function runPostSignIn(input: PostSignInInput, effects: PostSignInEffects): Promise<PostSignInResult> {
  const token = input.accessToken ?? undefined

  // ── Desktop ────────────────────────────────────────────────────────────────────────────────
  if (input.desktop) {
    const gate = await (effects.desktopGate ?? desktopLoginGate)({
      accessToken: input.accessToken,
      signOutLocal: effects.signOutLocal,
    })
    if (!gate.proceed) return { kind: 'rejected', message: gate.message }

    await register(effects, token)
    return { kind: 'proceed', accountRole: 'student', redirectTo: safeStudentRedirect(input.requestedRedirect) }
  }

  // ── Website (behaviour preserved) ─────────────────────────────────────────────────────────
  // Only server-managed app_metadata or the server check counts as administrator;
  // user_metadata is editable by the user and is never an administrator signal.
  let userIsAdmin = false
  if (input.appMetadataRole() === 'superadmin') {
    userIsAdmin = true
  } else {
    try {
      if (await effects.checkAdmin(token)) userIsAdmin = true
    } catch {
      // non-blocking
    }
  }

  let accountRole: AuthRole = userIsAdmin ? 'admin' : input.userMetadataRole() === 'employer' ? 'employer' : 'student'

  let legacyEmployer = false
  if (!userIsAdmin && accountRole === 'student' && input.selectedRole === 'employer') {
    // Employer accounts created before role metadata existed.
    if (await effects.probeLegacyEmployer()) { accountRole = 'employer'; legacyEmployer = true }
  }

  // If user selected 'admin' tab but is not a superadmin
  if (input.selectedRole === 'admin' && !userIsAdmin) {
    await effects.signOutGlobal()
    return { kind: 'rejected', message: 'This account does not have Superadmin privileges.' }
  }

  // If an admin signs in under any tab, route them as admin
  if (userIsAdmin) {
    accountRole = 'admin'
  } else if (accountRole !== input.selectedRole) {
    await effects.signOutGlobal()
    return {
      kind: 'rejected',
      message: accountRole === 'employer'
        ? 'This is an employer account. Switch to the Employer tab to sign in.'
        : 'This is a student account. Switch to the Student tab to sign in.',
    }
  }

  if (accountRole === 'employer' && !legacyEmployer) {
    // Ensures the company record exists (e.g. sign-ups that required email confirmation).
    await effects.provisionEmployer()
  }

  await register(effects, token)

  const requested = input.requestedRedirect
  let fallback = '/dashboard'
  if (accountRole === 'admin') fallback = '/superadmin'
  else if (accountRole === 'employer') fallback = '/employer'

  const safeRequested =
    requested &&
    requested !== '/' &&
    requested !== '/index.html' &&
    !requested.startsWith('/index.html')
      ? requested
      : null

  return { kind: 'proceed', accountRole, redirectTo: safeRequested || fallback }
}
