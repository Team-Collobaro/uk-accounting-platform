'use client'

import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import './desktop-welcome.css'

/**
 * Welcome screen for the installed desktop (Tauri) client. Browser visitors
 * get the marketing landing page instead — see components/PlatformGate.tsx.
 */
export default function DesktopWelcome() {
  return (
    <div className="dw">
      <div className="dw-toolbar">
        <ThemeToggle collapsed />
      </div>

      <main className="dw-main" aria-labelledby="dw-title">
        <Image
          className="dw-logo"
          src="/logo-no-background.png"
          alt="UKATI logo"
          width={112}
          height={112}
        />
        <p className="dw-eyebrow">UK Accounting &amp; Taxation Institute</p>
        <h1 id="dw-title" className="dw-title">Welcome to UKATI</h1>
        <p className="dw-lead">
          Sign in to pick up your accounting and tax course where you left off,
          or create an account to get started.
        </p>

        <div className="dw-actions">
          <Link href="/login" className="dw-btn dw-btn-primary">
            Sign in <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link href="/register" className="dw-btn dw-btn-secondary">
            Create account
          </Link>
        </div>
      </main>
    </div>
  )
}
