'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight, Award, BadgeCheck, BookOpen, Briefcase, Building2, Check, CheckCircle2, Download,
  ExternalLink, Globe, GraduationCap, Info, Laptop, Lock, Menu, ShieldCheck, Smartphone, Sparkles,
  UserPlus, X, Pause, Play,
} from 'lucide-react'
import ThemeToggle from '@/components/ThemeToggle'
import { desktopAppDownload } from '@/lib/desktopAppDownload'
import { mobileAppDownload } from '@/lib/mobileAppDownload'
import './landing.css'

const NAV = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'About', href: '#about' },
  { label: 'Why UKATI', href: '#why-ukati' },
  { label: 'Credentials', href: '#credentials' },
  { label: 'Desktop App', href: '#desktop-app' },
  { label: 'Employers', href: '/employers' },
]

const HERO_SLIDES = [
  {
    lead: 'Your pathway to a career in ', highlight: 'UK accounting & tax',
    image: '/landing-students.webp', width: 1145, height: 1374,
    alt: 'Three smiling UKATI students ready to learn accounting and taxation',
  },
  {
    lead: 'Learn together. Build your future in ', highlight: 'UK accounting & tax',
    image: '/landing-students-laptop.png', width: 1024, height: 1536,
    alt: 'A seated student using a laptop with two classmates beside him, all studying the screen together',
  },
] as const

const STEP_DURATION_MS = 7000

/* ── Step visuals (pure CSS mock-ups of real platform screens) ── */

function EnrolVisual() {
  return (
    <div className="lp-mock">
      <div className="lp-mock-card">
        <div className="lp-mock-row">
          <div className="lp-hv-icon" style={{ background: 'rgba(79,179,196,0.14)', color: 'var(--lp-teal)' }}><UserPlus size={18} /></div>
          <div style={{ flex: 1 }}>
            <div className="lp-mock-value">Student account created</div>
            <div className="lp-mock-label">Email verified · Course access granted</div>
          </div>
          <span className="lp-mock-chip lp-chip-ok">Done</span>
        </div>
      </div>
      <div className="lp-mock-card">
        <div className="lp-mock-row">
          <div className="lp-hv-icon" style={{ background: 'var(--lp-gold-soft)', color: 'var(--lp-gold)' }}><BookOpen size={18} /></div>
          <div style={{ flex: 1 }}>
            <div className="lp-mock-value">Course orientation</div>
            <div className="lp-mock-label">How the 12 parts fit together</div>
          </div>
          <span className="lp-mock-chip lp-chip-gold">Start</span>
        </div>
      </div>
      <div className="lp-mock-card">
        <div className="lp-mock-row">
          <div className="lp-hv-icon" style={{ background: 'rgba(61,214,140,0.12)', color: 'var(--lp-success)' }}><Smartphone size={18} /></div>
          <div style={{ flex: 1 }}>
            <div className="lp-mock-value">Companion app installed</div>
            <div className="lp-mock-label">iOS &amp; Android v{mobileAppDownload.version} · needed for exams</div>
          </div>
          <span className="lp-mock-chip lp-chip-ok">Ready</span>
        </div>
      </div>
    </div>
  )
}

function TutorVisual() {
  return (
    <div className="lp-mock">
      <div className="lp-mock-card" style={{ display: 'grid', gap: 10 }}>
        <div className="lp-mock-row" style={{ justifyContent: 'space-between' }}>
          <span className="lp-hv-module">Part 3 · UK VAT</span>
          <span className="lp-mock-chip lp-chip-gold">Explain phase</span>
        </div>
        <div className="lp-bubble ai">Input VAT is what you pay on purchases. A VAT-registered business can usually reclaim it. Can you explain that back in your own words?</div>
        <div className="lp-bubble me">So VAT paid on business costs can be offset against VAT we charge?</div>
        <div className="lp-bubble ai">Exactly. Add that to your notes under “Input vs Output VAT”.</div>
      </div>
      <div className="lp-mock-card">
        <div className="lp-mock-row">
          <span className="lp-mock-label" style={{ minWidth: 96 }}>Module progress</span>
          <div className="lp-mock-bar"><i style={{ width: '64%' }} /></div>
          <span className="lp-mock-value">64%</span>
        </div>
        <div className="lp-mock-row">
          <span className="lp-mock-label" style={{ minWidth: 96 }}>Next module</span>
          <span className="lp-mock-chip lp-chip-lock" style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}><Lock size={11} /> Unlocks after knowledge check</span>
        </div>
      </div>
    </div>
  )
}

