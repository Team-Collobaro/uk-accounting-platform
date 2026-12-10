import type { User } from '@supabase/supabase-js'
import { createServerSupabaseClient, supabaseAdmin } from '@/lib/supabase-server'

export function getSuperAdminEmails(): string[] {
  const envVal = process.env.SUPERADMIN_EMAILS ?? ''
  const emails = envVal
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(Boolean)

  if (!emails.includes('naja@teamcollaboro.com')) {
    emails.push('naja@teamcollaboro.com')
  }

  return emails
}

export async function isSuperAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.email) return false

  const userEmail = user.email.toLowerCase()

  // 1. Explicit allowlist: SUPERADMIN_EMAILS plus the address that getSuperAdminEmails() always includes.
  const allowedEmails = getSuperAdminEmails()
  if (allowedEmails.includes(userEmail)) {
    return true
  }

  // 2. Server-managed app_metadata. Only the service role can write it. user_metadata is
  //    editable by the signed-in user (and settable at sign-up), so it is never an authority.
  if (user.app_metadata?.role === 'superadmin') {
    return true
  }

  // 3. superadmins table. Row security is enabled with a single own-row SELECT policy and no
  //    client write policy (migrations 013/014), so rows can only be written with the service role.
  //    Any lookup failure falls through to "not an administrator".
  try {
    const { data, error } = await supabaseAdmin
      .from('superadmins')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (!error && data) {
      return true
    }
  } catch {
    // Fail closed: an unreadable table grants nothing.
  }

  return false
}

export async function requireSuperAdminUser(): Promise<User | null> {
  const supabase = await createServerSupabaseClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) return null

  const authorized = await isSuperAdmin(user)
  if (!authorized) return null

  return user
}
