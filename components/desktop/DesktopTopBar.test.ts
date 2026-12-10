import React from 'react'
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import DesktopTopBar from './DesktopTopBar'
import fs from 'node:fs'
import path from 'node:path'

describe('DesktopTopBar component rendering', () => {
  it('renders top bar header, title, lockdown pill, exit button, and theme toggle', () => {
    const html = renderToString(React.createElement(DesktopTopBar, { title: 'M01 · UK Compliance Landscape' }))

    expect(html).toContain('class="dws-topbar"')
    expect(html).toContain('class="dws-title"')
    expect(html).toContain('M01 · UK Compliance Landscape')
    expect(html).toContain('class="dws-actions"')
    expect(html).toContain('Standard Mode')
    expect(html).toContain('Exit UKATI')
    // Theme toggle button rendered inside actions
    expect(html).toContain('title="Theme:')
  })
})

describe('desktop-shell.css style contracts', () => {
  const cssPath = path.resolve(process.cwd(), 'components/desktop/desktop-shell.css')
  const cssContent = fs.readFileSync(cssPath, 'utf8')

  it('contains pre-hydration hiding rule targeting unhydrated desktop shell', () => {
    // Before hydration, hides .student-shell until .student-shell--desktop is applied
    expect(cssContent).toContain('html[data-client="desktop"] .student-shell:not(.student-shell--desktop)')
    expect(cssContent).toMatch(/visibility:\s*hidden/)
  })

  it('defines desktop 2-column grid layout for sidebar and main content', () => {
    expect(cssContent).toContain('.student-shell--desktop')
    expect(cssContent).toMatch(/grid-template-columns:\s*252px\s+minmax\(0,\s*1fr\)/)
    expect(cssContent).toMatch(/grid-template-rows:\s*52px\s+minmax\(0,\s*1fr\)/)
  })

  it('sets inset focus outline for accessible keyboard navigation', () => {
    expect(cssContent).toContain('outline: 3px solid var(--accent)')
    expect(cssContent).toContain('outline-offset: -3px')
  })
})

describe('Dashboard layout pre-hydration clientKindScript', () => {
  it('marks html data-client="desktop" only when Tauri globals are present', () => {
    const layoutPath = path.resolve(process.cwd(), 'app/(dashboard)/layout.tsx')
    const layoutContent = fs.readFileSync(layoutPath, 'utf8')

    const match = layoutContent.match(/const clientKindScript = `([\s\S]*?)`/)
    expect(match).not.toBeNull()
    const scriptBody = match![1]

    // Simulate browser environment without Tauri
    const mockDocBrowser = {
      documentElement: {
        attributes: {} as Record<string, string>,
        setAttribute(k: string, v: string) {
          this.attributes[k] = v
        },
      },
    }
    const mockWindowBrowser = {}
    const fnBrowser = new Function('window', 'document', scriptBody)
    fnBrowser(mockWindowBrowser, mockDocBrowser)
    expect(mockDocBrowser.documentElement.attributes['data-client']).toBeUndefined()

    // Simulate Tauri desktop environment
    const mockDocDesktop = {
      documentElement: {
        attributes: {} as Record<string, string>,
        setAttribute(k: string, v: string) {
          this.attributes[k] = v
        },
      },
    }
    const mockWindowDesktop = { __TAURI_INTERNALS__: {} }
    const fnDesktop = new Function('window', 'document', scriptBody)
    fnDesktop(mockWindowDesktop, mockDocDesktop)
    expect(mockDocDesktop.documentElement.attributes['data-client']).toBe('desktop')
  })
})
