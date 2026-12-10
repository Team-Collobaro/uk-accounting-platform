import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import DesktopDashboard, { DesktopDashboardLoading } from './DesktopDashboard'
import type { DesktopProgress } from './dashboardState'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${String(i + 1).padStart(2, '0')}`)

const baseProgress = (over: Partial<DesktopProgress> = {}): DesktopProgress => ({
  completedModules: [],
  certificates: [],
  quizResults: [],
  avgQuizScore: 0,
  ...over,
})

describe('DesktopDashboard component rendering and presentation', () => {
  it('renders new student dashboard with greeting, first module CTA, and empty quiz placeholder', () => {
    const progress = baseProgress({ nextRecommendedModule: 'm01' })
    const html = renderToString(
      React.createElement(DesktopDashboard, {
        status: 'ready',
        firstName: 'Jane',
        progress,
      })
    )

    // Heading and greeting
    expect(html).toContain('Welcome, Jane')
    expect(html).toContain('Your first module')
    expect(html).toContain('Part 1')
    expect(html).toContain('M01')
    expect(html).toContain('UK Compliance Landscape')

    // CTA Link
    expect(html).toContain('href="/course/m01"')
    expect(html).toContain('Start learning')

    // Stats
    expect(html).toContain('0<span> of')
    expect(html).toContain('87</span>')
    expect(html).toContain('0<span>%</span>')
    expect(html).toContain('No quizzes taken yet')

    // Links
    expect(html).toContain('href="/courses"')
    expect(html).toContain('href="/progress"')
  })

  it('renders in-progress student dashboard with continue CTA and quiz average', () => {
    const progress = baseProgress({
      completedModules: ids(8),
      nextRecommendedModule: 'm09',
      avgQuizScore: 82.4,
      quizResults: [{}],
    })
    const html = renderToString(
      React.createElement(DesktopDashboard, {
        status: 'ready',
        firstName: 'Alex',
        progress,
      })
    )

    expect(html).toContain('Welcome back, Alex')
    expect(html).toContain('Up next')
    expect(html).toContain('Part 2')
    expect(html).toContain('M09')
    expect(html).toContain('href="/course/m09"')
    expect(html).toContain('Continue learning')
    expect(html).toContain('8<span> of')
    expect(html).toContain('82<span>%</span>')
  })

  it('renders genuine 0% quiz score when quiz was taken', () => {
    const progress = baseProgress({
      completedModules: ['m01'],
      nextRecommendedModule: 'm02',
      avgQuizScore: 0,
      quizResults: [{}],
    })
    const html = renderToString(
      React.createElement(DesktopDashboard, {
        status: 'ready',
        firstName: 'Sam',
        progress,
      })
    )

    // Genuine 0% score is shown, NOT "No quizzes taken yet"
    expect(html).toContain('0<span>%</span>')
    expect(html).not.toContain('No quizzes taken yet')
  })

  it('renders complete student dashboard with completion message and certificate link', () => {
    const progress = baseProgress({
      completedModules: ids(87),
      nextRecommendedModule: 'm01',
      avgQuizScore: 94,
      quizResults: [{}],
      certificates: [{
        id: 'cert-1',
        verification_code: 'UKATI-CERT-999',
        final_score: 94,
        completion_date: '2026-02-15',
      }],
    })
    const html = renderToString(
      React.createElement(DesktopDashboard, {
        status: 'ready',
        firstName: 'Chris',
        progress,
      })
    )

    expect(html).toContain('Course complete')
    expect(html).toContain('You have completed all')
    expect(html).toContain('87')
    expect(html).toContain('modules')
    expect(html).toContain('href="/verify/UKATI-CERT-999"')
    expect(html).toContain('View certificate')
    expect(html).toContain('href="/courses"')
    expect(html).toContain('Course home')
    // No "Continue learning" CTA when completed
    expect(html).not.toContain('Continue learning')
  })

  it('omits certificate link when complete student has no certificate record', () => {
    const progress = baseProgress({
      completedModules: ids(87),
      nextRecommendedModule: 'm01',
      certificates: [],
    })
    const html = renderToString(
      React.createElement(DesktopDashboard, {
        status: 'ready',
        firstName: 'Pat',
        progress,
      })
    )

    expect(html).toContain('You have completed all')
    expect(html).toContain('87')
    expect(html).toContain('modules')
    expect(html).not.toContain('View certificate')
    expect(html).not.toContain('/verify/')
  })

  it('renders error state with role="alert" and retry button', () => {
    const retryFn = vi.fn()
    const html = renderToString(
      React.createElement(DesktopDashboard, {
        status: 'error',
        onRetry: retryFn,
      })
    )

    expect(html).toContain('role="alert"')
    expect(html).toContain('We couldn’t load your progress')
    expect(html).toContain('Check your connection and try again.')
    expect(html).toContain('Try again')
  })

  it('renders desktop loading skeleton with accessible status role', () => {
    const html = renderToString(React.createElement(DesktopDashboardLoading))

    expect(html).toContain('role="status"')
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('Loading your dashboard…')
    expect(html).toContain('dd-skel-title')
    expect(html).toContain('dd-skel-hero')
  })
})

