'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import { getClientKind } from '@/lib/platform'
import './platform-gate.css'

type Kind = 'desktop' | 'browser' | 'unknown'

const subscribe = () => () => {}
const getSnapshot = (): Kind => getClientKind()
// Server render and hydration pass: the client is not known yet.
const getServerSnapshot = (): Kind => 'unknown'

/**
 * Picks the desktop or browser view without a hydration mismatch.
 *
 * Until the client is known (SSR + hydration) both views are rendered and
 * platform-gate.css hides the wrong one using `html[data-client]`, which the
 * inline script in app/page.tsx sets before first paint. After hydration only
 * the matching view stays mounted.
 */
export default function PlatformGate({ desktop, browser }: { desktop: ReactNode; browser: ReactNode }) {
  const kind = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  if (kind === 'desktop') return <>{desktop}</>
  if (kind === 'browser') return <>{browser}</>
  return (
    <>
      <div data-platform="desktop">{desktop}</div>
      <div data-platform="browser">{browser}</div>
    </>
  )
}
