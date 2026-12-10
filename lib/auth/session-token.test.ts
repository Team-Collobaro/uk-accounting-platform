import { describe, it, expect } from 'vitest'
import {
  parseBearerHeader,
  sessionIdFromVerifiedToken,
  parseClientKind,
} from './session-token'

describe('Session Token Helpers', () => {
  it('parses absent Authorization header', () => {
    expect(parseBearerHeader(null)).toEqual({ kind: 'absent' })
  })

  it('detects malformed Bearer header', () => {
    expect(parseBearerHeader('')).toEqual({ kind: 'invalid' })
    expect(parseBearerHeader('Basic abc123==')).toEqual({ kind: 'invalid' })
    expect(parseBearerHeader('Bearer')).toEqual({ kind: 'invalid' })
    expect(parseBearerHeader('Bearer ')).toEqual({ kind: 'invalid' })
    expect(parseBearerHeader('Bearer token1 token2')).toEqual({ kind: 'invalid' })
  })

  it('extracts valid Bearer token', () => {
    expect(parseBearerHeader('Bearer abc.def.ghi')).toEqual({
      kind: 'present',
      token: 'abc.def.ghi',
    })
    expect(parseBearerHeader('bearer my-secret-jwt')).toEqual({
      kind: 'present',
      token: 'my-secret-jwt',
    })
  })

  it('extracts session_id claim from JWT', () => {
    const claims = { sub: 'user-123', session_id: 'session-456' }
    const base64 = Buffer.from(JSON.stringify(claims)).toString('base64url')
    const token = `header.${base64}.sig`

    expect(sessionIdFromVerifiedToken(token)).toBe('session-456')
  })

  it('falls back to sub claim if session_id is absent in JWT', () => {
    const claims = { sub: 'user-789' }
    const base64 = Buffer.from(JSON.stringify(claims)).toString('base64url')
    const token = `header.${base64}.sig`

    expect(sessionIdFromVerifiedToken(token)).toBe('user-789')
  })

  it('handles invalid JWT strings safely', () => {
    expect(sessionIdFromVerifiedToken('invalid-jwt')).toBeNull()
    expect(sessionIdFromVerifiedToken('')).toBeNull()
  })

  it('validates clientKind values strictly', () => {
    expect(parseClientKind('desktop')).toBe('desktop')
    expect(parseClientKind('browser')).toBe('browser')
    expect(parseClientKind('mobile')).toBe('mobile')
    expect(parseClientKind('other')).toBeNull()
    expect(parseClientKind(null)).toBeNull()
    expect(parseClientKind(undefined)).toBeNull()
  })
})
