import React from 'react'
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'
import WebsiteOnlyGuard, { WebsiteOnlyView } from './WebsiteOnly'

// A restricted child that records every time React renders it. A component that is never rendered
// can never mount and can never run an effect or start a request.
function probe() {
  const state = { renders: 0 }
  const Restricted = () => { state.renders++; return React.createElement('p', null, 'RESTRICTED PAGE') }
  return { state, node: React.createElement(Restricted) }
}

describe('WebsiteOnlyView', () => {
  it('browser: renders the restricted page unchanged', () => {
    const { state, node } = probe()
    const html = renderToString(React.createElement(WebsiteOnlyView, { kind: 'browser', children: node }))
    expect(html).toContain('RESTRICTED PAGE')
    expect(state.renders).toBe(1)
  })

  it('desktop: shows the notice and never renders the restricted page', () => {
    const { state, node } = probe()
    const html = renderToString(React.createElement(WebsiteOnlyView, { kind: 'desktop', children: node }))
    expect(html).toContain('This area is available on the website')
    expect(html).not.toContain('RESTRICTED PAGE')
    expect(state.renders).toBe(0)
  })

  it('desktop: offers one way out, back to the student dashboard', () => {
    const html = renderToString(React.createElement(WebsiteOnlyView, { kind: 'desktop', children: React.createElement('p', null, 'x') }))
    expect(html.match(/href="/g)?.length).toBe(1)
    expect(html).toContain('href="/dashboard"')
    expect(html).toContain('aria-labelledby="wo-title"')
  })

  it('pending: neutral view, the restricted page is not rendered', () => {
    const { state, node } = probe()
    const html = renderToString(React.createElement(WebsiteOnlyView, { kind: 'pending', children: node }))
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('RESTRICTED PAGE')
    expect(html).not.toContain('href=')
    expect(state.renders).toBe(0)
  })
})

describe('WebsiteOnlyGuard before the platform is known', () => {
  it('the server render and hydration pass show the pending view and never render the restricted page', () => {
    const { state, node } = probe()
    const html = renderToString(React.createElement(WebsiteOnlyGuard, null, node))
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('RESTRICTED PAGE')
    expect(state.renders).toBe(0)
  })
})

describe('static source guards: restricted routes are wrapped (reads source, runs nothing)', () => {
  const root = path.resolve(__dirname, '../..')
  const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8')

  for (const file of ['app/superadmin/layout.tsx', 'app/employers/layout.tsx']) {
    it(`${file} wraps its children in the guard`, () => {
      expect(read(file)).toMatch(/<WebsiteOnlyGuard>\{children\}<\/WebsiteOnlyGuard>/)
    })
  }

  it('the employer layout mounts its shell (and its effects) only inside the guard', () => {
    const src = read('app/(employer)/layout.tsx')
    expect(src.indexOf('<WebsiteOnlyGuard>')).toBeGreaterThan(-1)
    expect(src.indexOf('<WebsiteOnlyGuard>')).toBeLessThan(src.indexOf('<EmployerShell>'))
    expect(src).toMatch(/export default function EmployerLayout/)
    expect(src).not.toMatch(/export default function EmployerShell/)
  })

  it('the public certificate verification route is not guarded', () => {
    expect(fs.existsSync(path.join(root, 'app/verify/layout.tsx'))).toBe(false)
  })
})
