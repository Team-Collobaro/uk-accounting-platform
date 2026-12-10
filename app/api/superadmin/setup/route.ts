import { NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Disabled. This endpoint used to reset the password of, and re-provision, any allowlisted
 * superadmin account without authenticating the caller. It is intentionally inert: it reads no
 * request data and touches no account or database record. There is no replacement endpoint;
 * administrator accounts are managed through the existing authenticated superadmin tools or
 * directly in the Supabase dashboard.
 */
export async function POST() {
  return NextResponse.json(
    { error: 'This endpoint has been disabled.' },
    { status: 410, headers: { 'Cache-Control': 'no-store' } }
  )
}
