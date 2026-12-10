'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createClientComponentClient } from '@/lib/supabase'
import { apiFetch } from '@/lib/apiClient'
import { SelectedCourseProvider } from '@/components/SelectedCourseContext'
import {
  COURSES,
  COURSE_BY_ID,
  ALL_MODULE_TITLES,
  getCourseForModule,
  getCourseProgress,
  getModuleCode,
  canOpenModuleFromCompletedSet,
  type CourseId,
} from '@/lib/courses'
import ThemeToggle from '@/components/ThemeToggle'
import DesktopTopBar from '@/components/desktop/DesktopTopBar'
import { routeTitle } from '@/components/desktop/routeTitle'
import { useClientKind } from '@/lib/useClientKind'
import {
  Award, BookOpen, Check, ChevronDown, LayoutDashboard, Lock, LogOut, Menu, TrendingUp, X,
} from 'lucide-react'
import './dashboard-shell.css'
import '@/components/desktop/desktop-shell.css'
import '@/components/desktop/desktop-lesson.css'

// Marks <html> before first paint on any shell route, so the desktop client never flashes the
// browser chrome on a direct or reloaded route. Mirrors isTauri() in lib/platform.ts.
const clientKindScript = `
(function() {
  try {
    if ('__TAURI_INTERNALS__' in window || '__TAURI__' in window) {
      document.documentElement.setAttribute('data-client', 'desktop');
    }
  } catch (_) {}
})();
`

