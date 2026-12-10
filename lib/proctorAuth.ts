import type { NextRequest } from 'next/server'
import type { User } from '@supabase/supabase-js'
import { resolveRequestAuth } from '@/lib/auth/request-user'

/**
 * Resolves a desktop/mobile Bearer token or a browser cookie session.
 */
export async function getProctorRequestUser(req: NextRequest): Promise<User | null> {
  try {
    const auth = await resolveRequestAuth(req)
    return auth?.user ?? null
  } catch {
    return null
  }
}

