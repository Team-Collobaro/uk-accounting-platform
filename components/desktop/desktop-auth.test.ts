import React from 'react'
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'
import AuthLayout from '../../app/(auth)/layout'

describe('auth layout: website presentation is the server-rendered default', () => {
  const html = renderToString(React.createElement(AuthLayout, null, React.createElement('p', null, 'child')))

  it('renders the website presentation (no desktop class) so browsers are unchanged', () => {
    expect(html).toContain('auth-shell')
    expect(html).not.toContain('auth-desktop')
    expect(html).toContain('Team Collaboro')
    expect(html).toContain('ukati-logo.jpg')
    expect(html).not.toContain('auth-desktop-toolbar')
  })

  it('includes the pre-paint script that marks the desktop client on any auth route', () => {
    expect(html).toContain('data-client')
    expect(html).toContain('__TAURI_INTERNALS__')
  })

  it('renders its children exactly once', () => {
    expect(html.match(/child/g)?.length).toBe(1)
  })
})

describe('desktop-auth.css scoping', () => {
  const css = fs.readFileSync(path.join(__dirname, 'desktop-auth.css'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
  // Every style rule must be scoped to the desktop wrapper (or the data-client gate), so it can never leak into website pages.
  const ruleBlocks = css.split('}').map(b => b.split('{')[0].trim()).filter(Boolean)

  it('scopes every selector under .auth-desktop, the data-client gate, or a media query', () => {
    const selectors = ruleBlocks
      .filter(s => !s.startsWith('@media'))
      .flatMap(s => s.split(',').map(x => x.trim()))
    expect(selectors.length).toBeGreaterThan(20)
    const unscoped = selectors.filter(s =>
      !s.startsWith('.auth-desktop') &&
      !s.startsWith('html[data-client="desktop"]') &&
      !s.startsWith('[data-theme="light"] .auth-desktop'))
    expect(unscoped).toEqual([])
  })
})
