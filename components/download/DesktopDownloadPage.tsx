'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  Info,
  Laptop,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import {
  desktopAppDownload,
  detectDesktopPlatform,
  getRecommendedBuild,
  type DesktopInstallerBuild,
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
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [liveStatus, setLiveStatus] = useState('')

  useEffect(() => {
    const nav = navigator as NavigatorWithUAData
    const initial = detectDesktopPlatform({
      userAgent: nav.userAgent,
      platform: nav.userAgentData?.platform || nav.platform,
    })
    setDetectedOs(initial)

    if (nav.userAgentData?.getHighEntropyValues) {
      nav.userAgentData
        .getHighEntropyValues(['architecture', 'platform'])
        .then((values) => {
          const refined = detectDesktopPlatform({
            userAgent: nav.userAgent,
            platform: values.platform || nav.platform,
            architecture: values.architecture,
          })
          setDetectedOs(refined)
        })
        .catch(() => {})
    }
  }, [])

  const recommended = getRecommendedBuild(detectedOs)

  async function handleCopySha(build: DesktopInstallerBuild) {
    if (!build.sha256) return
    try {
      await navigator.clipboard.writeText(build.sha256)
      setCopiedId(build.id)
      setLiveStatus(`Copied SHA-256 checksum for ${build.fileName}.`)
      window.setTimeout(() => setCopiedId((prev) => (prev === build.id ? null : prev)), 2500)
    } catch {
      setLiveStatus('Could not copy checksum automatically. Select and copy the hash manually.')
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
              <p className="dl-hero-lead" style={{ fontSize: 16 }}>
                Your desktop workspace already has the latest courses, Real-Classroom AI Tutor, and Exam Lockdown features enabled.
              </p>
              <Link href="/dashboard" className="lp-btn lp-btn-gold">
                <ArrowLeft size={16} aria-hidden="true" /> Return to Dashboard
              </Link>
            </div>
          </div>
        </main>
      </div>
    )
  }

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
            <Link href="#platforms">Windows &amp; macOS</Link>
            <Link href="#included">What&apos;s included</Link>
            <Link href="#install-guides">Install guide</Link>
            <Link href="/courses">Courses</Link>
          </nav>

          <div className="lp-header-actions">
            <ThemeToggle collapsed />
            <Link href="/login" className="lp-btn lp-btn-text lp-hide-sm">Sign in</Link>
            <Link href="/dashboard" className="lp-btn lp-btn-gold lp-hide-sm">Student portal</Link>
          </div>
        </div>
      </header>

      <main className="dl-main">
        <div className="lp-container">
          {/* Hero */}
          <section className="dl-hero" aria-labelledby="download-heading">
            <div className="dl-version-pill">
              <Laptop size={14} aria-hidden="true" />
              <span>UKATI Desktop · Latest Release v{desktopAppDownload.version} · {desktopAppDownload.releaseDate}</span>
            </div>
            <h1 id="download-heading">
              Download <span className="lp-gold-text">UKATI Desktop</span> for Windows &amp; Apple macOS
            </h1>
            <p className="dl-hero-lead">
              Study faster in a focused native desktop app. Every Windows and Apple macOS build includes all 3 UKATI courses,
              the Real-Classroom AI Tutor, Welcome Back / Learn Again resume, and native Exam Lockdown Mode.
            </p>

            {recommended && (
              <div className="dl-detected">
                <div className="dl-detected-copy">
                  <span className="dl-detected-kicker">
                    {detectedOs === 'apple'
                      ? 'Detected Apple macOS · Recommended for M1–M4 Macs'
                      : `Recommended for your device · v${recommended.version}`}
                  </span>
                  <div className="dl-detected-title">{recommended.name}</div>
                  <div className="dl-detected-meta">
                    {recommended.fileName} · {recommended.sizeLabel} · {recommended.requirements}
                  </div>
                </div>
                <a
                  href={recommended.url}
                  download={recommended.fileName}
                  className="lp-btn lp-btn-gold lp-btn-lg"
                >
                  <Download size={18} aria-hidden="true" />
                  Download v{recommended.version} ({recommended.osFamily === 'windows' ? 'Windows' : recommended.chipLabel})
                </a>
              </div>
            )}
          </section>

          {/* Platform Download Cards: Windows & Apple macOS */}
          <section id="platforms" className="dl-platforms" aria-label="Desktop downloads by operating system">
            {/* Windows Card */}
            <article className={`dl-os-card${detectedOs === 'windows' ? ' is-highlighted' : ''}`}>
              <div className="dl-os-head">
                <div className="dl-os-identity">
                  <div className="dl-os-icon windows">
                    <WindowsLogoIcon size={24} />
                  </div>
                  <div>
                    <h2>Windows</h2>
                    <p className="dl-os-sub">Windows 10 &amp; Windows 11 (64-bit PCs)</p>
                  </div>
                </div>
                <span className="dl-ver-badge">v{desktopAppDownload.windows.x64.version}</span>
              </div>

              <div className="dl-build-list">
                {(() => {
                  const build = desktopAppDownload.windows.x64
                  return (
                    <div className="dl-build-row">
                      <div className="dl-build-top">
                        <div>
                          <div className="dl-build-title">
                            <span>{build.name}</span>
                            {build.badge && <span className="dl-build-chip">{build.badge}</span>}
                          </div>
                          <p className="dl-build-meta">
                            {build.installerType} · {build.sizeLabel} · {build.requirements}
                          </p>
                        </div>
                      </div>
                      <div className="dl-build-actions">
                        <a
                          href={build.url}
                          download={build.fileName}
                          className="lp-btn lp-btn-gold"
                          aria-label={`Download UKATI Desktop v${build.version} for ${build.name}`}
                        >
                          <Download size={17} aria-hidden="true" />
                          Download Windows v{build.version}
                        </a>
                        {build.sha256 && (
                          <div className="dl-sha-row">
                            <span>SHA-256:</span>
                            <code title={build.sha256}>{build.sha256.slice(0, 14)}…</code>
                            <button
                              type="button"
                              className="dl-copy-btn"
                              onClick={() => handleCopySha(build)}
                              aria-label={`Copy SHA-256 checksum for ${build.fileName}`}
                            >
                              {copiedId === build.id ? (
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
                        )}
                      </div>
                    </div>
                  )
                })()}
              </div>

              <div className="dl-os-tip">
                <Info size={16} aria-hidden="true" />
                <span>
                  Includes native Windows Exam Lockdown (blocks Alt+Tab, Win shortcuts, PrintScreen, and hides the taskbar during exams) and WebView2 runtime support.
                </span>
              </div>
            </article>

            {/* Apple macOS Card */}
            <article className={`dl-os-card${detectedOs.startsWith('apple') ? ' is-highlighted' : ''}`}>
              <div className="dl-os-head">
                <div className="dl-os-identity">
                  <div className="dl-os-icon">
                    <AppleLogoIcon size={26} />
                  </div>
                  <div>
                    <h2>Apple macOS</h2>
                    <p className="dl-os-sub">Apple Silicon (M1–M4) &amp; Intel Macs</p>
                  </div>
                </div>
                <span className="dl-ver-badge">v{desktopAppDownload.apple.appleSilicon.version}</span>
              </div>

              <div className="dl-build-list">
                {[desktopAppDownload.apple.appleSilicon, desktopAppDownload.apple.intel].map((build) => (
                  <div className="dl-build-row" key={build.id}>
                    <div className="dl-build-top">
                      <div>
                        <div className="dl-build-title">
                          <span>{build.chipLabel}</span>
                          {build.badge && <span className="dl-build-chip">{build.badge}</span>}
                        </div>
                        <p className="dl-build-meta">
                          {build.installerType} · {build.sizeLabel} · {build.requirements}
                        </p>
                      </div>
                    </div>
                    <div className="dl-build-actions">
                      <a
                        href={build.url}
                        download={build.fileName}
                        className={build.id === 'macos-arm64' ? 'lp-btn lp-btn-gold' : 'lp-btn lp-btn-ghost'}
                        aria-label={`Download UKATI Desktop v${build.version} for ${build.name}`}
                      >
                        <Download size={17} aria-hidden="true" />
                        Download {build.id === 'macos-arm64' ? 'Apple Silicon' : 'Intel Mac'} v{build.version}
                      </a>
                      {build.sha256 && (
                        <div className="dl-sha-row">
                          <span>SHA-256:</span>
                          <code title={build.sha256}>{build.sha256.slice(0, 14)}…</code>
                          <button
                            type="button"
                            className="dl-copy-btn"
                            onClick={() => handleCopySha(build)}
                            aria-label={`Copy SHA-256 checksum for ${build.fileName}`}
                          >
                            {copiedId === build.id ? (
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
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="dl-os-tip">
                <Info size={16} aria-hidden="true" />
                <span>
                  Not sure which Mac you have? Click the Apple menu () → <strong>About This Mac</strong>. Macs showing <strong>Apple M1/M2/M3/M4</strong> use Apple Silicon; Macs showing <strong>Intel</strong> use the Intel build.
                </span>
              </div>
            </article>
          </section>

          {/* Features Included in Every Version */}
          <section id="included" className="dl-features-section" aria-labelledby="included-heading">
            <div className="dl-section-head">
              <span className="lp-eyebrow">Full feature parity</span>
              <h2 id="included-heading">Included in every Windows &amp; Apple v{desktopAppDownload.version} build</h2>
              <p>
                Whether you install on Windows 10/11, Apple Silicon, or Intel macOS, you get the complete UKATI learning platform and all latest updates.
              </p>
            </div>
            <div className="dl-feature-grid">
              {desktopAppDownload.includedFeatures.map((feat) => (
                <div className="dl-feature-card" key={feat.title}>
                  <h3>
                    <CheckCircle2 size={18} aria-hidden="true" />
                    <span>{feat.title}</span>
                  </h3>
                  <p>{feat.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Installation Guides & Version History (Native <details> Accordions) */}
          <section id="install-guides" className="dl-accordion-section" aria-labelledby="guides-heading">
            <div className="dl-section-head">
              <span className="lp-eyebrow">Setup &amp; release notes</span>
              <h2 id="guides-heading">Installation guide &amp; version history</h2>
            </div>

            <div className="dl-accordion-list">
              <details className="dl-details" open={detectedOs === 'windows'}>
                <summary>
                  <ChevronDown size={18} className="dl-chevron" aria-hidden="true" />
                  <span>How to install on Windows 10 / 11 (v{desktopAppDownload.version})</span>
                </summary>
                <div className="dl-details-body">
                  <ol className="dl-steps-ol">
                    {desktopAppDownload.windows.x64.installSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              </details>

              <details className="dl-details" open={detectedOs.startsWith('apple')}>
                <summary>
                  <ChevronDown size={18} className="dl-chevron" aria-hidden="true" />
                  <span>How to install on Apple macOS — Apple Silicon &amp; Intel (v{desktopAppDownload.version})</span>
                </summary>
                <div className="dl-details-body">
                  <ol className="dl-steps-ol">
                    {desktopAppDownload.apple.appleSilicon.installSteps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                </div>
              </details>

              <details className="dl-details" open>
                <summary>
                  <ChevronDown size={18} className="dl-chevron" aria-hidden="true" />
                  <span>Desktop version history &amp; release notes</span>
                </summary>
                <div className="dl-details-body">
                  <div className="dl-changelog-list">
                    {desktopAppDownload.versions.map((rel) => (
                      <div className="dl-changelog-entry" key={rel.version}>
                        <div className="dl-changelog-meta">
                          <span className="dl-changelog-ver">Version {rel.version}</span>
                          {rel.status === 'latest' && <span className="dl-ver-badge">Latest</span>}
                          <span className="dl-changelog-date">{rel.releaseDate}</span>
                        </div>
                        <p>{rel.summary}</p>
                        <ul className="dl-changelog-bullets">
                          {rel.highlights.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              </details>
            </div>
          </section>

          {/* Mobile Companion App Strip */}
          <section className="dl-mobile-strip" aria-labelledby="mobile-companion-heading">
            <div className="dl-mobile-copy">
              <span className="lp-eyebrow">Exam companion app</span>
              <h2 id="mobile-companion-heading">Need the UKATI Mobile Companion for proctored exams?</h2>
              <p>
                Pair your smartphone via QR code during assessments. Available for Android (v{mobileAppDownload.android.version}) and iOS (v{mobileAppDownload.ios.version}).
              </p>
            </div>
            <div className="dl-mobile-actions">
              <a
                href={mobileAppDownload.android.url}
                download={mobileAppDownload.android.fileName}
                className="lp-btn lp-btn-ghost"
              >
                <Smartphone size={16} aria-hidden="true" />
                Android APK (v{mobileAppDownload.android.version})
              </a>
              <a
                href={mobileAppDownload.ios.url}
                download={mobileAppDownload.ios.fileName}
                className="lp-btn lp-btn-ghost"
              >
                <Smartphone size={16} aria-hidden="true" />
                iOS IPA (v{mobileAppDownload.ios.version})
              </a>
            </div>
          </section>
        </div>
      </main>

      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-bottom" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
            <span>© {new Date().getFullYear()} Team Collaboro Pvt Ltd · UKATI Desktop v{desktopAppDownload.version}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 16 }}>
              <Link href="/">Back to UKATI</Link>
              <Link href="/login">Student sign in</Link>
              <Link href="/dashboard">Dashboard</Link>
            </span>
          </div>
        </div>
      </footer>
    </div>
  )
}
