'use client'

import { useEffect, useState } from 'react'
import { Power, ShieldCheck, ShieldOff } from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import './desktop-shell.css'

declare global {
  interface Window {
    __UKATI_LOCKDOWN_ACTIVE__?: boolean
    __UKATI_DESKTOP__?: {
      isLockedDown: () => boolean
      setLockdown: (enable: boolean) => void
      exitApp: () => void
      requestPermissions?: () => void
      openPrivacySettings?: (pane?: 'microphone' | 'speech' | 'camera') => void
      getPermissionStatus?: () => { microphone: string; speech: string; camera: string } | null
    }
  }
}

/**
 * Compact top bar for the desktop workspace shell. Displays the current route title,
 * the active Kiosk Lockdown status badge, ThemeToggle, and a dedicated
 * Exit UKATI button (essential when the native titlebar and OS Dock/Menu Bar are locked).
 */
export default function DesktopTopBar({ title }: { title: string }) {
  const [lockedDown, setLockedDown] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.__UKATI_LOCKDOWN_ACTIVE__ === 'boolean') {
      setLockedDown(window.__UKATI_LOCKDOWN_ACTIVE__)
    }

    const handleLockdownChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail
      if (typeof detail === 'boolean') {
        setLockedDown(detail)
      } else if (typeof window.__UKATI_LOCKDOWN_ACTIVE__ === 'boolean') {
        setLockedDown(window.__UKATI_LOCKDOWN_ACTIVE__)
      }
    }

    window.addEventListener('ukati-lockdown-changed', handleLockdownChange)
    return () => window.removeEventListener('ukati-lockdown-changed', handleLockdownChange)
  }, [])

  const handleExitApp = () => {
    window.__UKATI_DESKTOP__?.exitApp()
  }

  return (
    <header className="dws-topbar">
      <p className="dws-title">{title}</p>
      <div className="dws-actions">
        <span
          className={`dws-lockdown-pill ${lockedDown ? 'active' : 'inactive'}`}
          title={lockedDown ? 'Exam Kiosk Lockdown is enforced during assessments' : 'Standard learning mode (Lockdown engages automatically on Knowledge Checks)'}
        >
          {lockedDown ? <ShieldCheck size={14} /> : <ShieldOff size={14} />}
          <span>{lockedDown ? 'Lockdown Active' : 'Standard Mode'}</span>
        </span>
        <ThemeToggle collapsed />
        <button
          type="button"
          onClick={handleExitApp}
          className="dws-exit-btn"
          title="Exit UKATI Desktop (Cmd/Ctrl + Shift + Q)"
        >
          <Power size={14} />
          <span>Exit UKATI</span>
        </button>
      </div>
    </header>
  )
}
