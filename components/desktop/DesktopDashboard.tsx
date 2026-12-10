'use client'

import Link from 'next/link'
import { ArrowRight, Award, CheckCircle2, Lock, RefreshCw, TriangleAlert } from 'lucide-react'
import { deriveDashboard, type DesktopProgress } from './dashboardState'
import { getModuleCode, type CourseId } from '@/lib/courses'
import './desktop-dashboard.css'

export type DesktopDashboardProps =
  | {
      status: 'ready'
      firstName: string
      progress: DesktopProgress
      selectedCourseId?: CourseId
      onSelectCourse?: (courseId: CourseId) => void
    }
  | { status: 'error'; onRetry: () => void }

/**
 * Desktop (Tauri) dashboard content. Presentation only: the page owns the single
 * data load and passes the result in. Links lead to existing routes; module access
 * is still enforced by the server when a route is opened.
 */
export default function DesktopDashboard(props: DesktopDashboardProps) {
  if (props.status === 'error') return <DashboardError onRetry={props.onRetry} />

  const courseId: CourseId = props.selectedCourseId ?? 'uk-accounting'
  const view = deriveDashboard(props.progress, courseId)
  const {
    courseOrder,
    courseShortTitle,
    isUnlocked,
    prerequisiteOrder,
    blockingPrereq,
    phase,
    completed,
    total,
    percent,
    next,
    nextPartBadge,
    avgScore,
    parts,
    certificateCode,
    courseSummaries,
  } = view

  const partLabel = parts.length === 1 ? '1 track' : `${parts.length} parts`

  return (
    <div className="dd">
      <header className="dd-header">
        <p className="dd-eyebrow">{courseShortTitle} · {partLabel} · {total} modules</p>
        <h1 className="dd-title">{phase === 'new' && courseOrder === 1 ? `Welcome, ${props.firstName}` : `Welcome back, ${props.firstName}`}</h1>
      </header>

      {/* Pathway switcher synced with left sidebar */}
      <div className="dd-courses" role="tablist" aria-label="Qualification pathway courses">
        {courseSummaries.map((c) => {
          const active = c.id === courseId
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`dd-course-pill${active ? ' is-active' : ''}${!c.isUnlocked ? ' is-locked' : ''}`}
              onClick={() => props.onSelectCourse?.(c.id)}
            >
              <span className="dd-course-pill-top">
                <small>Course {c.order}</small>
                {!c.isUnlocked
                  ? <Lock size={12} aria-hidden="true" />
                  : c.isCompleted
                    ? <CheckCircle2 size={12} aria-hidden="true" />
                    : <em>{c.percentage}%</em>}
              </span>
              <strong>{c.shortTitle}</strong>
              <span className="dd-course-pill-sub">{c.completedCount}/{c.totalCount} modules</span>
            </button>
          )
        })}
      </div>

      {!isUnlocked ? (
        <section className="dd-hero dd-hero-locked" aria-labelledby="dd-hero-title">
          <Lock size={26} aria-hidden="true" className="dd-hero-icon" />
          <div className="dd-hero-body">
            <p className="dd-eyebrow">Course {courseOrder} · Unlocks after Course {prerequisiteOrder ?? 1}</p>
            <h2 id="dd-hero-title" className="dd-hero-title">{courseShortTitle} is locked</h2>
            <p className="dd-hero-meta">
              {blockingPrereq
                ? `Complete Course ${blockingPrereq.order} (${blockingPrereq.completedCount}/${blockingPrereq.totalCount} modules done) to unlock all ${total} modules.`
                : `Complete Course ${prerequisiteOrder ?? 1} to unlock all ${total} modules.`}
            </p>
          </div>
          <div className="dd-hero-actions">
            {blockingPrereq && (
              <Link href={`/course/${blockingPrereq.nextModuleId}`} className="dd-btn dd-btn-primary">
                Continue Course {blockingPrereq.order} ({blockingPrereq.nextModuleCode}) <ArrowRight size={17} aria-hidden="true" />
              </Link>
            )}
            <Link href="/courses" className="dd-btn dd-btn-secondary">Course home</Link>
          </div>
        </section>
      ) : phase === 'complete' || !next ? (
        <section className="dd-hero dd-hero-done" aria-labelledby="dd-hero-title">
          <CheckCircle2 size={28} aria-hidden="true" className="dd-hero-icon" />
          <div className="dd-hero-body">
            <p className="dd-eyebrow">Course complete</p>
            <h2 id="dd-hero-title" className="dd-hero-title">You have completed all {total} modules</h2>
            <p className="dd-hero-meta">Revisit any module from the course home whenever you like.</p>
          </div>
          <div className="dd-hero-actions">
            {certificateCode && (
              <Link href={`/verify/${certificateCode}`} className="dd-btn dd-btn-primary">
                View certificate <ArrowRight size={17} aria-hidden="true" />
              </Link>
            )}
            <Link href="/courses" className={`dd-btn ${certificateCode ? 'dd-btn-secondary' : 'dd-btn-primary'}`}>Course home</Link>
          </div>
        </section>
      ) : (
        <section className="dd-hero" aria-labelledby="dd-hero-title">
          <div className="dd-hero-body">
            <p className="dd-eyebrow">
              {phase === 'new' ? 'Your first module' : 'Up next'}
              {nextPartBadge ? ` · ${nextPartBadge}` : next.partNumber ? ` · Part ${next.partNumber}` : ''} · {getModuleCode(next.id)}
            </p>
            <h2 id="dd-hero-title" className="dd-hero-title">{next.title}</h2>
          </div>
          <div className="dd-hero-actions">
            <Link href={`/course/${next.id}`} className="dd-btn dd-btn-primary">
              {phase === 'new' ? 'Start learning' : 'Continue learning'} <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </section>
      )}

      <section className="dd-stats" aria-label="Your progress">
        <div className="dd-stat">
          <p className="dd-stat-label">Modules completed</p>
          <p className="dd-stat-value">{completed}<span> of {total}</span></p>
        </div>
        <div className="dd-stat">
          <p className="dd-stat-label" id="dd-overall-label">Overall progress</p>
          <p className="dd-stat-value">{percent}<span>%</span></p>
          <div className="dd-bar" role="progressbar" aria-labelledby="dd-overall-label" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <i style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div className="dd-stat">
          <p className="dd-stat-label">Average quiz score</p>
          {avgScore === null
            ? <p className="dd-stat-value dd-stat-empty" aria-label="Not available">—<span className="dd-stat-note"> No quizzes taken yet</span></p>
            : <p className="dd-stat-value">{avgScore}<span>%</span></p>}
        </div>
      </section>

      <section className="dd-overview" aria-labelledby="dd-overview-title">
        <div className="dd-overview-head">
          <h2 id="dd-overview-title" className="dd-section-title">Course overview</h2>
          <nav className="dd-links" aria-label="Course pages">
            <Link href="/courses">Course home</Link>
            <Link href="/progress">My progress</Link>
          </nav>
        </div>
        <div className="dd-parts-wrap">
          <ul className={`dd-parts${!isUnlocked ? ' is-blurred' : ''}`} aria-hidden={!isUnlocked}>
            {parts.map((p) => (
              <li key={p.key} className={p.done === p.total ? 'is-done' : undefined}>
                <span className="dd-part-name"><small>{p.badge}</small>{p.title}</span>
                <span className="dd-part-count">{p.done}/{p.total}<span className="dd-sr"> modules complete</span></span>
                <span className="dd-bar dd-bar-thin" aria-hidden="true"><i style={{ width: `${(p.done / p.total) * 100}%` }} /></span>
              </li>
            ))}
          </ul>
          {!isUnlocked && (
            <div className="dd-lock-overlay">
              <Lock size={18} aria-hidden="true" />
              <span>Complete Course {prerequisiteOrder ?? 1} to unlock the {courseShortTitle} curriculum</span>
            </div>
          )}
        </div>
      </section>

      {certificateCode && phase !== 'complete' && (
        <section className="dd-cert" aria-label="Certificate">
          <Award size={20} aria-hidden="true" />
          <span>You have an earned certificate.</span>
          <Link href={`/verify/${certificateCode}`}>View certificate</Link>
        </section>
      )}
    </div>
  )
}

export function DesktopDashboardLoading() {
  return (
    <div className="dd" role="status" aria-live="polite" aria-busy="true">
      <span className="dd-sr">Loading your dashboard…</span>
      <div className="dd-skel dd-skel-title" />
      <div className="dd-skel dd-skel-hero" />
      <div className="dd-skel-row"><div className="dd-skel" /><div className="dd-skel" /><div className="dd-skel" /></div>
      <div className="dd-skel dd-skel-block" />
    </div>
  )
}

function DashboardError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="dd">
      <section className="dd-error" role="alert">
        <TriangleAlert size={26} aria-hidden="true" />
        <div>
          <h1 className="dd-error-title">We couldn’t load your progress</h1>
          <p className="dd-hero-meta">Check your connection and try again.</p>
        </div>
        <button type="button" className="dd-btn dd-btn-primary" onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" /> Try again
        </button>
      </section>
    </div>
  )
}
