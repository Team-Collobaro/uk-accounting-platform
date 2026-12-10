'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Lock, CheckCircle2, ArrowRight, Award, Sparkles } from 'lucide-react'
import { useSelectedCourse } from '@/components/SelectedCourseContext'
import { apiFetch } from '@/lib/apiClient'
import {
  COURSES,
  COURSE_BY_ID,
  ALL_MODULE_TITLES,
  getCourseProgress,
  getModuleCode,
  getPrerequisiteCourseChain,
  canOpenModuleFromCompletedSet,
  isValidCourseId,
  type CourseId,
} from '@/lib/courses'

function courseAccentVar(courseId: CourseId): string {
  if (courseId === 'uk-tax-investigations') return 'var(--accent-tax)'
  if (courseId === 'uk-virtual-cfo') return 'var(--accent-cfo)'
  return 'var(--accent)'
}

function courseAccentRgb(courseId: CourseId): string {
  if (courseId === 'uk-tax-investigations') return '45,212,191'
  if (courseId === 'uk-virtual-cfo') return '217,119,87'
  return '212,165,55'
}

export default function CoursesPage() {
  const router = useRouter()
  const [completedModules, setCompletedModules] = useState<Set<string>>(new Set())
  const { selectedCourseId, setSelectedCourseId } = useSelectedCourse()

  useEffect(() => {
    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
    const unlockedParam = params?.get('unlocked')
    if (isValidCourseId(unlockedParam)) {
      setSelectedCourseId(unlockedParam)
    }

    const loadProgress = () => {
      apiFetch('/api/progress')
        .then((response) => response.ok ? response.json() : null)
        .then((progress) => {
          if (!progress) return
          const done = new Set<string>(progress.completedModules ?? [])
          setCompletedModules(done)
        })
        .catch(() => {/* Module APIs still enforce prerequisites. */})
    }

    loadProgress()
    window.addEventListener('progress-updated', loadProgress)
    return () => window.removeEventListener('progress-updated', loadProgress)
  }, [setSelectedCourseId])

  const progressByCourse: Record<CourseId, ReturnType<typeof getCourseProgress>> = {
    'uk-accounting': getCourseProgress('uk-accounting', completedModules),
    'uk-virtual-cfo': getCourseProgress('uk-virtual-cfo', completedModules),
    'uk-tax-investigations': getCourseProgress('uk-tax-investigations', completedModules),
  }
  const selectedCourse = COURSE_BY_ID[selectedCourseId]
  const selectedProgress = progressByCourse[selectedCourseId]
  const selectedAccent = courseAccentVar(selectedCourseId)
  const selectedRgb = courseAccentRgb(selectedCourseId)
  const selectedPrereqChain = getPrerequisiteCourseChain(selectedCourseId)
  const blockingPrereqCourse = selectedPrereqChain.find((c) => !progressByCourse[c.id].isCompleted) ?? null
  const blockingPrereqProgress = blockingPrereqCourse ? progressByCourse[blockingPrereqCourse.id] : null

  return (
    <div className="student-courses-page">
      {/* ── Pathway Course Cards (Course 1 → Course 2 → Course 3) ── */}
      <div className="px-6 pt-8 md:px-16">
        <div style={{ marginBottom: 16 }}>
          <span
            style={{
              display: 'inline-block',
              fontSize: 10.5,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              fontFamily: '"Montserrat", sans-serif',
              fontWeight: 700,
              color: 'var(--accent)',
              marginBottom: 6,
            }}
          >
            Your Qualification Pathway
          </span>
          <h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, color: 'var(--text-primary)' }}>
            Three-Stage UK Accountancy, Advisory &amp; Investigations Pathway
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--text-secondary)' }}>
            Progress sequentially from Course 1 (Core UK Accounting &amp; Tax) to Course 2 (Virtual CFO / Fractional FD) and Course 3 (Tax Investigations &amp; Disputes). Each course awards its own independent certificate.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Courses"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 16,
            marginBottom: 28,
          }}
        >
          {COURSES.map((course) => {
            const prog = progressByCourse[course.id]
            const isSelected = course.id === selectedCourseId
            const accent = courseAccentVar(course.id)
            const rgb = courseAccentRgb(course.id)
            const directPrereq = course.prerequisiteCourseId ? COURSE_BY_ID[course.prerequisiteCourseId] : null
            return (
              <button
                key={course.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedCourseId(course.id)}
                style={{
                  textAlign: 'left',
                  padding: '20px 22px',
                  borderRadius: 16,
                  background: isSelected ? 'var(--bg-elevated)' : 'var(--card-bg)',
                  border: isSelected ? `2px solid ${accent}` : '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  position: 'relative',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: '0.15em',
                      textTransform: 'uppercase',
                      fontFamily: '"Montserrat", sans-serif',
                      color: accent,
                    }}
                  >
                    {course.code}
                  </span>
                  {prog.isCompleted ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: 'rgba(61,214,140,0.14)',
                        color: 'var(--ac-mint)',
                        border: '1px solid rgba(61,214,140,0.3)',
                      }}
                    >
                      <CheckCircle2 size={12} /> Completed
                    </span>
                  ) : !prog.isUnlocked ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: `rgba(${rgb},0.14)`,
                        color: accent,
                        border: `1px solid rgba(${rgb},0.32)`,
                      }}
                    >
                      <Lock size={11} /> Unlocks after Course {directPrereq?.order ?? 1}
                    </span>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 10.5,
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: 'rgba(79,179,196,0.14)',
                        color: 'var(--ac-cyan)',
                        border: '1px solid rgba(79,179,196,0.3)',
                      }}
                    >
                      <Sparkles size={11} /> Active
                    </span>
                  )}
                </div>

                <div>
                  <h2 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.25 }}>
                    {course.shortTitle}
                  </h2>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {course.moduleIds.length} modules · {course.parts.length} {course.parts.length === 1 ? 'track' : 'parts'} · ~{course.hours} hours · Separate certificate
                  </p>
                </div>

                <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontFamily: '"JetBrains Mono", monospace', marginBottom: 5, color: 'var(--text-tertiary)' }}>
                    <span>{prog.completedCount}/{prog.totalCount} modules</span>
                    <strong style={{ color: accent }}>{prog.percentage}%</strong>
                  </div>
                  <div style={{ height: 5, borderRadius: 999, background: 'var(--bg-hover)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${prog.percentage}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: accent,
                        transition: 'width 0.35s ease',
                      }}
                    />
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* ── Selected Course Hero Banner ── */}
      <div
        className="student-courses-hero px-6 py-10 md:px-16 md:py-12"
        style={
          selectedCourseId !== 'uk-accounting'
            ? {
                borderLeft: `4px solid ${selectedAccent}`,
              }
            : undefined
        }
      >
        <div
          style={{
            display: 'inline-block',
            background: selectedCourseId === 'uk-tax-investigations' ? '#0f766e' : selectedAccent,
            color: '#fff',
            padding: '4px 14px',
            fontSize: 11,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            fontFamily: '"Montserrat", sans-serif',
            fontWeight: 700,
            marginBottom: 14,
            borderRadius: 2,
          }}
        >
          {selectedCourse.badge}
        </div>
        <h2 className="student-courses-title" style={{ marginTop: 0 }}>
          {selectedCourse.title}
        </h2>
        <p className="student-courses-lead">
          {selectedCourse.subtitle}
        </p>

        {/* Stats row */}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {[
            { num: String(selectedCourse.moduleIds.length), label: 'Modules' },
            { num: String(selectedCourse.parts.length), label: selectedCourse.parts.length === 1 ? 'Track' : 'Parts' },
            { num: selectedCourse.mcqLabel, label: 'MCQs' },
            { num: `~${selectedCourse.hours}`, label: 'Hours' },
          ].map(({ num, label }) => (
            <div key={label} className="student-courses-stat">
              <div>{num}</div>
              <small>{label}</small>
            </div>
          ))}
        </div>

        {/* Locked notice OR Begin/Continue CTA */}
        {!selectedProgress.isUnlocked && blockingPrereqCourse && blockingPrereqProgress ? (
          <div
            style={{
              marginTop: 26,
              padding: '16px 20px',
              borderRadius: 12,
              background: `rgba(${selectedRgb}, 0.12)`,
              border: `1px solid rgba(${selectedRgb}, 0.36)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
              maxWidth: 780,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flex: 1, minWidth: 240 }}>
              <Lock size={18} style={{ color: selectedAccent, flexShrink: 0, marginTop: 2 }} />
              <div>
                <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', marginBottom: 3 }}>
                  Unlocks automatically after completing Course {selectedCourse.prerequisiteCourseId ? COURSE_BY_ID[selectedCourse.prerequisiteCourseId].order : 1}
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  You have completed <strong>{blockingPrereqProgress.completedCount} of {blockingPrereqProgress.totalCount}</strong> modules in {blockingPrereqCourse.shortTitle} ({blockingPrereqProgress.percentage}%). Finish Course {selectedCourse.prerequisiteCourseId ? COURSE_BY_ID[selectedCourse.prerequisiteCourseId].order : 1} to unlock the full curriculum below.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push(`/course/${blockingPrereqProgress.nextRecommendedModule}`)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: blockingPrereqCourse.id === 'uk-virtual-cfo'
                  ? 'linear-gradient(135deg, #d97757, #9a3412)'
                  : 'linear-gradient(135deg, #e2b547, #b88a22)',
                color: blockingPrereqCourse.id === 'uk-virtual-cfo' ? '#ffffff' : '#091820',
                border: 'none',
                padding: '11px 22px',
                borderRadius: 10,
                fontSize: 13.5,
                fontFamily: '"Montserrat", sans-serif',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Continue Course {blockingPrereqCourse.order} ({getModuleCode(blockingPrereqProgress.nextRecommendedModule)}) <ArrowRight size={14} />
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 28 }}>
            <button
              id="begin-course-btn"
              onClick={() => router.push(`/course/${selectedProgress.nextRecommendedModule}`)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: selectedCourseId === 'uk-tax-investigations'
                  ? 'linear-gradient(135deg, #14b8a6, #134e4a)'
                  : selectedCourseId === 'uk-virtual-cfo'
                  ? 'linear-gradient(135deg, #d97757, #9a3412)'
                  : 'linear-gradient(135deg, #e2b547, #b88a22)',
                color: selectedCourseId === 'uk-accounting' ? '#091820' : '#ffffff',
                border: 'none',
                padding: '13px 32px',
                borderRadius: 12,
                fontSize: 15,
                fontFamily: '"Montserrat", sans-serif',
                fontWeight: 700,
                cursor: 'pointer',
                letterSpacing: '0.02em',
                transition: '0.15s',
              }}
            >
              {selectedProgress.completedCount === 0
                ? `Begin with ${getModuleCode(selectedCourse.firstModuleId)}`
                : selectedProgress.isCompleted
                  ? `Review ${getModuleCode(selectedCourse.finalModuleId)}`
                  : `Continue with ${getModuleCode(selectedProgress.nextRecommendedModule)}`}
              <ArrowRight size={15} />
            </button>

            {selectedProgress.isCompleted && (
              <Link
                href="/certificate"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '12px 22px',
                  borderRadius: 12,
                  border: '1px solid var(--border-medium)',
                  color: 'var(--text-primary)',
                  textDecoration: 'none',
                  fontSize: 14,
                  fontFamily: '"Montserrat", sans-serif',
                  fontWeight: 700,
                }}
              >
                <Award size={15} /> View Certificate
              </Link>
            )}
          </div>
        )}
      </div>

      {/* ── Master Table of Contents for Selected Course ── */}
      <div className="px-6 pt-10 md:px-16">
        <div className="master-toc">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, margin: '0 0 24px', borderBottom: '2px solid var(--line-soft)', paddingBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 22, color: selectedCourseId === 'uk-accounting' ? 'var(--accent-2)' : selectedAccent }}>
              {selectedCourseId === 'uk-tax-investigations'
                ? 'Tax Investigations & Disputes Curriculum (20 Modules)'
                : selectedCourseId === 'uk-virtual-cfo'
                ? 'Virtual CFO Curriculum (29 Modules)'
                : 'Full Curriculum (87 Modules)'}
            </h2>
            {!selectedProgress.isUnlocked && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontFamily: '"Montserrat", sans-serif', fontWeight: 600, color: selectedAccent }}>
                <Lock size={12} /> Locked · Unlocks after {selectedCourse.prerequisiteCourseId ? getModuleCode(COURSE_BY_ID[selectedCourse.prerequisiteCourseId].finalModuleId) : 'Course 1'}
              </span>
            )}
          </div>

          <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden' }}>
            <div
              aria-hidden={!selectedProgress.isUnlocked}
              className={selectedCourse.parts.length === 1 ? 'grid grid-cols-1 gap-y-6' : 'grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-6'}
              style={
                !selectedProgress.isUnlocked
                  ? {
                      filter: 'blur(7px)',
                      userSelect: 'none',
                      pointerEvents: 'none',
                      opacity: 0.45,
                      maxHeight: 420,
                      overflow: 'hidden',
                    }
                  : undefined
              }
            >
              {selectedCourse.parts.map(part => (
                <div key={part.key} style={{ breakInside: 'avoid' }}>
                  <div className="toc-part-label" style={{ marginTop: 0, ...(selectedCourseId !== 'uk-accounting' ? { color: selectedAccent } : {}) }}>
                    {part.badge} — {part.title}
                  </div>
                  {part.subtitle && (
                    <p style={{ fontSize: 12.5, color: 'var(--ink-faint)', margin: '0 0 12px', lineHeight: 1.5 }}>{part.subtitle}</p>
                  )}
                  <ul
                    className={selectedCourse.parts.length === 1 ? 'grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-1' : undefined}
                    style={{ listStyle: 'none', padding: 0, margin: 0 }}
                  >
                    {part.modules.map(mod => {
                      const accessible = canOpenModuleFromCompletedSet(mod, completedModules)
                      const done = completedModules.has(mod)
                      const isNextUnlocked = accessible && !done
                      return (
                        <li key={mod} style={{ padding: '4px 0', fontSize: 13.5, opacity: accessible ? 1 : 0.72 }}>
                          <Link
                            href={`/course/${mod}`}
                            tabIndex={selectedProgress.isUnlocked && accessible ? 0 : -1}
                            aria-disabled={!accessible}
                            title={accessible ? ALL_MODULE_TITLES[mod] : 'Complete the previous module to unlock'}
                            onClick={(event) => { if (!accessible) event.preventDefault() }}
                            style={{
                              display: 'flex',
                              alignItems: 'baseline',
                              gap: 8,
                              color: 'var(--ink)',
                              textDecoration: 'none',
                              transition: 'color 0.15s',
                              cursor: accessible ? 'pointer' : 'not-allowed',
                              lineHeight: 1.45,
                            }}
                            onMouseOver={e => { if (accessible) e.currentTarget.style.color = selectedAccent }}
                            onMouseOut={e => e.currentTarget.style.color = 'var(--ink)'}
                          >
                            <span style={{ fontSize: 10.5, fontWeight: 700, color: selectedAccent, fontFamily: '"JetBrains Mono", monospace', letterSpacing: '0.03em', flexShrink: 0, minWidth: 28 }}>
                              {getModuleCode(mod)}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span
                                aria-hidden={!accessible}
                                style={
                                  !accessible
                                    ? {
                                        filter: 'blur(4.5px)',
                                        userSelect: 'none',
                                        display: 'inline-block',
                                        transition: 'filter 0.25s ease',
                                      }
                                    : {
                                        fontWeight: isNextUnlocked ? 700 : 400,
                                        transition: 'filter 0.25s ease',
                                      }
                                }
                              >
                                {ALL_MODULE_TITLES[mod]}
                              </span>
                              {done && <span aria-label="Completed" style={{ color: 'var(--ac-mint)' }}>✓</span>}
                              {isNextUnlocked && (
                                <span
                                  style={{
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                    letterSpacing: '0.08em',
                                    textTransform: 'uppercase',
                                    padding: '1px 6px',
                                    borderRadius: 999,
                                    background: `rgba(${selectedRgb}, 0.15)`,
                                    color: selectedAccent,
                                    fontFamily: '"Montserrat", sans-serif',
                                  }}
                                >
                                  Up next
                                </span>
                              )}
                              {!accessible && <Lock size={11} aria-label="Locked" style={{ opacity: 0.65, flexShrink: 0 }} />}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>

            {!selectedProgress.isUnlocked && blockingPrereqCourse && blockingPrereqProgress && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 24,
                  background: 'radial-gradient(circle at center, color-mix(in srgb, var(--bg) 72%, transparent), color-mix(in srgb, var(--bg) 38%, transparent))',
                }}
              >
                <div
                  style={{
                    maxWidth: 460,
                    width: '100%',
                    textAlign: 'center',
                    padding: '28px 26px',
                    borderRadius: 18,
                    background: 'color-mix(in srgb, var(--bg-alt) 92%, transparent)',
                    border: `1px solid rgba(${selectedRgb}, 0.4)`,
                    boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
                    backdropFilter: 'blur(12px)',
                    WebkitBackdropFilter: 'blur(12px)',
                  }}
                >
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      margin: '0 auto 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: `rgba(${selectedRgb}, 0.14)`,
                      border: `1px solid rgba(${selectedRgb}, 0.35)`,
                      color: selectedAccent,
                    }}
                  >
                    <Lock size={20} />
                  </div>
                  <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', fontFamily: '"Montserrat", sans-serif' }}>
                    Course {selectedCourse.order} Curriculum Locked
                  </h3>
                  <p style={{ margin: '0 0 16px', fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    Complete Course {selectedCourse.prerequisiteCourseId ? COURSE_BY_ID[selectedCourse.prerequisiteCourseId].order : 1} to unlock the full {selectedCourse.moduleIds.length}-module {selectedCourse.shortTitle} curriculum.
                  </p>
                  <div style={{ marginBottom: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontFamily: '"JetBrains Mono", monospace', color: 'var(--text-tertiary)', marginBottom: 6 }}>
                      <span>Course {blockingPrereqCourse.order}: {blockingPrereqCourse.shortTitle}</span>
                      <strong style={{ color: selectedAccent }}>{blockingPrereqProgress.completedCount}/{blockingPrereqProgress.totalCount} ({blockingPrereqProgress.percentage}%)</strong>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'var(--bg-hover)', overflow: 'hidden' }}>
                      <div style={{ width: `${blockingPrereqProgress.percentage}%`, height: '100%', borderRadius: 999, background: selectedAccent }} />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push(`/course/${blockingPrereqProgress.nextRecommendedModule}`)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      background: blockingPrereqCourse.id === 'uk-virtual-cfo'
                        ? 'linear-gradient(135deg, #d97757, #9a3412)'
                        : 'linear-gradient(135deg, #e2b547, #b88a22)',
                      color: blockingPrereqCourse.id === 'uk-virtual-cfo' ? '#ffffff' : '#091820',
                      border: 'none',
                      padding: '11px 22px',
                      borderRadius: 10,
                      fontSize: 13,
                      fontFamily: '"Montserrat", sans-serif',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Continue Course {blockingPrereqCourse.order} ({getModuleCode(blockingPrereqProgress.nextRecommendedModule)}) <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* How this course works */}
        <div className="student-how-card">
          <h3 style={{ margin: '0 0 14px', fontSize: 18, color: 'var(--text-primary)', fontFamily: '"Montserrat", sans-serif', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 12 }}>
            {selectedCourseId === 'uk-tax-investigations'
              ? 'How Track B · Tax Investigations works'
              : selectedCourseId === 'uk-virtual-cfo'
              ? 'How the Virtual CFO Track works'
              : 'How this course works'}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 20 }}>
            {(selectedCourseId === 'uk-tax-investigations'
              ? [
                  { label: 'Complete Course 2 first', desc: 'Pass Course 1 (87 modules) and Course 2 Virtual CFO (29 modules) to unlock Module B1 automatically.' },
                  { label: 'Study real HMRC correspondence', desc: 'Inspect annotated HMRC enquiry letters, Schedule 36 notices, COP8/COP9 frameworks, and penalty calculations.' },
                  { label: 'Watch the animated explainers', desc: 'Every Track B module opens with a 5-scene interactive SVG explainer with optional UK narration and audio cues.' },
                  { label: 'Earn your Track B certificate', desc: 'Pass all 20 specialist knowledge checks (70%+) to earn your third independent, verifiable qualification certificate.' },
                ]
              : selectedCourseId === 'uk-virtual-cfo'
              ? [
                  { label: 'Complete Course 1 first', desc: 'Pass all 87 core UK accounting & tax modules to unlock Foundation F1 automatically.' },
                  { label: 'Watch the animated explainers', desc: 'Every module opens with a 5-scene interactive SVG explainer with optional UK narration and audio cues.' },
                  { label: 'Apply real SME frameworks', desc: 'Study worked numbers, live Excel model sheets, client scripts, playbooks, and genuine UK case studies.' },
                  { label: 'Unlock Course 3 next', desc: 'Pass all 29 module checks (70%+) to earn your Virtual CFO certificate and unlock Tax Investigations & Disputes.' },
                ]
              : [
                  { label: 'Work through Parts in order', desc: 'Each Part builds on the last — start at Part 1 unless you are revisiting a topic.' },
                  { label: 'Read each Module section', desc: 'Every module contains 4–8 sections of in-depth explanatory text with worked examples.' },
                  { label: 'Complete the Knowledge Check', desc: 'Each module ends with curated MCQs. Score 70%+ to unlock the next module.' },
                  { label: 'Unlock Virtual CFO next', desc: 'Finish all 87 modules to earn your core certificate and unlock Course 2: Virtual CFO / Fractional FD.' },
                ]
            ).map(({ label, desc }) => (
              <div key={label}>
                <div style={{ fontSize: 11, fontFamily: '"Montserrat", sans-serif', textTransform: 'uppercase', letterSpacing: '0.1em', color: selectedAccent, fontWeight: 700, marginBottom: 4 }}>{label}</div>
                <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
