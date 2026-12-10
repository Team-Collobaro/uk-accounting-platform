import { describe, it, expect } from 'vitest'
import { routeTitle } from './routeTitle'

const NAV = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/courses', label: 'Course home' },
  { href: '/progress', label: 'My progress' },
  { href: '/certificate', label: 'Certificate' },
]

describe('routeTitle', () => {
  it('uses the primary navigation label for primary routes', () => {
    expect(routeTitle('/dashboard', NAV)).toBe('Dashboard')
    expect(routeTitle('/courses', NAV)).toBe('Course home')
    expect(routeTitle('/progress', NAV)).toBe('My progress')
    expect(routeTitle('/certificate', NAV)).toBe('Certificate')
  })
  it('names front matter and course modules from existing course metadata', () => {
    expect(routeTitle('/front-matter', NAV)).toBe('Front matter')
    expect(routeTitle('/course/m13', NAV)).toBe('M13 · VAT Fundamentals')
    expect(routeTitle('/course/m01/', NAV)).toBe('M01 · UK Compliance Landscape')
    expect(routeTitle('/course/f1', NAV)).toMatch(/^F1 · /)
    expect(routeTitle('/course/a3a', NAV)).toMatch(/^A3a · /)
    expect(routeTitle('/course/b1', NAV)).toMatch(/^B1 · /)
  })
  it('falls back to a neutral title for unknown routes', () => {
    expect(routeTitle('/somewhere', NAV)).toBe('UKATI')
  })
})
