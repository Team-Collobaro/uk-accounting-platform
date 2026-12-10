import React from 'react'
import { describe, it, expect, afterEach } from 'vitest'
import { renderToString } from 'react-dom/server'
import PlatformGate from '../PlatformGate'
import DesktopWelcome from './DesktopWelcome'
import { getClientKind } from '@/lib/platform'
import fs from 'node:fs'
import path from 'node:path'

describe('DesktopWelcome component and navigation', () => {
  it('renders UKATI welcome heading, logo, and navigation links', () => {
    const html = renderToString(React.createElement(DesktopWelcome))

    // Heading and accessibility
    expect(html).toContain('Welcome to UKATI')
    expect(html).toContain('id="dw-title"')
    expect(html).toContain('aria-labelledby="dw-title"')
    expect(html).toContain('UK Accounting &amp; Taxation Institute')

    // Logo
    expect(html).toContain('alt="UKATI logo"')
    expect(html).toContain('logo-no-background.png')

    // Navigation links (without submitting credentials or creating accounts)
    expect(html).toContain('href="/login"')
    expect(html).toContain('Sign in')
    expect(html).toContain('href="/register"')
    expect(html).toContain('Create account')

    // Theme toggle toolbar
    expect(html).toContain('dw-toolbar')
  })
})

describe('PlatformGate SSR, CSS contract, and first-paint behavior', () => {
  const originalWindow = global.window

  afterEach(() => {
    if (originalWindow !== undefined) {
      global.window = originalWindow
    } else {
      // @ts-expect-error cleanup global window
      delete global.window
    }
  })

  it('renders both platforms during SSR to prevent hydration mismatch', () => {
    // In server environment (renderToString), React always calls getServerSnapshot() which returns 'unknown'
    const desktopNode = React.createElement('div', { id: 'test-desktop-view' }, 'Desktop Content')
    const browserNode = React.createElement('div', { id: 'test-browser-view' }, 'Browser Content')

    const ssrHtml = renderToString(
      React.createElement(PlatformGate, { desktop: desktopNode, browser: browserNode })
    )

    expect(ssrHtml).toContain('data-platform="desktop"')
    expect(ssrHtml).toContain('data-platform="browser"')
    expect(ssrHtml).toContain('id="test-desktop-view"')
    expect(ssrHtml).toContain('id="test-browser-view"')
  })

  it('resolves client snapshot to desktop in Tauri environment', () => {
    // @ts-expect-error Mock Tauri window
    global.window = { __TAURI_INTERNALS__: {} }

    // getClientKind() is what PlatformGate's getSnapshot() calls on client hydration
    const clientKind = getClientKind()
    expect(clientKind).toBe('desktop')
  })

  it('resolves client snapshot to browser in standard web browser environment', () => {
    // @ts-expect-error Mock regular browser window
    global.window = {}

    // getClientKind() is what PlatformGate's getSnapshot() calls on client hydration
    const clientKind = getClientKind()
    expect(clientKind).toBe('browser')
  })

  it('verifies platform-gate.css hiding rules match client attribute expectations', () => {
    const cssPath = path.resolve(process.cwd(), 'components/platform-gate.css')
    const cssContent = fs.readFileSync(cssPath, 'utf8')

    // Expect CSS rules hiding the unselected platform:
    // 1. When html[data-client="desktop"], hide browser platform
    expect(cssContent).toMatch(/html\[data-client="desktop"\]\s+\[data-platform="browser"\]/)
    // 2. When html:not([data-client="desktop"]), hide desktop platform
    expect(cssContent).toMatch(/html:not\(\[data-client="desktop"\]\)\s+\[data-platform="desktop"\]/)
    expect(cssContent).toContain('display: none;')
  })

  it('validates the inline clientKindScript from app/page.tsx', () => {
    const pagePath = path.resolve(process.cwd(), 'app/page.tsx')
    const pageContent = fs.readFileSync(pagePath, 'utf8')

    // Extract clientKindScript
    const match = pageContent.match(/const clientKindScript = `([\s\S]*?)`/)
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