function ExamVisual() {
  return (
    <div className="lp-mock">
      <div className="lp-mock-card">
        <div className="lp-mock-pair">
          <div className="lp-device">
            <Laptop size={26} style={{ color: 'var(--lp-teal)' }} />
            <small>Exam on laptop</small>
          </div>
          <div className="lp-link-line" />
          <div className="lp-device phone">
            <Smartphone size={22} style={{ color: 'var(--lp-gold)' }} />
            <small>Phone camera</small>
          </div>
        </div>
      </div>
      <div className="lp-mock-card">
        {[
          ['Phone paired via QR', 'Paired'],
          ['Workspace check', 'Passed'],
          ['Monitoring', 'Live'],
        ].map(([label, chip]) => (
          <div className="lp-mock-row" key={label} style={{ justifyContent: 'space-between' }}>
            <span className="lp-mock-label">{label}</span>
            <span className="lp-mock-chip lp-chip-ok" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {chip === 'Live' && <span className="lp-live-dot" />}{chip}
            </span>
          </div>
        ))}
      </div>
      <div className="lp-mock-card">
        <div className="lp-mock-row">
          <ShieldCheck size={18} style={{ color: 'var(--lp-teal)', flexShrink: 0 }} />
          <span className="lp-mock-label">Answers are marked on the server. The answer key never reaches your browser.</span>
        </div>
      </div>
    </div>
  )
}

