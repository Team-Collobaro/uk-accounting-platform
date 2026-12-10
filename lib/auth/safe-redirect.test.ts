import { describe, it, expect } from 'vitest'
import { safeStudentRedirect } from './safe-redirect'

const FALLBACK = '/dashboard'

describe('safeStudentRedirect: allowed student routes', () => {
  const allowed: Array<[string, string]> = [
    ['/dashboard', '/dashboard'], ['/courses', '/courses'], ['/progress', '/progress'], ['/certificate', '/certificate'],
    ['/front-matter', '/front-matter'], ['/course/m01', '/course/m01'], ['/course/m13', '/course/m13'], ['/course/m87', '/course/m87'],
  ]
  for (const [input, expected] of allowed) it(`keeps ${input}`, () => expect(safeStudentRedirect(input)).toBe(expected))

  it('normalises harmless forms', () => {
    expect(safeStudentRedirect('/progress/')).toBe('/progress')
    expect(safeStudentRedirect('/./dashboard')).toBe('/dashboard')
  })

  it('keeps only the path: query strings and hashes are dropped (existing flows never carry them)', () => {
    expect(safeStudentRedirect('/course/m13?tab=1')).toBe('/course/m13')
    expect(safeStudentRedirect('/front-matter#contents')).toBe('/front-matter')
    expect(safeStudentRedirect('/dashboard?x=1#y')).toBe('/dashboard')
  })
})

describe('safeStudentRedirect: restricted and unknown routes fall back to /dashboard', () => {
  const restricted = [
    '/employer', '/employer/team', '/employers', '/superadmin', '/superadmin/login', '/api/progress', '/api/superadmin/overview',
    '/login', '/register', '/reset-password', '/update-password', '/verify/abc', '/auth/callback', '/',
    '/course', '/course/', '/course/m999', '/course/m00', '/course/appA', '/course/m13/extra', '/course/m13/../../employer',
    '/dashboard/extra', '/Dashboard', '/dashboard.html',
  ]
  for (const input of restricted) it(`rejects ${input}`, () => expect(safeStudentRedirect(input)).toBe(FALLBACK))
})

describe('safeStudentRedirect: bypass attempts', () => {
  const attacks: Array<[string, unknown]> = [
    ['absolute https URL', 'https://evil.example/dashboard'],
    ['absolute http URL', 'http://evil.example'],
    ['protocol-relative URL', '//evil.example/dashboard'],
    ['backslash after slash', '/\\evil.example'],
    ['backslash in path', '/dashboard\\..\\employer'],
    ['javascript scheme', 'javascript:alert(1)'],
    ['data scheme', 'data:text/html,hi'],
    ['no leading slash', 'dashboard'],
    ['encoded dot segments', '/%2e%2e/superadmin'],
    ['encoded slash', '/%2Fevil.example'],
    ['encoded backslash', '/%5Cevil.example'],
    ['double-encoded', '/%252e%252e/employer'],
    ['encoded newline', '/dashboard%0d%0aLocation:evil'],
    ['literal newline', '/dashboard\n'],
    ['carriage return', '/dashboard\r/employer'],
    ['tab', '/dash\tboard'],
    ['space', '/dashboard '],
    ['NUL byte', '/dashboard\u0000'],
    ['DEL', '/dashboard\u007f'],
    ['dot segments reaching a restricted route', '/dashboard/../employer'],
    ['semicolon path trick', '/dashboard;/../employer'],
    ['userinfo trick', '/@evil.example'],
    ['fullwidth slash', '／employer'],
    ['very long path', '/dashboard/' + 'a'.repeat(300)],
    ['empty string', ''],
    ['null', null],
    ['undefined', undefined],
    ['number', 123],
    ['object', { toString: () => '/dashboard' }],
    ['array', ['/dashboard']],
  ]
  for (const [label, input] of attacks) it(`falls back for ${label}`, () => expect(safeStudentRedirect(input)).toBe(FALLBACK))

  it('always returns a same-site absolute path from the allowlist', () => {
    for (const [, input] of attacks) {
      const out = safeStudentRedirect(input)
      expect(out.startsWith('/')).toBe(true)
      expect(out.startsWith('//')).toBe(false)
      expect(/[\\%?#\s]/.test(out)).toBe(false)
    }
  })
})
