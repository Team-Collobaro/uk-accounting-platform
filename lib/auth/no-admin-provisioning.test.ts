import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(__dirname, '../..')

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) sourceFiles(full, out)
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(full)
  }
  return out
}

// These are STATIC source guards: they read source text and fail if a forbidden call is added back.
// They do not execute the login handler. Runtime behaviour of a failed admin sign-in was checked
// separately in an isolated stack (see docs/admin-security-correction-verification.md).
describe('static source guards: no caller provisions or resets administrator accounts', () => {
  const files = ['app', 'components', 'lib', 'context'].flatMap(d => sourceFiles(path.join(root, d)))

  it('static: no application source references /api/superadmin/setup', () => {
    const offenders = files.filter(f => fs.readFileSync(f, 'utf8').includes('/api/superadmin/setup'))
    expect(offenders.map(f => path.relative(root, f))).toEqual([])
  })

  it('static: login source has one signInWithPassword call and no provisioning, reset or password-update calls', () => {
    const login = fs.readFileSync(path.join(root, 'app/(auth)/login/page.tsx'), 'utf8')
    expect(login.match(/signInWithPassword\(/g)?.length).toBe(1)
    for (const needle of ['superadmin/setup', 'resetPasswordForEmail', 'updateUser(', 'auth.admin']) {
      expect(login.includes(needle), needle).toBe(false)
    }
  })

  it('static: login source does not compare user_metadata.role to superadmin', () => {
    const login = fs.readFileSync(path.join(root, 'app/(auth)/login/page.tsx'), 'utf8')
    expect(/user_metadata\??\.role\s*===\s*'superadmin'/.test(login)).toBe(false)
  })
})