const PRIMARY_NAV = [
  { href: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/courses', label: 'Courses', Icon: BookOpen },
  { href: '/progress', label: 'My progress', Icon: TrendingUp },
  { href: '/certificate', label: 'Certificates', Icon: Award },
] as const

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const supabase = createClientComponentClient()
  const [completedModules, setCompletedModules] = useState<string[]>([])
  const [selectedCourseId, setSelectedCourseIdState] = useState<CourseId>('uk-accounting')
  const [expandedParts, setExpandedParts] = useState<Set<string>>(new Set(['uk-accounting:1']))
  const [readingPct, setReadingPct] = useState(0)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const hasUserPickedCourseRef = useRef(false)
  const desktop = useClientKind() === 'desktop'

  const activeModule = pathname.match(/\/course\/((?:m\d+|f\d+|a(?:3a|\d+)|b\d+))/)?.[1] ?? null

  const selectCourse = useCallback((courseId: CourseId) => {
    hasUserPickedCourseRef.current = true
    setSelectedCourseIdState(courseId)
    const target = COURSE_BY_ID[courseId]
    if (target.parts[0]) {
      setExpandedParts(prev => new Set(prev).add(target.parts[0].key))
    }
  }, [])

  useEffect(() => {
    const fetchProgress = () => {
      apiFetch('/api/progress')
        .then(r => r.json() as Promise<{ nextRecommendedModule: string; completedModules: string[] }>)
        .then(d => {
          const done = d.completedModules || []
          setCompletedModules(done)
          if (!activeModule && !hasUserPickedCourseRef.current && d.nextRecommendedModule) {
            const nextCourse = getCourseForModule(d.nextRecommendedModule)
            if (nextCourse) {
              setSelectedCourseIdState(nextCourse.id)
              const part = nextCourse.parts.find(p => p.modules.includes(d.nextRecommendedModule))
              if (part) setExpandedParts(prev => new Set(prev).add(part.key))
            }
          }
        })
        .catch(() => {})
    }

    fetchProgress()
    window.addEventListener('progress-updated', fetchProgress)
    const handleReadingProgress = (event: Event) => setReadingPct((event as CustomEvent).detail)
    window.addEventListener('reading-progress', handleReadingProgress)
    return () => {
      window.removeEventListener('progress-updated', fetchProgress)
      window.removeEventListener('reading-progress', handleReadingProgress)
    }
  }, [activeModule])

  useEffect(() => {
    setIsSidebarOpen(false)
    if (!activeModule) return
    const course = getCourseForModule(activeModule)
    if (course) {
      setSelectedCourseIdState(course.id)
      const part = course.parts.find(p => p.modules.includes(activeModule))
      if (part) setExpandedParts(prev => new Set(prev).add(part.key))
    }
    const timer = window.setTimeout(() => {
      document.getElementById(`sidebar-mod-${activeModule}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }, 100)
    return () => window.clearTimeout(timer)
  }, [activeModule, pathname])

  const togglePart = (partKey: string) => {
    setExpandedParts(prev => {
      const next = new Set(prev)
      next.has(partKey) ? next.delete(partKey) : next.add(partKey)
      return next
    })
  }

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const completedSet = new Set(completedModules)
  const activeCourse = COURSE_BY_ID[selectedCourseId]
  const activeCourseProgress = getCourseProgress(selectedCourseId, completedSet)
  const progressByCourse: Record<CourseId, ReturnType<typeof getCourseProgress>> = {
    'uk-accounting': getCourseProgress('uk-accounting', completedSet),
    'uk-virtual-cfo': getCourseProgress('uk-virtual-cfo', completedSet),
    'uk-tax-investigations': getCourseProgress('uk-tax-investigations', completedSet),
  }
  const activePrereqLabel =
    activeCourse.prerequisiteCourseId
      ? `Course ${COURSE_BY_ID[activeCourse.prerequisiteCourseId].order}`
      : null
  const activeAccentVar =
    selectedCourseId === 'uk-tax-investigations'
      ? 'var(--accent-tax)'
      : selectedCourseId === 'uk-virtual-cfo'
      ? 'var(--accent-cfo)'
      : 'var(--accent)'

  const handleSelectCourse = (courseId: CourseId) => {
    selectCourse(courseId)
  }

  return (
    <SelectedCourseProvider selectedCourseId={selectedCourseId} setSelectedCourseId={selectCourse}>
      <div className={`student-shell${desktop ? ' student-shell--desktop' : ''}`}>
        <script dangerouslySetInnerHTML={{ __html: clientKindScript }} />
        {desktop ? <DesktopTopBar title={routeTitle(pathname, PRIMARY_NAV)} /> : (
          <header className="student-topbar">
            <Link href="/dashboard" className="student-brand" aria-label="UKATI student dashboard">
              <Image src="/logo-no-background.png" width={56} height={56} alt="UKATI" priority />
              <span className="student-brand-copy"><strong>UKATI</strong><small>Student learning portal</small></span>
            </Link>

            <nav className="student-topnav" aria-label="Student navigation">
              {PRIMARY_NAV.map(({ href, label }) => (
                <Link key={href} href={href} className={pathname === href ? 'active' : ''}>{label}</Link>
              ))}
            </nav>

            <div className="student-topbar-actions">
              <ThemeToggle collapsed />
              <button className="student-signout-compact" onClick={handleSignOut} type="button"><LogOut size={16} /><span>Sign out</span></button>
              <button
                className="student-menu-button"
                onClick={() => setIsSidebarOpen(open => !open)}
                type="button"
                aria-label={isSidebarOpen ? 'Close course navigation' : 'Open course navigation'}
                aria-expanded={isSidebarOpen}
              >
                {isSidebarOpen ? <X size={21} /> : <Menu size={21} />}
              </button>
            </div>
          </header>
        )}

        <div className="student-workspace">
          {isSidebarOpen && <button className="student-sidebar-scrim" aria-label="Close course navigation" onClick={() => setIsSidebarOpen(false)} type="button" />}

          <aside className={`student-sidebar ${isSidebarOpen ? 'open' : ''}`}>
            {desktop && (
              <Link href="/dashboard" className="dws-brand" aria-label="UKATI student dashboard">
                <Image src="/logo-no-background.png" width={40} height={40} alt="UKATI" priority />
                <span><strong>UKATI</strong><small>Student learning portal</small></span>
              </Link>
            )}

            {/* Course switcher */}
            <div className="student-course-switcher" role="tablist" aria-label="Select qualification course">
              {COURSES.map((c) => {
                const isSelected = c.id === selectedCourseId
                const isCfo = c.id === 'uk-virtual-cfo'
                const isTax = c.id === 'uk-tax-investigations'
                const locked = !progressByCourse[c.id].isUnlocked
                const tabLabel = isTax ? 'Tax Inv.' : isCfo ? 'VCFO' : 'Core'
                const prereqOrder = c.prerequisiteCourseId ? COURSE_BY_ID[c.prerequisiteCourseId].order : null
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    title={c.title}
                    className={`student-course-tab ${isSelected ? 'active' : ''} ${isCfo ? 'cfo' : ''} ${isTax ? 'tax' : ''}`}
                    onClick={() => handleSelectCourse(c.id)}
                  >
                    <small>
                      C{c.order}
                      {locked && <Lock size={9} aria-label={prereqOrder ? `Locked until Course ${prereqOrder} complete` : 'Locked'} />}
                    </small>
                    <strong>{tabLabel}</strong>
                  </button>
                )
              })}
            </div>

            {!desktop && (
              <div className="student-course-summary">
                <span className="student-eyebrow" style={{ color: activeAccentVar }}>
                  {selectedCourseId === 'uk-accounting'
                    ? 'Course 1 · Core Qualification'
                    : activeCourseProgress.isUnlocked
                    ? `Course ${activeCourse.order} · Unlocked`
                    : `Course ${activeCourse.order} · Unlocks after ${activePrereqLabel}`}
                </span>
                <h2>{activeCourse.shortTitle}</h2>
                <p>{activeCourse.parts.length} {activeCourse.parts.length === 1 ? 'track' : 'parts'} · {activeCourse.moduleIds.length} guided modules</p>
              </div>
            )}

            <div className="student-progress-panel">
              <div className="student-progress-heading">
                <span>{activeCourseProgress.isUnlocked ? 'Course progress' : `Locked until ${activePrereqLabel} complete`}</span>
                <strong style={{ color: activeAccentVar }}>{activeCourseProgress.percentage}%</strong>
              </div>
              <div className="student-progress-track" aria-label={`${activeCourseProgress.percentage}% course progress`}>
                <i
                  style={{
                    width: `${activeCourseProgress.percentage}%`,
                    ...(selectedCourseId === 'uk-tax-investigations'
                      ? { background: 'linear-gradient(90deg, var(--accent-tax), #0f766e)' }
                      : selectedCourseId === 'uk-virtual-cfo'
                      ? { background: 'linear-gradient(90deg, var(--accent-cfo), var(--gold))' }
                      : {}),
                  }}
                />
              </div>
              <p>{activeCourseProgress.completedCount} of {activeCourseProgress.totalCount} modules complete</p>
              {activeModule && getCourseForModule(activeModule)?.id === selectedCourseId && (
                <>
                  <div className="student-progress-heading reading"><span>Current lesson</span><strong>{readingPct}%</strong></div>
                  <div className="student-progress-track reading" aria-label={`${readingPct}% lesson progress`}><i style={{ width: `${readingPct}%` }} /></div>
                </>
              )}
            </div>

            <nav className="student-sidebar-scroll" aria-label={desktop ? 'Student navigation and curriculum' : 'Course curriculum'}>
              <div className="student-sidebar-primary">
                {PRIMARY_NAV.map(({ href, label, Icon }) => {
                  const active = pathname === href
                  return (
                    <Link key={href} href={href} className={active ? 'active' : ''} aria-current={desktop && active ? 'page' : undefined}>
                      <Icon size={16} /><span>{label}</span>
                    </Link>
                  )
                })}
              </div>

              <div className="student-sidebar-label">
                {selectedCourseId === 'uk-tax-investigations'
                  ? 'Tax Investigations Syllabus'
                  : selectedCourseId === 'uk-virtual-cfo'
                  ? 'Virtual CFO Syllabus'
                  : 'Curriculum'}
              </div>

              {activeCourseProgress.isUnlocked && (
                selectedCourseId === 'uk-accounting' ? (
                  <>
                    <button className={`student-part-button ${expandedParts.has('front-matter') ? 'open' : ''}`} onClick={() => togglePart('front-matter')} type="button" aria-expanded={expandedParts.has('front-matter')}>
                      <ChevronDown size={14} /><span>Front matter</span>
                    </button>
                    {expandedParts.has('front-matter') && (
                      <div className="student-module-list">
                        {[
                          { href: '/front-matter#welcome', label: 'Welcome & how to use' },
                          { href: '/front-matter#contents', label: 'Contents' },
                          { href: '/front-matter#visuals', label: 'Visual companions' },
                        ].map(item => <Link key={item.href} href={item.href}>{item.label}</Link>)}
                      </div>
                    )}
                  </>
                ) : selectedCourseId === 'uk-virtual-cfo' ? (
                  <>
                    <button className={`student-part-button ${expandedParts.has('vcfo-front-matter') ? 'open' : ''}`} onClick={() => togglePart('vcfo-front-matter')} type="button" aria-expanded={expandedParts.has('vcfo-front-matter')}>
                      <ChevronDown size={14} /><span>Course overview</span>
                    </button>
                    {expandedParts.has('vcfo-front-matter') && (
                      <div className="student-module-list">
                        <Link href="/front-matter#vcfo-welcome">Welcome &amp; how it works</Link>
                        <Link href="/front-matter#vcfo-contents">Virtual CFO contents</Link>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <button className={`student-part-button ${expandedParts.has('tax-front-matter') ? 'open' : ''}`} onClick={() => togglePart('tax-front-matter')} type="button" aria-expanded={expandedParts.has('tax-front-matter')}>
                      <ChevronDown size={14} /><span>Course overview</span>
                    </button>
                    {expandedParts.has('tax-front-matter') && (
                      <div className="student-module-list">
                        <Link href="/front-matter#tax-welcome">Welcome &amp; how it works</Link>
                        <Link href="/front-matter#tax-contents">Tax Investigations contents</Link>
                      </div>
                    )}
                  </>
                )
              )}

              <div style={{ position: 'relative' }}>
                <div
                  aria-hidden={!activeCourseProgress.isUnlocked}
                  style={
                    !activeCourseProgress.isUnlocked
                      ? {
                          filter: 'blur(5px)',
                          userSelect: 'none',
                          pointerEvents: 'none',
                          opacity: 0.45,
                          maxHeight: 240,
                          overflow: 'hidden',
                        }
                      : undefined
                  }
                >
                  {activeCourse.parts.map(part => {
                    const open = expandedParts.has(part.key)
                    const completedInPart = part.modules.filter(module => completedSet.has(module)).length
                    return (
                      <div className="student-part" key={part.key}>
                        <button
                          className={`student-part-button ${open ? 'open' : ''}`}
                          onClick={() => togglePart(part.key)}
                          type="button"
                          tabIndex={activeCourseProgress.isUnlocked ? 0 : -1}
                          aria-expanded={open}
                        >
                          <ChevronDown size={14} /><span><small>{part.badge}</small>{part.title}</span><em>{completedInPart}/{part.modules.length}</em>
                        </button>
                        {open && (
                          <div className="student-module-list">
                            {part.modules.map(module => {
                              const completed = completedSet.has(module)
                              const active = module === activeModule
                              const accessible = canOpenModuleFromCompletedSet(module, completedSet)
                              return (
                                <button
                                  key={module}
                                  id={`sidebar-mod-${module}`}
                                  tabIndex={activeCourseProgress.isUnlocked ? 0 : -1}
                                  className={`${active ? 'active' : ''} ${completed ? 'completed' : ''} ${!accessible ? 'locked' : ''}`}
                                  onClick={() => { if (accessible) router.push(`/course/${module}`) }}
                                  aria-disabled={!accessible}
                                  aria-current={desktop && active ? 'page' : undefined}
                                  title={
                                    !accessible
                                      ? activeCourseProgress.isUnlocked
                                        ? 'Complete the previous module first'
                                        : `Complete ${activePrereqLabel} first to unlock`
                                      : ALL_MODULE_TITLES[module]
                                  }
                                  type="button"
                                >
                                  <span className="student-module-code">{getModuleCode(module)}</span>
                                  <span
                                    aria-hidden={!accessible}
                                    style={
                                      !accessible
                                        ? { filter: 'blur(4px)', userSelect: 'none', transition: 'filter 0.25s ease' }
                                        : { transition: 'filter 0.25s ease' }
                                    }
                                  >
                                    {ALL_MODULE_TITLES[module]}
                                  </span>
                                  {completed ? <Check size={12} /> : !accessible ? <Lock size={10} /> : null}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>

                {!activeCourseProgress.isUnlocked && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 12,
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        padding: '14px 12px',
                        borderRadius: 12,
                        textAlign: 'center',
                        background: 'color-mix(in srgb, var(--bg-alt) 92%, transparent)',
                        border: '1px solid var(--border-medium)',
                        backdropFilter: 'blur(8px)',
                        WebkitBackdropFilter: 'blur(8px)',
                      }}
                    >
                      <Lock size={15} style={{ color: activeAccentVar, margin: '0 auto 6px' }} />
                      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-primary)', fontFamily: '"Montserrat", sans-serif', marginBottom: 3 }}>
                        Curriculum Locked
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
                        Complete {activePrereqLabel} to unlock this syllabus
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </nav>

            <div className="student-sidebar-footer"><button onClick={handleSignOut} type="button"><LogOut size={15} /> Sign out</button></div>
          </aside>

          <main className={`student-main${desktop && activeModule ? ' student-main--lesson' : ''}`} id="main">{children}</main>
        </div>
      </div>
    </SelectedCourseProvider>
  )
}
