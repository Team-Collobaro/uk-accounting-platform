'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Download,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import {
  desktopAppDownload,
  detectDesktopPlatform,
  type DetectedDesktopOs,
} from '@/lib/desktopAppDownload'
import { mobileAppDownload } from '@/lib/mobileAppDownload'
import { useClientKind } from '@/lib/useClientKind'
import '@/components/landing/landing.css'
import './download.css'

function AppleLogoIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.7-.14 1.85-1.01 2.97 1.07.08 2.16-.54 2.83-1.34" />
    </svg>
  )
}

function WindowsLogoIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M3 5.55 10.94 4.4v7.15H3V5.55Zm8.94-1.29L21 3v8.55h-9.06V4.26ZM3 12.45h7.94v7.15L3 18.45v-6Zm8.94 0H21V21l-9.06-1.26v-7.29Z" />
    </svg>
  )
}

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    platform?: string
    getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string; platform?: string }>
  }
}

export default function DesktopDownloadPage() {
  const clientKind = useClientKind()
  const [detectedOs, setDetectedOs] = useState<DetectedDesktopOs>('unknown')
  const [copiedMacCmd, setCopiedMacCmd] = useState(false)
  const [liveStatus, setLiveStatus] = useState('')
  const macFixCommand = 'xattr -cr /Applications/UKATI.app'

  useEffect(() => {
    const nav = navigator as NavigatorWithUAData
    setDetectedOs(
      detectDesktopPlatform({
        userAgent: nav.userAgent,
        platform: nav.userAgentData?.platform || nav.platform,
      }),
    )

    if (nav.userAgentData?.getHighEntropyValues) {
      nav.userAgentData
        .getHighEntropyValues(['architecture', 'platform'])
        .then((values) => {
          setDetectedOs(
            detectDesktopPlatform({
              userAgent: nav.userAgent,
              platform: values.platform || nav.platform,
              architecture: values.architecture,
            }),
          )
        })
        .catch(() => {})
    }
  }, [])

  async function handleCopyMacCommand() {
    try {
      await navigator.clipboard.writeText(macFixCommand)
      setCopiedMacCmd(true)
      setLiveStatus('Copied Terminal command.')
      window.setTimeout(() => setCopiedMacCmd(false), 2500)
    } catch {
      setLiveStatus('Could not copy automatically.')
    }
  }

  if (clientKind === 'desktop') {
    return (
      <div className="lp dl-page">
        <main className="dl-main">
          <div className="lp-container">
            <div className="dl-in-desktop">
              <div className="dl-os-icon">
                <ShieldCheck size={26} aria-hidden="true" />
              </div>
              <h1>You&apos;re using UKATI Desktop v{desktopAppDownload.version}</h1>
              <Link href="/dashboard" className="lp-btn lp-btn-gold">
                <ArrowLeft size={16} aria-hidden="true" /> Back to Dashboard
              </Link>
            </div>
          </div>
        </main>
      </div>
    )
  }

  const win = desktopAppDownload.windows.x64
  const macArm = desktopAppDownload.apple.appleSilicon
  const macIntel = desktopAppDownload.apple.intel

  return (
    <div className="lp dl-page">
      <div role="status" aria-live="polite" className="dl-sr-only">
        {liveStatus}
      </div>

      {/* Header */}
      <header className="lp-header">
        <div className="lp-container lp-header-inner">
          <Link href="/" className="lp-brand" aria-label="UKATI home">
            <Image src="/logo-no-background.png" alt="UKATI logo" width={68} height={68} priority />
            <span className="lp-brand-text">
              <span className="lp-brand-l1">UK</span>
              <span className="lp-brand-l2">Accounting &amp; Taxation</span>
              <span className="lp-brand-l3">Institute</span>
            </span>
          </Link>

          <nav className="lp-nav" aria-label="Primary">
            <Link href="/">Home</Link>
            <Link href="/courses">Courses</Link>
            <Link href="/download">Desktop App</Link>
          </nav>

          <div className="lp-header-actions">
            <ThemeToggle collapsed />
            <Link href="/login" className="lp-btn lp-btn-text lp-hide-sm">Sign in</Link>
            <Link href="/dashboard" className="lp-btn lp-btn-gold lp-hide-sm">Student portal</Link>
          </div>
        </div>
      </header>

      <main className="dl-main">
        <div className="lp-container dl-shell">
          {/* Simple Hero */}
          <section className="dl-hero" aria-labelledby="download-heading">
            <span className="dl-version-pill">Version {desktopAppDownload.version}</span>
            <h1 id="download-heading">
              Download <span className="lp-gold-text">UKATI Desktop</span>
            </h1>
            <p className="dl-hero-lead">Choose Windows or Apple macOS below.</p>
          </section>

          {/* Clean 2-Card Platform Grid */}
          <section id="platforms" className="dl-platforms" aria-label="Desktop downloads">
            {/* Windows */}
            <article className={`dl-os-card${detectedOs === 'windows' ? ' is-highlighted' : ''}`}>
              <div className="dl-os-head">
                <div className="dl-os-identity">
                  <div className="dl-os-icon windows">
                    <WindowsLogoIcon size={24} />
                  </div>
                  <div>
                    <h2>Windows</h2>
                    <p className="dl-os-sub">Windows 10 &amp; 11 · 64-bit</p>
                  </div>
                </div>
                <span className="dl-ver-badge">v{win.version}</span>
              </div>

              <div className="dl-card-actions">
                <a
                  href={win.url}
                  download={win.fileName}
                  className="lp-btn lp-btn-gold"
                  aria-label={`Download UKATI Desktop v${win.version} for Windows 64-bit`}
                >
                  <Download size={17} aria-hidden="true" />
                  Download for Windows
                  <span className="dl-btn-size">{win.sizeLabel}</span>
                </a>
              </div>
            </article>

            {/* Apple macOS */}
            <article className={`dl-os-card${detectedOs.startsWith('apple') ? ' is-highlighted' : ''}`}>
              <div className="dl-os-head">
                <div className="dl-os-identity">
                  <div className="dl-os-icon">
                    <AppleLogoIcon size={26} />
                  </div>
                  <div>
                    <h2>Apple macOS</h2>
                    <p className="dl-os-sub">macOS 11 or later</p>
                  </div>
                </div>
                <span className="dl-ver-badge">v{macArm.version}</span>
              </div>

              <div className="dl-card-actions">
                <a
                  href={macArm.url}
                  download={macArm.fileName}
                  className="lp-btn lp-btn-gold"
                  aria-label={`Download UKATI Desktop v${macArm.version} for Apple Silicon Mac`}
                >
                  <Download size={17} aria-hidden="true" />
                  Apple Silicon (M1–M4)
                  <span className="dl-btn-size">{macArm.sizeLabel}</span>
                </a>
                <a
                  href={macIntel.url}
                  download={macIntel.fileName}
                  className="lp-btn lp-btn-ghost"
                  aria-label={`Download UKATI Desktop v${macIntel.version} for Intel Mac`}
                >
                  <Download size={17} aria-hidden="true" />
                  Intel Mac
                  <span className="dl-btn-size">{macIntel.sizeLabel}</span>
                </a>
                <p className="dl-chip-hint">Not sure? Click  → About This Mac.</p>
              </div>
            </article>
          </section>

          {/* Compact Install Help (collapsed by default) */}
          <section id="install-guides" className="dl-help" aria-labelledby="help-heading">
            <h2 id="help-heading" className="dl-help-heading">Installation help</h2>
            <div className="dl-accordion-list">
              <details className="dl-details">
                <summary>
                  <ChevronDown size={17} className="dl-chevron" aria-hidden="true" />
                  <span>Windows setup</span>
                </summary>
                <div className="dl-details-body">
                  <ol className="dl-steps-ol">
                    <li>Open <code>{win.fileName}</code> and follow the installer.</li>
                    <li>If Windows SmartScreen appears, click <strong>More info</strong> → <strong>Run anyway</strong>.</li>
                    <li>Launch UKATI and sign in with your student account.</li>
                  </ol>
                </div>
              </details>

              <details className="dl-details">
                <summary>
                  <ChevronDown size={17} className="dl-chevron" aria-hidden="true" />
                  <span>macOS setup</span>
                </summary>
                <div className="dl-details-body">
                  <ol className="dl-steps-ol">
                    <li>Open the downloaded <code>.dmg</code> and drag <strong>UKATI.app</strong> into <strong>Applications</strong>.</li>
                    <li>If macOS says &ldquo;UKATI.app is damaged&rdquo;, run this command once in Terminal:</li>
                  </ol>
                  <div className="dl-cmd-row">
                    <code>{macFixCommand}</code>
                    <button
                      type="button"
                      className="dl-copy-btn"
                      onClick={handleCopyMacCommand}
                      aria-label="Copy macOS Terminal command"
                    >
                      {copiedMacCmd ? (
                        <>
                          <Check size={13} aria-hidden="true" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={13} aria-hidden="true" /> Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </details>
            </div>
          </section>

          {/* Compact Mobile Companion Strip */}
          <section className="dl-mobile-strip" aria-labelledby="mobile-companion-heading">
            <div>
              <h2 id="mobile-companion-heading">Mobile Exam Companion</h2>
              <p>For QR exam pairing on Android &amp; iOS.</p>
            </div>
            <div className="dl-mobile-actions">
              <a
                href={mobileAppDownload.android.url}
                download={mobileAppDownload.android.fileName}
                className="lp-btn lp-btn-ghost"
              >
                <Smartphone size={16} aria-hidden="true" />
                Android (v{mobileAppDownload.android.version})
              </a>
              <a
                href={mobileAppDownload.ios.url}
                download={mobileAppDownload.ios.fileName}
                className="lp-btn lp-btn-ghost"
              >
                <Smartphone size={16} aria-hidden="true" />
                iOS (v{mobileAppDownload.ios.version})
              </a>
            </div>
          </section>
        </div>
      </main>

      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-bottom" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
            <span>© {new Date().getFullYear()} Team Collaboro Pvt Ltd · UKATI v{desktopAppDownload.version}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
              <Link href="/">Home</Link>
              <Link href="/login">Sign in</Link>
              <Link href="/dashboard">Dashboard</Link>
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
