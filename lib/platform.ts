/**
 * Platform detection helpers for desktop (Tauri) vs web browser.
 */

export function isTauri(): boolean {
  if (typeof window === 'undefined') return false
  return '__TAURI_INTERNALS__' in window || '__TAURI__' in window
}

export function getClientKind(): 'desktop' | 'browser' {
  return isTauri() ? 'desktop' : 'browser'
}
