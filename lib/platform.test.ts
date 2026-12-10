import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { isTauri, getClientKind } from './platform'

describe('Platform detection (lib/platform.ts)', () => {
  const originalWindow = global.window

  afterEach(() => {
    if (originalWindow !== undefined) {
      global.window = originalWindow
    } else {
      // @ts-expect-error cleanup mocked global window
      delete global.window
    }
  })

  it('detects server-side environment as browser fallback', () => {
    // @ts-expect-error simulating SSR
    delete global.window
    expect(isTauri()).toBe(false)
    expect(getClientKind()).toBe('browser')
  })

  it('detects standard web browser environment without Tauri internals', () => {
    // @ts-expect-error simulating browser window
    global.window = {}
    expect(isTauri()).toBe(false)
    expect(getClientKind()).toBe('browser')
  })

  it('detects desktop client via window.__TAURI_INTERNALS__', () => {
    // @ts-expect-error simulating Tauri v2 environment
    global.window = { __TAURI_INTERNALS__: {} }
    expect(isTauri()).toBe(true)
    expect(getClientKind()).toBe('desktop')
  })

  it('detects desktop client via window.__TAURI__', () => {
    // @ts-expect-error simulating legacy/alternate Tauri environment
    global.window = { __TAURI__: {} }
    expect(isTauri()).toBe(true)
    expect(getClientKind()).toBe('desktop')
  })
})
