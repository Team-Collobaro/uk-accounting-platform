import { NextRequest, NextResponse } from 'next/server'
import { resolveRequestAuth, RequestAuthError } from '@/lib/auth/request-user'
import { parseClientKind } from '@/lib/auth/session-token'
import {
  getClientGeoInfo,
  processHeartbeat,
  type SessionPlatform,
} from '@/lib/sessionManagement'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      platform?: SessionPlatform
      clientKind?: string
    }

    const platform: SessionPlatform = body.platform === 'mobile' ? 'mobile' : 'web'

    let auth
    try {
      auth = await resolveRequestAuth(req)
    } catch (err) {
      if (err instanceof RequestAuthError) {
        return NextResponse.json({ error: err.message, code: err.code }, { status: 401 })
      }
      throw err
    }

    if (!auth?.user) {
      return NextResponse.json(
        { error: 'Unauthorized', code: 'AUTH_REQUIRED' },
        { status: 401 }
      )
    }

    const userId = auth.user.id
    const sessionId = auth.sessionId ?? userId
    const clientKind = parseClientKind(req.headers.get('x-client-kind') ?? body.clientKind) ?? undefined
    const geo = getClientGeoInfo(req.headers)

    const result = await processHeartbeat({
      userId,
      platform,
      sessionId,
      geo,
      clientKind,
    })

    if (!result.valid) {
      return NextResponse.json(
        {
          valid: false,
          reason: result.reason,
          message: result.message,
        },
        { status: 409 } // 409 Conflict: session superseded elsewhere
      )
    }

    return NextResponse.json({
      valid: true,
      flagged: result.flagged,
      ip: geo.ip,
      country: geo.country,
      city: geo.city,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('[session/heartbeat] error:', message)
    return NextResponse.json(
      { error: 'Internal server error', details: message },
      { status: 500 }
    )
  }
}
