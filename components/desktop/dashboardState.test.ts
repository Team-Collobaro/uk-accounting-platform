import { describe, it, expect } from 'vitest'
import { deriveDashboard, type DesktopProgress } from './dashboardState'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${String(i + 1).padStart(2, '0')}`)
const base = (over: Partial<DesktopProgress> = {}): DesktopProgress => ({
  completedModules: [], certificates: [], quizResults: [], avgQuizScore: 0, ...over,
})

describe('deriveDashboard', () => {
  it('new student starts at the first module with honest empty values', () => {
    const v = deriveDashboard(base({ nextRecommendedModule: 'm01' }))
    expect(v.phase).toBe('new')
    expect(v.completed).toBe(0)
    expect(v.percent).toBe(0)
    expect(v.next).toEqual({ id: 'm01', title: 'UK Compliance Landscape', partNumber: 1 })
    expect(v.avgScore).toBeNull()
    expect(v.certificateCode).toBeNull()
  })

  it('partially complete student resumes at the recommended module', () => {
    const v = deriveDashboard(base({
      completedModules: ids(8), nextRecommendedModule: 'm09', avgQuizScore: 82.4, quizResults: [{}],
    }))
    expect(v.phase).toBe('in-progress')
    expect(v.completed).toBe(8)
    expect(v.percent).toBe(Math.round((8 / v.total) * 100))
    expect(v.next?.id).toBe('m09')
    expect(v.next?.partNumber).toBe(2)
    expect(v.avgScore).toBe(82)
    expect(v.parts[0]).toMatchObject({ number: 1, done: 7, total: 7 })
  })

  it('falls back to the first incomplete module when the recommendation is stale', () => {
    const v = deriveDashboard(base({ completedModules: ids(3), nextRecommendedModule: 'm02' }))
    expect(v.next?.id).toBe('m04')
  })

  it('shows a completion state, not m01, when every module is complete', () => {
    const all = deriveDashboard(base()).total
    const v = deriveDashboard(base({
      completedModules: ids(all), nextRecommendedModule: 'm01', avgQuizScore: 91, quizResults: [{}],
      certificates: [{ id: 'c1', verification_code: 'ABC123', final_score: 91, completion_date: '2026-01-01' }],
    }))
    expect(v.phase).toBe('complete')
    expect(v.percent).toBe(100)
    expect(v.next).toBeNull()
    expect(v.certificateCode).toBe('ABC123')
  })

  it('ignores appendix and unknown ids when counting progress', () => {
    const v = deriveDashboard(base({ completedModules: ['appA', 'zzz', 'm01'] }))
    expect(v.completed).toBe(1)
  })

  it('reports a genuine 0% score only when quizzes exist', () => {
    expect(deriveDashboard(base({ quizResults: [{}], avgQuizScore: 0, completedModules: ['m01'] })).avgScore).toBe(0)
    expect(deriveDashboard(base({ quizResults: [], avgQuizScore: 0 })).avgScore).toBeNull()
    expect(deriveDashboard(base({ avgQuizScore: null })).avgScore).toBeNull()
  })

  it('derives Course 2 (Virtual CFO) locked and unlocked states accurately', () => {
    const locked = deriveDashboard(base({ completedModules: ids(10) }), 'uk-virtual-cfo')
    expect(locked.isUnlocked).toBe(false)
    expect(locked.total).toBe(29)
    expect(locked.blockingPrereq?.order).toBe(1)
    expect(locked.blockingPrereq?.nextModuleId).toBe('m11')

    const unlocked = deriveDashboard(base({ completedModules: ids(87) }), 'uk-virtual-cfo')
    expect(unlocked.isUnlocked).toBe(true)
    expect(unlocked.next?.id).toBe('f1')
  })

  it('derives Course 3 (Tax Investigations) locked until Course 2 completes', () => {
    const locked = deriveDashboard(base({ completedModules: ids(87) }), 'uk-tax-investigations')
    expect(locked.isUnlocked).toBe(false)
    expect(locked.total).toBe(20)
    expect(locked.blockingPrereq?.order).toBe(2)
    expect(locked.blockingPrereq?.nextModuleId).toBe('f1')
  })
})
