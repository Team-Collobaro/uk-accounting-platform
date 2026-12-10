import type { User } from '@supabase/supabase-js'

/**
 * Server-side account classification for the desktop "student-only" product check.
 *
 * This EXCLUDES known non-students. It is not an authoritative student entitlement and it does
 * not grant access to any course data: course routes keep enforcing their own server-side access
 * rules. An ordinary authenticated account with no privileged evidence is treated as a learner for
 * this check only.
 *
 * Evidence is read only from sources a user cannot write:
 *   - the administrator email allowlist (SUPERADMIN_EMAILS plus the one built-in address)
 *   - server-managed app_metadata.role
 *   - the superadmins table (service-role writes only)
 *   - the employers table (service-role writes only): owner_id = user.id, or a legacy row with a
 *     null owner_id and the account's verified email
 * user_metadata is never consulted and email prefixes never grant anything.
 *
 * Precedence: admin > employer > learner. Lookup failures and unrecognised app_metadata roles are
 * "unavailable", never silently learner.
 */

export type AccountRole = 'student' | 'employer' | 'admin'

export type AccountClassification =
  | { status: 'classified'; role: AccountRole }
  | { status: 'unavailable'; reason: 'no_email' | 'unknown_app_role' | 'lookup_failed' }

export interface AccountRoleDeps {
  /** Lower-case allowlisted administrator emails. */
  adminEmails(): string[]
  /** True when the superadmins table has a row for the user. Throws on any lookup failure. */
  isSuperadminRecord(userId: string): Promise<boolean>
  /** True when an employers row has owner_id = userId. Throws on any lookup failure. */
  ownsEmployerRecord(userId: string): Promise<boolean>
  /** True when an employers row has a null owner_id and this (lower-case) email. Throws on failure. */
  hasLegacyEmployerRecord(email: string): Promise<boolean>
}

/** app_metadata roles this codebase recognises. Anything else non-empty is not trusted to mean "student". */
const KNOWN_APP_ROLES = new Set(['student', 'employer', 'superadmin'])

const unavailable = (reason: 'no_email' | 'unknown_app_role' | 'lookup_failed'): AccountClassification => ({ status: 'unavailable', reason })
const classified = (role: AccountRole): AccountClassification => ({ status: 'classified', role })

/** Runs a dependency call so a synchronous throw becomes a rejection like any other failure. */
function settle<T>(call: () => Promise<T>): Promise<PromiseSettledResult<T>> {
  return Promise.allSettled([Promise.resolve().then(call)]).then(([r]) => r)
}

export async function classifyAccount(user: User, deps: AccountRoleDeps): Promise<AccountClassification> {
  const email = typeof user.email === 'string' ? user.email.trim().toLowerCase() : ''
  if (!email) return unavailable('no_email')

  const appRole: unknown = user.app_metadata?.role
  const hasAppRole = appRole !== undefined && appRole !== null && appRole !== ''
  if (hasAppRole && !(typeof appRole === 'string' && KNOWN_APP_ROLES.has(appRole))) {
    return unavailable('unknown_app_role')
  }

  // Evidence that needs no lookup.
  let allowlisted: string[]
  try {
    allowlisted = deps.adminEmails()
  } catch {
    return unavailable('lookup_failed')
  }
  if (allowlisted.includes(email) || appRole === 'superadmin') return classified('admin')

  // Protected records. All three run so one failure cannot hide another's evidence.
  const emailVerified = Boolean(user.email_confirmed_at ?? (user as { confirmed_at?: string }).confirmed_at)
  const [superadmin, owner, legacy] = await Promise.all([
    settle(() => deps.isSuperadminRecord(user.id)),
    settle(() => deps.ownsEmployerRecord(user.id)),
    emailVerified ? settle(() => deps.hasLegacyEmployerRecord(email)) : Promise.resolve({ status: 'fulfilled', value: false } as PromiseFulfilledResult<boolean>),
  ])

  const confirmed = (r: PromiseSettledResult<boolean>) => r.status === 'fulfilled' && r.value === true
  const failed = [superadmin, owner, legacy].some(r => r.status === 'rejected')

  if (confirmed(superadmin)) return classified('admin')
  // Employer evidence is a definitive exclusion even if the admin lookup failed: both are ineligible.
  if (appRole === 'employer' || confirmed(owner) || confirmed(legacy)) return classified('employer')
  if (failed) return unavailable('lookup_failed')
  return classified('student')
}
