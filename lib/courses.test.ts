import { describe, it, expect } from 'vitest'
import {
  ALL_GRADED_MODULE_IDS,
  COURSE_1_MODULE_IDS,
  COURSE_2_MODULE_IDS,
  COURSE_3_MODULE_IDS,
  TOTAL_PLATFORM_MODULES,
  canOpenModuleFromCompletedSet,
  getCourseForCertificateTitle,
  getCourseForModule,
  getCourseProgress,
  getModuleBadgeLabel,
  getModuleCode,
  getNextModuleId,
  getNextRecommendedModuleOverall,
  getPrerequisiteCourseChain,
  getPreviousModuleId,
  isCourseCompleted,
  isCourseUnlocked,
} from './courses'
import { MODULE_ID_PATTERN, validateGeneratedQuiz } from './quiz-security'
import { getRawModule } from './courseCatalogData'
import { getSectionContent, getSectionTeachingPoints, getModuleMeta } from './courseHtml'

describe('Multi-course catalog & progression', () => {
  it('defines 87 Course 1, 29 Course 2 Virtual CFO, and 20 Course 3 Tax Investigations modules (136 total)', () => {
    expect(COURSE_1_MODULE_IDS).toHaveLength(87)
    expect(COURSE_2_MODULE_IDS).toHaveLength(29)
    expect(COURSE_3_MODULE_IDS).toHaveLength(20)
    expect(TOTAL_PLATFORM_MODULES).toBe(136)
    expect(new Set(ALL_GRADED_MODULE_IDS).size).toBe(136)
  })

  it('validates all 136 module IDs via MODULE_ID_PATTERN and rejects invalid IDs', () => {
    for (const id of ALL_GRADED_MODULE_IDS) {
      expect(MODULE_ID_PATTERN.test(id)).toBe(true)
    }
    for (const invalid of ['m00', 'm88', 'f0', 'f9', 'a0', 'a21', 'a3b', 'b0', 'b21', 'b01', 'appA', 'x1', '']) {
      expect(MODULE_ID_PATTERN.test(invalid)).toBe(false)
    }
  })

  it('keeps Courses 1, 2, and 3 as separate courses with clean internal ordering including a3a', () => {
    expect(getPreviousModuleId('m01')).toBeNull()
    expect(getNextModuleId('m87')).toBeNull()
    expect(getPreviousModuleId('f1')).toBeNull()
    expect(getNextModuleId('f8')).toBe('a1')
    expect(getPreviousModuleId('a1')).toBe('f8')
    expect(getNextModuleId('a2')).toBe('a3a')
    expect(getPreviousModuleId('a3a')).toBe('a2')
    expect(getNextModuleId('a3a')).toBe('a3')
    expect(getPreviousModuleId('a3')).toBe('a3a')
    expect(getNextModuleId('a20')).toBeNull()
    expect(getPreviousModuleId('b1')).toBeNull()
    expect(getNextModuleId('b1')).toBe('b2')
    expect(getPreviousModuleId('b20')).toBe('b19')
    expect(getNextModuleId('b20')).toBeNull()
  })

  it('formats module codes and badge labels cleanly across all 3 courses', () => {
    expect(getModuleCode('m01')).toBe('M01')
    expect(getModuleCode('f1')).toBe('F1')
    expect(getModuleCode('a3a')).toBe('A3a')
    expect(getModuleCode('a20')).toBe('A20')
    expect(getModuleCode('b1')).toBe('B1')
    expect(getModuleCode('b20')).toBe('B20')
    expect(getModuleBadgeLabel('b1')).toBe('Track B · B1')
    expect(getModuleBadgeLabel('b20')).toBe('Track B · B20')
  })

  it('locks Course 2 until Course 1 is complete, and locks Course 3 until BOTH Course 1 and Course 2 are complete', () => {
    expect(getPrerequisiteCourseChain('uk-accounting').map((c) => c.id)).toEqual([])
    expect(getPrerequisiteCourseChain('uk-virtual-cfo').map((c) => c.id)).toEqual(['uk-accounting'])
    expect(getPrerequisiteCourseChain('uk-tax-investigations').map((c) => c.id)).toEqual(['uk-accounting', 'uk-virtual-cfo'])

    expect(isCourseUnlocked('uk-accounting', [])).toBe(true)
    expect(isCourseUnlocked('uk-virtual-cfo', [])).toBe(false)
    expect(isCourseUnlocked('uk-tax-investigations', [])).toBe(false)
    expect(canOpenModuleFromCompletedSet('m01', [])).toBe(true)
    expect(canOpenModuleFromCompletedSet('f1', [])).toBe(false)
    expect(canOpenModuleFromCompletedSet('b1', [])).toBe(false)

    // Missing one module in Course 1 keeps both Course 2 and Course 3 locked
    const missingOne = COURSE_1_MODULE_IDS.filter((id) => id !== 'm42')
    expect(isCourseCompleted('uk-accounting', missingOne)).toBe(false)
    expect(isCourseUnlocked('uk-virtual-cfo', missingOne)).toBe(false)
    expect(isCourseUnlocked('uk-tax-investigations', missingOne)).toBe(false)
    expect(canOpenModuleFromCompletedSet('f1', missingOne)).toBe(false)
    expect(canOpenModuleFromCompletedSet('b1', missingOne)).toBe(false)

    // Even if Course 2 were somehow completed without Course 1, Course 3 stays locked
    expect(isCourseUnlocked('uk-tax-investigations', COURSE_2_MODULE_IDS)).toBe(false)
    expect(canOpenModuleFromCompletedSet('b1', COURSE_2_MODULE_IDS)).toBe(false)

    // Completing all 87 unlocks f1, while Course 3 remains locked
    expect(isCourseCompleted('uk-accounting', COURSE_1_MODULE_IDS)).toBe(true)
    expect(isCourseUnlocked('uk-virtual-cfo', COURSE_1_MODULE_IDS)).toBe(true)
    expect(isCourseUnlocked('uk-tax-investigations', COURSE_1_MODULE_IDS)).toBe(false)
    expect(canOpenModuleFromCompletedSet('f1', COURSE_1_MODULE_IDS)).toBe(true)
    expect(canOpenModuleFromCompletedSet('f2', COURSE_1_MODULE_IDS)).toBe(false)
    expect(canOpenModuleFromCompletedSet('b1', COURSE_1_MODULE_IDS)).toBe(false)
    expect(getNextRecommendedModuleOverall(COURSE_1_MODULE_IDS)).toBe('f1')

    // Sequential progression inside Course 2 including a2 -> a3a -> a3
    const throughA2 = [...COURSE_1_MODULE_IDS, 'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'a1', 'a2']
    expect(canOpenModuleFromCompletedSet('a3a', throughA2)).toBe(true)
    expect(canOpenModuleFromCompletedSet('a3', throughA2)).toBe(false)
    expect(canOpenModuleFromCompletedSet('a3', [...throughA2, 'a3a'])).toBe(true)

    const c2Prog = getCourseProgress('uk-virtual-cfo', [...throughA2, 'a3a'])
    expect(c2Prog.completedCount).toBe(11)
    expect(c2Prog.totalCount).toBe(29)
    expect(c2Prog.nextRecommendedModule).toBe('a3')

    // Completing BOTH Course 1 and Course 2 unlocks Course 3 (b1 only, b2 locked until b1 done)
    const c1AndC2 = [...COURSE_1_MODULE_IDS, ...COURSE_2_MODULE_IDS]
    expect(isCourseCompleted('uk-virtual-cfo', c1AndC2)).toBe(true)
    expect(isCourseUnlocked('uk-tax-investigations', c1AndC2)).toBe(true)
    expect(canOpenModuleFromCompletedSet('b1', c1AndC2)).toBe(true)
    expect(canOpenModuleFromCompletedSet('b2', c1AndC2)).toBe(false)
    expect(getNextRecommendedModuleOverall(c1AndC2)).toBe('b1')

    const c3Prog = getCourseProgress('uk-tax-investigations', [...c1AndC2, 'b1', 'b2', 'b3'])
    expect(c3Prog.completedCount).toBe(3)
    expect(c3Prog.totalCount).toBe(20)
    expect(c3Prog.nextRecommendedModule).toBe('b4')
    expect(canOpenModuleFromCompletedSet('b4', [...c1AndC2, 'b1', 'b2', 'b3'])).toBe(true)
    expect(canOpenModuleFromCompletedSet('b5', [...c1AndC2, 'b1', 'b2', 'b3'])).toBe(false)
  })

  it('loads all 29 Virtual CFO modules with valid quizzes, sections, and 5-scene animations', () => {
    const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
    for (const id of COURSE_2_MODULE_IDS) {
      const mod = getRawModule(id)
      expect(mod, `Missing raw module ${id}`).toBeDefined()
      expect(mod!.courseId).toBe('uk-virtual-cfo')
      expect(getCourseForModule(id)?.id).toBe('uk-virtual-cfo')
      expect(mod!.sections.length).toBeGreaterThanOrEqual(4)
      expect(mod!.sections[mod!.sections.length - 1].title).toBe('Knowledge Check')
      expect(mod!.animHtml?.length).toBeGreaterThan(200)
      expect(mod!.animScenes?.length).toBe(5)
      expect(mod!.quiz?.length).toBeGreaterThanOrEqual(4)

      // Validate every curated MCQ through quiz-security validator
      const candidates = mod!.quiz!.map((q, idx) => {
        const opts = q.options.map((o, oi) => `${LETTERS[oi]}. ${typeof o === 'string' ? o : (o.text ?? '')}`)
        const cIdx = q.correctIndex ?? 0
        return {
          id: `q${idx + 1}`,
          question: q.question,
          options: opts,
          correct: LETTERS[cIdx],
          explanation: q.feedback || 'Correct',
          topic: mod!.title,
        }
      })
      const validated = validateGeneratedQuiz(candidates, candidates.length)
      expect(validated).toHaveLength(mod!.quiz!.length)
    }
  })

  it('loads all 20 Tax Investigations modules with valid quizzes (114 MCQs), sections, and 5-scene animations', () => {
    const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']
    let totalQuestions = 0
    for (const id of COURSE_3_MODULE_IDS) {
      const mod = getRawModule(id)
      expect(mod, `Missing raw module ${id}`).toBeDefined()
      expect(mod!.courseId).toBe('uk-tax-investigations')
      expect(getCourseForModule(id)?.id).toBe('uk-tax-investigations')
      expect(mod!.sections.length).toBeGreaterThanOrEqual(4)
      expect(mod!.sections[mod!.sections.length - 1].title).toBe('Knowledge Check')
      expect(mod!.animHtml?.length).toBeGreaterThan(200)
      expect(mod!.animScenes?.length).toBe(5)
      expect(mod!.quiz?.length).toBeGreaterThanOrEqual(5)
      totalQuestions += mod!.quiz!.length

      const candidates = mod!.quiz!.map((q, idx) => {
        const opts = q.options.map((o, oi) => `${LETTERS[oi]}. ${typeof o === 'string' ? o : (o.text ?? '')}`)
        const cIdx = q.correctIndex ?? 0
        return {
          id: `q${idx + 1}`,
          question: q.question,
          options: opts,
          correct: LETTERS[cIdx],
          explanation: q.feedback || 'Correct',
          topic: mod!.title,
        }
      })
      const validated = validateGeneratedQuiz(candidates, candidates.length)
      expect(validated).toHaveLength(mod!.quiz!.length)
    }
    expect(totalQuestions).toBe(114)
  })

  it('extracts Virtual CFO and Tax Investigations HTML metadata, section content, and teaching points', () => {
    for (const id of ['f1', 'a3a', 'a12', 'a20']) {
      const meta = getModuleMeta(id)
      expect(meta?.course_id).toBe('uk-virtual-cfo')
      const content = getSectionContent(id, 's01')
      expect(content.length).toBeGreaterThan(80)
      const points = getSectionTeachingPoints(id, 's01')
      expect(points.length).toBeGreaterThanOrEqual(1)
    }
    for (const id of ['b1', 'b3', 'b10', 'b20']) {
      const meta = getModuleMeta(id)
      expect(meta?.course_id).toBe('uk-tax-investigations')
      const content = getSectionContent(id, 's01')
      expect(content.length).toBeGreaterThan(80)
      const points = getSectionTeachingPoints(id, 's01')
      expect(points.length).toBeGreaterThanOrEqual(1)
    }
  })

  it('maps certificate titles to their respective courses', () => {
    expect(getCourseForCertificateTitle('UK Bookkeeping, Accounting & Taxation').id).toBe('uk-accounting')
    expect(getCourseForCertificateTitle('Advanced UK Accountancy — Track A · Virtual CFO / Fractional FD').id).toBe('uk-virtual-cfo')
    expect(getCourseForCertificateTitle('Advanced UK Accountancy — Track B · Tax Investigations & Disputes').id).toBe('uk-tax-investigations')
  })
})
