import { supabaseAdmin } from '@/lib/supabase-server'
import { getSuperAdminEmails } from '@/lib/superadmin'
import type { AccountRoleDeps } from './account-role'

/** Escapes LIKE wildcards so an email is matched literally by ilike. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, ch => `\\${ch}`)
}

/**
 * Database-backed evidence lookups. All reads use the service role against tables that clients
 * cannot write (superadmins: migration 013/014; employers: migration 011 revokes anon/authenticated).
 * Any error is thrown so the caller treats it as "unavailable", never as "not privileged".
 */
export const accountRoleDeps: AccountRoleDeps = {
  adminEmails: getSuperAdminEmails,

  async isSuperadminRecord(userId) {
    const { data, error } = await supabaseAdmin.from('superadmins').select('user_id').eq('user_id', userId).maybeSingle()
    if (error) throw error
    return Boolean(data)
  },

  async ownsEmployerRecord(userId) {
    const { data, error } = await supabaseAdmin.from('employers').select('id').eq('owner_id', userId).limit(1)
    if (error) throw error
    return (data?.length ?? 0) > 0
  },

  async hasLegacyEmployerRecord(email) {
    const { data, error } = await supabaseAdmin
      .from('employers')
      .select('id')
      .is('owner_id', null)
      .ilike('email', escapeLike(email))
      .limit(1)
    if (error) throw error
    return (data?.length ?? 0) > 0
  },
}
