import { useSyncExternalStore } from 'react'
import { getClientKind } from './platform'

const subscribeNoop = () => () => {}

/**
 * 'desktop' inside Tauri, otherwise 'browser'. Server render and hydration report 'browser',
 * so the desktop client switches immediately after hydration without a hydration mismatch.
 * Works on any route: it reads the Tauri globals directly rather than relying on the homepage.
 */
export function useClientKind(): 'desktop' | 'browser' {
  return useSyncExternalStore(subscribeNoop, getClientKind, () => 'browser' as const)
}
