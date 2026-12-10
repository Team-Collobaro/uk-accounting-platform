'use client'

import { useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import { getClientKind } from '@/lib/platform'
import './website-only.css'

export type PlatformState = 'pending' | 'desktop' | 'browser'

const subscribeNoop = () => () => {}

/**
 * Presentation for the three platform states. `children` (the restricted page) is rendered ONLY
 * for 'browser'. While the platform is unresolved ('pending') and inside the desktop app, the page
 * is never rendered, so none of its components mount and none of its effects or data loading run.
 */
export function WebsiteOnlyView({ kind, children }: { kind: PlatformState; children: ReactNode }) {
  if (kind === 'browser') return <>{children}</>

  if (kind === 'pending') {
    return (
      <div className="wo" role="status" aria-busy="true">
        <span className="wo-sr">Loading…</span>
      </div>
    )
  }

  return (
    <div className="wo">
      <main className="wo-main" aria-labelledby="wo-title">
        <h1 id="wo-title" className="wo-title">This area is available on the website</h1>
        <p className="wo-text">Employer and administrator tools aren’t part of the UKATI desktop app. Open UKATI in your web browser to use them.</p>
        <Link href="/dashboard" className="wo-btn">Back to dashboard</Link>
      </main>
    </div>
  )
}

/**
 * PRESENTATION GUARD ONLY. It decides what this client draws. It is not authorization and not
 * proof of an unmodified desktop client: a modified client can skip it, and the server still
 * decides who may see or do anything. Server components under it still execute on the server.
 *
 * The server render and the hydration pass report 'pending', so the restricted page is not
 * rendered into the HTML or mounted before the platform is known. Browsers then render it
 * unchanged; the desktop app shows the notice.
 */
export default function WebsiteOnlyGuard({ children }: { children: ReactNode }) {
  const kind = useSyncExternalStore<PlatformState>(subscribeNoop, getClientKind, () => 'pending')
  return <WebsiteOnlyView kind={kind}>{children}</WebsiteOnlyView>
}
