import { describe, it, expect } from 'vitest'
import {
  isAllowedDesktopOrigin,
  isDesktopApiPath,
  applyCorsHeaders,
  getAllowedDesktopOrigins,
} from './cors'

describe('CORS Policy', () => {
  it('identifies desktop-used API paths correctly', () => {
    expect(isDesktopApiPath('/api/chat')).toBe(true)
    expect(isDesktopApiPath('/api/quiz/submit')).toBe(true)
    expect(isDesktopApiPath('/api/session/heartbeat')).toBe(true)
    expect(isDesktopApiPath('/api/session/eligibility')).toBe(true)
    expect(isDesktopApiPath('/api/notes')).toBe(true)

    // Non-desktop or internal paths must not be exposed
    expect(isDesktopApiPath('/api/inngest')).toBe(false)
    expect(isDesktopApiPath('/api/superadmin/students')).toBe(false)
    expect(isDesktopApiPath('/api/employer/register')).toBe(false)
    expect(isDesktopApiPath('/auth/callback')).toBe(false)
  })

  it('allows standard Tauri production origins', () => {
    const env = { NODE_ENV: 'production' }
    expect(isAllowedDesktopOrigin('tauri://localhost', env)).toBe(true)
    expect(isAllowedDesktopOrigin('http://tauri.localhost', env)).toBe(true)
  })

  it('allows localhost:1420 only outside production', () => {
    expect(isAllowedDesktopOrigin('http://localhost:1420', { NODE_ENV: 'development' })).toBe(true)
    expect(isAllowedDesktopOrigin('http://localhost:1420', { NODE_ENV: 'production' })).toBe(false)
  })

  it('rejects wildcard, null, and arbitrary origins', () => {
    expect(isAllowedDesktopOrigin('*')).toBe(false)
    expect(isAllowedDesktopOrigin('null')).toBe(false)
    expect(isAllowedDesktopOrigin(null)).toBe(false)
    expect(isAllowedDesktopOrigin('https://evil.com')).toBe(false)
  })

  it('applies CORS headers and Vary: Origin for allowed origins on desktop API paths', () => {
    const headers = new Headers()
    applyCorsHeaders(headers, 'tauri://localhost', '/api/chat', { NODE_ENV: 'production' })

    expect(headers.get('Vary')).toContain('Origin')
    expect(headers.get('Access-Control-Allow-Origin')).toBe('tauri://localhost')
    expect(headers.get('Access-Control-Allow-Methods')).toContain('POST')
    expect(headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
  })

  it('does not set Access-Control-Allow-Origin for unauthorized origins', () => {
    const headers = new Headers()
    applyCorsHeaders(headers, 'https://evil.com', '/api/chat', { NODE_ENV: 'production' })

    expect(headers.get('Vary')).toContain('Origin')
    expect(headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('ignores non-desktop API paths', () => {
    const headers = new Headers()
    applyCorsHeaders(headers, 'tauri://localhost', '/api/inngest')

    expect(headers.get('Access-Control-Allow-Origin')).toBeNull()
    expect(headers.get('Vary')).toBeNull()
  })
})