function CertificateVisual() {
  return (
    <div className="lp-mock">
      <div className="lp-cert">
        <div className="lp-seal"><Award size={24} /></div>
        <small>UKATI · Certificate of Completion</small>
        <h4>Associate UK Accounting Technician</h4>
        <p>Awarded after completing the syllabus and passing the proctored exam.</p>
        <code>UKAT-2026-XXXX</code>
      </div>
      <div className="lp-mock-card">
        <div className="lp-mock-row">
          <BadgeCheck size={20} style={{ color: 'var(--lp-success)', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div className="lp-mock-value">Publicly verifiable</div>
            <div className="lp-mock-label">Employers can check the code on the UKATI verification page</div>
          </div>
        </div>
      </div>
    </div>
  )
}

const STEPS = [
  {
    key: 'enrol',
    label: 'Enrol',
    sub: 'Create your account and get set up',
    kicker: 'Step 01 · Get started',
    title: 'Enrol and set up your study space',
    desc: 'Register in minutes and get immediate access to the course orientation and the full 87-module syllabus across 12 parts.',
    points: [
      'Create a student account and verify your email',
      'Read the course orientation to see how the 12 parts connect',
      'Install the Android companion app now, as your exams will need it',
    ],
    cta: { label: 'Create your account', href: '/register' },
    Visual: EnrolVisual,
  },
  {
    key: 'learn',
    label: 'Learn with AI tutor',
    sub: 'Guided, module-by-module teaching',
    kicker: 'Step 02 · Learn',
    title: 'Learn with a personal AI tutor',
    desc: 'Each module is taught in short, focused steps. Your tutor explains a concept, asks you to explain it back, prompts you to take notes, then checks your understanding before moving on.',
    points: [
      'Answers are grounded in the UKATI course material, not the open web',
      'Interactive checks, key terms and step-by-step visuals inside every lesson',
      'Modules unlock in order once you pass each knowledge check',
    ],
    cta: { label: 'Browse the courses', href: '/courses' },
    Visual: TutorVisual,
  },
  {
    key: 'exam',
    label: 'Proctored exam',
    sub: 'Laptop + phone, secured end to end',
    kicker: 'Step 03 · Assess',
    title: 'Sit a fair, proctored exam from home',
    desc: 'Take your assessment on your laptop while your phone, paired by QR code, watches your workspace. Most of the checks run on your phone itself, so no human invigilator is needed.',
    points: [
      'Scan a QR code to pair your phone, then complete a guided desk check',
      'Leaving full-screen or switching tabs pauses the exam',
      'Answers are scored on the server, so results can’t be tampered with',
    ],
    cta: {
      downloads: [
        { label: `Android APK (${mobileAppDownload.android.version})`, href: mobileAppDownload.android.url, fileName: mobileAppDownload.android.fileName },
        { label: `iOS IPA (${mobileAppDownload.ios.version})`, href: mobileAppDownload.ios.url, fileName: mobileAppDownload.ios.fileName },
      ],
    },
    Visual: ExamVisual,
  },
  {
    key: 'certify',
    label: 'Certificate',
    sub: 'Verifiable credential employers trust',
    kicker: 'Step 04 · Certify',
    title: 'Earn a certificate employers can verify',
    desc: 'Pass your proctored exam and receive a certificate with a unique code. Anyone can confirm it on the UKATI verification page, and revoked certificates are clearly flagged.',
    points: [
      'Unique certificate code for every award',
      'Public verification for employers and recruiters',
      'Your first step on the UKATI credential ladder',
    ],
    cta: { label: 'See the credential ladder', href: '#credentials' },
    Visual: CertificateVisual,
  },
] as const

/* ── Small hook: reveal on scroll ── */
function useReveal(deps: unknown[] = []) {
  useEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('.lp-reveal:not(.in)')
    if (!('IntersectionObserver' in window)) {
      els.forEach(el => el.classList.add('in'))
      return
    }
    const io = new IntersectionObserver(
      entries => entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
      }),
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' },
    )
    els.forEach(el => io.observe(el))
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

function HowItWorks() {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [inView, setInView] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const el = sectionRef.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const reduceMotion =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const autoplay = inView && !paused && !reduceMotion

  useEffect(() => {
    if (!autoplay) return
    const t = setTimeout(() => setActive(a => (a + 1) % STEPS.length), STEP_DURATION_MS)
    return () => clearTimeout(t)
  }, [active, autoplay])

  const step = STEPS[active]
  const Visual = step.Visual

  return (
    <section id="how-it-works" ref={sectionRef} className="lp-section lp-section-alt" aria-labelledby="how-title">
      <div className="lp-container">
        <div className="lp-section-head center lp-reveal">
          <span className="lp-eyebrow">How it works</span>
          <h2 id="how-title" className="lp-h2">From enrolment to a certificate <span className="lp-gold-text">in four steps</span></h2>
          <p className="lp-lead">Every UKATI student follows the same path: guided learning, a fair proctored assessment, and a credential employers can verify.</p>
        </div>

        <div
          className="lp-reveal"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div className="lp-steps-rail" role="tablist" aria-label="How UKATI works">
            {STEPS.map((s, i) => (
              <button
                key={s.key}
                id={`step-tab-${s.key}`}
                role="tab"
                aria-selected={i === active}
                aria-controls="step-panel"
                className={`lp-step-tab${i < active ? ' done' : ''}`}
                onClick={() => setActive(i)}
              >
                <span className="lp-step-num">{i < active ? <Check size={15} /> : `0${i + 1}`}</span>
                <span className="lp-step-label">{s.label}</span>
                <span className="lp-step-sub">{s.sub}</span>
                {i === active && (
                  <motion.span
                    key={`${s.key}-${autoplay}`}
                    className="lp-step-progress"
                    initial={{ width: autoplay ? '0%' : '100%' }}
                    animate={{ width: '100%' }}
                    transition={{ duration: autoplay ? STEP_DURATION_MS / 1000 : 0, ease: 'linear' }}
                  />
                )}
              </button>
            ))}
          </div>

          <div id="step-panel" role="tabpanel" aria-labelledby={`step-tab-${step.key}`} className="lp-step-panel">
            <AnimatePresence mode="wait">
              <motion.div
                key={step.key}
                className="lp-step-copy"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
              >
                <span className="lp-step-kicker">{step.kicker}</span>
                <h3 className="lp-step-title">{step.title}</h3>
                <p className="lp-step-desc">{step.desc}</p>
                <ul className="lp-step-points">
                  {step.points.map(p => (
                    <li key={p}><Check size={18} />{p}</li>
                  ))}
                </ul>
                <div className="lp-step-cta" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {'downloads' in step.cta ? (
                    step.cta.downloads.map(dl => (
                      <a key={dl.label} className="lp-btn lp-btn-ghost" href={dl.href} download={dl.fileName}>
                        <Download size={17} /> {dl.label}
                      </a>
                    ))
                  ) : 'download' in step.cta ? (
                    <a className="lp-btn lp-btn-ghost" href={step.cta.href} download={mobileAppDownload.fileName}>
                      <Download size={17} /> {step.cta.label}
                    </a>
                  ) : (
                    <Link className="lp-btn lp-btn-ghost" href={step.cta.href}>
                      {step.cta.label} <ArrowRight size={17} />
                    </Link>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
            <div className="lp-step-visual">
              <AnimatePresence mode="wait">
                <motion.div
                  key={step.key}
                  style={{ width: '100%', display: 'grid', placeItems: 'center' }}
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.4 }}
                >
                  <Visual />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [heroSlide, setHeroSlide] = useState(0)
  const [heroPaused, setHeroPaused] = useState(false)
  const [heroHovered, setHeroHovered] = useState(false)
  const [heroFocused, setHeroFocused] = useState(false)

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer: ReturnType<typeof setInterval> | undefined
    const syncTimer = () => {
      if (timer) clearInterval(timer)
      if (!reducedMotion.matches && !document.hidden && !heroPaused && !heroHovered && !heroFocused) {
        timer = setInterval(() => setHeroSlide(slide => (slide + 1) % HERO_SLIDES.length), 3000)
      }
    }
    syncTimer()
    reducedMotion.addEventListener('change', syncTimer)
    document.addEventListener('visibilitychange', syncTimer)
    return () => {
      if (timer) clearInterval(timer)
      reducedMotion.removeEventListener('change', syncTimer)
      document.removeEventListener('visibilitychange', syncTimer)
    }
  }, [heroPaused, heroHovered, heroFocused])
  useReveal()

  return (
    <div className="lp">
      {/* ── Header ── */}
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
            {NAV.map(l => <Link key={l.label} href={l.href}>{l.label}</Link>)}
          </nav>

          <div className="lp-header-actions">
            <ThemeToggle collapsed />
            <Link href="/login" className="lp-btn lp-btn-text lp-hide-sm" id="header-sign-in">Sign in</Link>
            <Link href="/register" className="lp-btn lp-btn-gold lp-hide-sm" id="header-enrol">Enrol now</Link>
            <button
              className="lp-menu-btn"
              onClick={() => setMenuOpen(o => !o)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
              id="mobile-menu-toggle"
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              className="lp-mobile-menu"
              aria-label="Mobile"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              style={{ overflow: 'hidden' }}
            >
              {NAV.map(l => (
                <Link key={l.label} href={l.href} className="lp-mm-link" onClick={() => setMenuOpen(false)}>{l.label}</Link>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                <Link href="/login" className="lp-btn lp-btn-ghost" onClick={() => setMenuOpen(false)}>Sign in</Link>
                <Link href="/register" className="lp-btn lp-btn-gold" onClick={() => setMenuOpen(false)}>Enrol now</Link>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main>
        {/* ── Hero ── */}
        <section className="lp-hero" aria-labelledby="hero-title" aria-roledescription="carousel"
          onMouseEnter={() => setHeroHovered(true)} onMouseLeave={() => setHeroHovered(false)}
          onFocusCapture={() => setHeroFocused(true)}
          onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setHeroFocused(false) }}
        >
          <div className="lp-hero-bg">
            <div className="lp-orb lp-orb-a" />
            <div className="lp-orb lp-orb-b" />
          </div>

          <div className="lp-container lp-hero-grid">
            <motion.div className="lp-hero-content" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
              <h1 id="hero-title" className="lp-h1">
                {HERO_SLIDES.map((slide, index) => (
                  <span key={slide.image} className={`lp-hero-heading-slide${heroSlide === index ? ' is-active' : ''}`} aria-hidden={heroSlide !== index}>
                    {slide.lead}<span className="lp-gold-text">{slide.highlight}</span>
                  </span>
                ))}
              </h1>
              <div className="lp-hero-ctas">
                <Link href="/register" className="lp-btn lp-btn-gold lp-btn-lg" id="hero-enrol">
                  Enrol today <ArrowRight size={18} />
                </Link>
                <Link href="#how-it-works" className="lp-btn lp-btn-ghost lp-btn-lg" id="hero-how">
                  See how it works
                </Link>
              </div>
              <div className="lp-hero-controls" aria-label="Hero slideshow controls">
                {HERO_SLIDES.map((slide, index) => (
                  <button key={slide.image} type="button" className={`lp-hero-dot${heroSlide === index ? ' is-active' : ''}`}
                    aria-label={`Show slide ${index + 1}`} aria-pressed={heroSlide === index} onClick={() => setHeroSlide(index)} />
                ))}
                <button type="button" className="lp-hero-pause" onClick={() => setHeroPaused(paused => !paused)}
                  aria-label={heroPaused ? 'Play slideshow' : 'Pause slideshow'}>
                  {heroPaused ? <Play size={14} /> : <Pause size={14} />}
                </button>
              </div>
            </motion.div>

            <motion.div
              className="lp-hero-visual lp-students-visual"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.15 }}
            >
              <div className="lp-students-halo" aria-hidden="true" />
              {HERO_SLIDES.map((slide, index) => (
                <Image key={slide.image} src={slide.image} alt={slide.alt}
                  width={slide.width} height={slide.height}
                  className={`lp-students-image lp-hero-image-slide${heroSlide === index ? ' is-active' : ''}${index === 1 ? ' lp-laptop-students-image' : ''}`}
                  aria-hidden={heroSlide !== index}
                  sizes="(max-width: 960px) 90vw, 46vw" priority
                />
              ))}

            </motion.div>
          </div>
        </section>

        {/* ── How it works ── */}
        <HowItWorks />

        {/* ── About ── */}
        <section id="about" className="lp-section" aria-labelledby="about-title">
          <div className="lp-container lp-about">
            <div className="lp-about-text lp-reveal">
              <span className="lp-eyebrow">About us</span>
              <h2 id="about-title" className="lp-h2" style={{ marginBottom: 22 }}>
                <a
                  href="https://www.teamcollaboro.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'inherit', textDecoration: 'none' }}
                >
                  Team Collaboro
                </a>{' '}
                &amp; UKATI
              </h2>
              <p>
                <a
                  href="https://www.teamcollaboro.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'inherit', textDecoration: 'underline' }}
                >
                  <strong>Team Collaboro Pvt Ltd</strong>
                </a>{' '}
                is a strategic delegation partner for UK-based accountancy and tax firms,
                providing compliance, advisory, and HMRC tax investigation assistance through our professional team in Sri Lanka.
              </p>
              <p>
                Drawing on this real-world expertise and months of dedicated research, we have developed an industry-focused UK
                accounting and taxation curriculum, delivered through <strong>UKATI</strong>, our wholly owned training institute.
              </p>
            </div>
            <div className="lp-card lp-about-card lp-reveal">
              <Image src="/logo-no-background.png" alt="UKATI logo" width={300} height={170} className="lp-about-logo" />
              <h3>UK Accounting &amp; Taxation Institute</h3>
              <p>
                A{' '}
                <a
                  href="https://www.teamcollaboro.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'inherit', textDecoration: 'underline' }}
                >
                  Team Collaboro
                </a>{' '}
                initiative
              </p>
              <div className="lp-about-tags">
                <span>Compliance</span><span>Advisory</span><span>HMRC investigations</span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Why UKATI ── */}
        <section id="why-ukati" className="lp-section lp-section-alt" aria-labelledby="why-title">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <span className="lp-eyebrow">Why UKATI</span>
              <h2 id="why-title" className="lp-h2">Built by practitioners, for future practitioners</h2>
            </div>
            <div className="lp-features">
              {[
                { Icon: Briefcase, title: 'Real-world expertise', desc: 'Learn compliance, advisory and HMRC tax investigation work from practising professionals.' },
                { Icon: BookOpen, title: 'Industry-focused curriculum', desc: 'A specialised curriculum developed through months of research to meet UK market demands.' },
                { Icon: Globe, title: 'Global career opportunities', desc: 'Take your first step towards a rewarding career in the global accounting sector from Sri Lanka.' },
                { Icon: GraduationCap, title: 'Professional standards', desc: 'Develop the skills and rigorous professional standards expected by UK-based accountancy firms.' },
              ].map(({ Icon, title, desc }, i) => (
                <div key={title} className="lp-feature lp-reveal" style={{ transitionDelay: `${i * 80}ms` }}>
                  <div className="lp-feature-icon"><Icon size={24} /></div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Credential ladder ── */}
        <section id="credentials" className="lp-section" aria-labelledby="cred-title">
          <div className="lp-container lp-cred-grid">
            <div className="lp-cred-intro lp-reveal">
              <span className="lp-eyebrow">Credential pathway</span>
              <h2 id="cred-title">The Credential Ladder</h2>
              <p>Progress from foundation accounting skills to supervised practice, then on to advanced advisory specialisation.</p>
              <div className="lp-cred-checks">
                {['Tracked in the platform', 'Proctored assessment', 'One-time awards'].map(t => (
                  <div key={t}><Check size={18} />{t}</div>
                ))}
              </div>
            </div>

            <div className="lp-cred-list">
              {[
                { cls: '', stage: 'Stage 01', initials: 'AUKAT', title: 'Associate UK Accounting Technician', awarded: 'Complete the syllabus and pass the proctored exam.', detail: 'Recommended pass mark: 70%+' },
                { cls: 'gold', stage: 'Stage 02', initials: 'CUKAP', title: 'Certified UK Accounting Practitioner', awarded: 'Complete supervised work at an Approved Training Practice.', detail: 'Evidence: employer service letter plus closing knowledge interview.' },
                { cls: 'deep', stage: 'Advanced', initials: 'SUKTAP', title: 'Senior UK Tax & Advisory Practitioner', awarded: 'Complete the advanced Virtual CFO / Tax Investigations tier.', detail: 'Designed for students moving into advisory-facing work.' },
              ].map((c, i) => (
                <div key={c.initials} className={`lp-cred-row ${c.cls} lp-reveal`} style={{ transitionDelay: `${i * 90}ms` }}>
                  <div className="lp-cred-badge">
                    <span style={{ color: c.cls === 'gold' ? 'rgba(26, 18, 4, 0.75)' : 'rgba(255, 255, 255, 0.85)' }}>{c.stage}</span>
                    <strong style={{ color: c.cls === 'gold' ? '#1A1204' : '#ffffff', letterSpacing: '0.04em' }}>{c.initials}</strong>
                  </div>
                  <div className="lp-cred-body">
                    <h3>{c.title}</h3>
                    <p>{c.awarded}</p>
                    <p className="muted">{c.detail}</p>
                  </div>
                </div>
              ))}
              <div className="lp-cred-note lp-reveal">
                <Info size={20} />
                <p>There is no ongoing membership or renewal. Each stage is a one-time award, so you can stop at Stage 1 or continue through all three.</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── UKATI Desktop App (Windows & Apple macOS) ── */}
        <section id="desktop-app" className="lp-section lp-section-alt" aria-labelledby="desktop-app-title">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <span className="lp-eyebrow">UKATI Desktop · v{desktopAppDownload.version}</span>
              <h2 id="desktop-app-title" className="lp-h2">
                Download the <span className="lp-gold-text">UKATI Desktop App</span>
              </h2>
              <p className="lp-lead">
                Choose your operating system below. Every Windows and Apple macOS version includes all 3 UKATI courses,
                the Real-Classroom AI Tutor, Welcome Back / Learn Again resume, and native Exam Lockdown Mode.
              </p>
            </div>

            <div className="lp-desktop-grid lp-reveal">
              {/* Windows Card */}
              <article className="lp-desktop-card">
                <div className="lp-desktop-card-head">
                  <div className="lp-desktop-os-badge win" aria-hidden="true">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M3 5.55 10.94 4.4v7.15H3V5.55Zm8.94-1.29L21 3v8.55h-9.06V4.26ZM3 12.45h7.94v7.15L3 18.45v-6Zm8.94 0H21V21l-9.06-1.26v-7.29Z" />
                    </svg>
                  </div>
                  <div>
                    <h3>Windows</h3>
                    <p>Windows 10 &amp; Windows 11 (64-bit)</p>
                  </div>
                  <span className="lp-mock-chip lp-chip-ok">v{desktopAppDownload.windows.x64.version}</span>
                </div>

                <ul className="lp-desktop-points">
                  <li><Check size={16} aria-hidden="true" /> Native Windows Exam Lockdown &amp; capture protection</li>
                  <li><Check size={16} aria-hidden="true" /> All 3 courses, Real-Classroom AI Tutor &amp; fast voice</li>
                  <li><Check size={16} aria-hidden="true" /> Lightweight NSIS installer ({desktopAppDownload.windows.x64.sizeLabel})</li>
                </ul>

                <div className="lp-desktop-actions">
                  <a
                    href={desktopAppDownload.windows.x64.url}
                    download={desktopAppDownload.windows.x64.fileName}
                    className="lp-btn lp-btn-gold"
                    id="landing-download-windows"
                    aria-label={`Download UKATI Desktop v${desktopAppDownload.windows.x64.version} for Windows 64-bit`}
                  >
                    <Download size={17} aria-hidden="true" />
                    Windows 64-bit (v{desktopAppDownload.windows.x64.version})
                  </a>
                </div>
              </article>

              {/* Apple macOS Card */}
              <article className="lp-desktop-card">
                <div className="lp-desktop-card-head">
                  <div className="lp-desktop-os-badge mac" aria-hidden="true">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.7-.14 1.85-1.01 2.97 1.07.08 2.16-.54 2.83-1.34" />
                    </svg>
                  </div>
                  <div>
                    <h3>Apple macOS</h3>
                    <p>Apple Silicon (M1–M4) &amp; Intel Macs</p>
                  </div>
                  <span className="lp-mock-chip lp-chip-ok">v{desktopAppDownload.apple.appleSilicon.version}</span>
                </div>

                <ul className="lp-desktop-points">
                  <li><Check size={16} aria-hidden="true" /> Native macOS Speech Recognition &amp; Kiosk Lockdown</li>
                  <li><Check size={16} aria-hidden="true" /> Separate optimised builds for Apple Silicon &amp; Intel</li>
                  <li><Check size={16} aria-hidden="true" /> Requires macOS 11 Big Sur or later</li>
                </ul>

                <div className="lp-desktop-actions two-col">
                  <a
                    href={desktopAppDownload.apple.appleSilicon.url}
                    download={desktopAppDownload.apple.appleSilicon.fileName}
                    className="lp-btn lp-btn-gold"
                    id="landing-download-macos-arm"
                    aria-label={`Download UKATI Desktop v${desktopAppDownload.apple.appleSilicon.version} for Apple Silicon Mac`}
                  >
                    <Download size={16} aria-hidden="true" />
                    Apple Silicon ({desktopAppDownload.apple.appleSilicon.sizeLabel})
                  </a>
                  <a
                    href={desktopAppDownload.apple.intel.url}
                    download={desktopAppDownload.apple.intel.fileName}
                    className="lp-btn lp-btn-ghost"
                    id="landing-download-macos-intel"
                    aria-label={`Download UKATI Desktop v${desktopAppDownload.apple.intel.version} for Intel Mac`}
                  >
                    <Download size={16} aria-hidden="true" />
                    Intel Mac ({desktopAppDownload.apple.intel.sizeLabel})
                  </a>
                </div>
              </article>
            </div>

            <div className="lp-desktop-footer lp-reveal">
              <Link href="/download" className="lp-btn lp-btn-ghost" id="landing-all-downloads">
                <Laptop size={17} aria-hidden="true" />
                Install guide, SHA-256 verification &amp; version history <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {/* ── Final CTA ── */}
        <section className="lp-section" style={{ paddingTop: 0 }} aria-labelledby="cta-title">
          <div className="lp-container">
            <div className="lp-cta lp-reveal">
              <div>
                <h2 id="cta-title">Start your UK accounting career today</h2>
                <p>Create your account, meet your AI tutor, and work towards your first UKATI credential at your own pace.</p>
              </div>
              <div className="lp-cta-actions">
                <Link href="/register" className="lp-btn lp-btn-gold lp-btn-lg" id="cta-enrol">Enrol now <ArrowRight size={18} /></Link>
                <Link
                  href="/download"
                  className="lp-btn lp-btn-ghost"
                  id="cta-download-desktop"
                  style={{ fontSize: 13.5, padding: '12px 16px', justifyContent: 'center' }}
                >
                  <Laptop size={16} aria-hidden="true" /> Desktop App v{desktopAppDownload.version} (Windows &amp; Mac)
                </Link>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <a
                    href={mobileAppDownload.android.url}
                    download={mobileAppDownload.android.fileName}
                    className="lp-btn lp-btn-ghost"
                    id="cta-download-android"
                    style={{ fontSize: 13, padding: '12px 14px', justifyContent: 'center' }}
                    aria-label={`Download LMS Mobile for Android`}
                  >
                    <Download size={16} /> Android APK
                  </a>
                  <a
                    href={mobileAppDownload.ios.url}
                    download={mobileAppDownload.ios.fileName}
                    className="lp-btn lp-btn-ghost"
                    id="cta-download-ios"
                    style={{ fontSize: 13, padding: '12px 14px', justifyContent: 'center' }}
                    aria-label={`Download LMS Mobile for iOS`}
                  >
                    <Download size={16} /> iOS IPA
                  </a>
                </div>
                <small>v{mobileAppDownload.version} · Android &amp; iOS</small>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div>
              <div className="lp-footer-brand">
                <Image src="/logo-no-background.png" alt="UKATI logo" width={96} height={54} />
                <strong>UKATI</strong>
              </div>
              <p>
                UK Accounting &amp; Taxation Institute, a wholly owned training institute of{' '}
                <a
                  href="https://www.teamcollaboro.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline', color: 'inherit', textDecoration: 'underline' }}
                >
                  Team Collaboro Pvt Ltd
                </a>
                , Sri Lanka.
              </p>
            </div>
            <div>
              <h4>Programme</h4>
              <Link href="#how-it-works">How it works</Link>
              <Link href="/courses">Courses</Link>
              <Link href="#credentials">Credentials</Link>
              <Link href="/download">Desktop App (v{desktopAppDownload.version})</Link>
              <Link href="/employers">Hiring Employers</Link>
            </div>
            <div>
              <h4>Account</h4>
              <Link href="/login">Sign in</Link>
              <Link href="/register">Register</Link>
              <Link href="/employer">Employer portal</Link>
            </div>
            <div>
              <h4>Contact</h4>
              <a href="mailto:info@ukati.lk">info@ukati.lk</a>
              <p style={{ fontSize: 14.5, padding: '5px 0' }}>Sri Lanka</p>
            </div>
          </div>
          <div className="lp-footer-bottom">
            <span>
              © {new Date().getFullYear()}{' '}
              <a
                href="https://www.teamcollaboro.com/"
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: 'inline', color: 'inherit', textDecoration: 'underline' }}
              >
                Team Collaboro Pvt Ltd
              </a>
              . All rights reserved.
            </span>
            <span>Built for UK accounting &amp; tax professionals</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
