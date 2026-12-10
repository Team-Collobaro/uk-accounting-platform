import { describe, it, expect } from 'vitest'
import { deriveModuleReturnState } from './moduleReturnState'
import {
  buildClassroomTaskPrompt,
  createInitialClassroomState,
  transitionClassroomState,
} from './classroomEngine'
import type { LessonBeat } from './lessonBeats'

const SAMPLE_SECTIONS = [
  { section_id: 's01', section_title: '1.1 Overview' },
  { section_id: 's02', section_title: '1.2 Core Rules' },
  { section_id: 's03', section_title: 'Knowledge Check' },
]

const SAMPLE_BEATS: LessonBeat[] = [
  { id: 'b0', index: 0, title: 'Sole Trader Liability', kind: 'concept', content: 'Sole traders have unlimited liability.', keyFacts: ['unlimited liability'], blockCount: 1 },
  { id: 'b1', index: 1, title: 'VAT Threshold', kind: 'concept', content: 'Compulsory VAT registration threshold is £90,000.', keyFacts: ['£90,000'], blockCount: 1 },
]

describe('deriveModuleReturnState', () => {
  it('returns first_visit when a student has no prior progress on the module', () => {
    const state = deriveModuleReturnState({
      sections: SAMPLE_SECTIONS,
      sectionProgress: [],
      moduleProgress: null,
      quizResults: [],
    })
    expect(state.kind).toBe('first_visit')
    expect(state.completedSectionIds).toEqual([])
    expect(state.resumeSectionId).toBe('s01')
  })

  it('returns in_progress with exact section and beat info when resuming mid-section', () => {
    const state = deriveModuleReturnState({
      sections: SAMPLE_SECTIONS,
      sectionProgress: [
        { section_id: 's01', status: 'completed', updated_at: '2026-12-01T10:00:00Z' },
        {
          section_id: 's02',
          status: 'in_progress',
          updated_at: '2026-12-01T10:15:00Z',
          teaching_points: {
            version: 1,
            phase: 'CHECK_ANSWER',
            beatIdx: 1,
            totalBeats: 4,
            waitingForAnswer: true,
            masteredBeatIds: ['b0'],
          },
        },
      ],
      moduleProgress: { status: 'in_progress' },
      quizResults: [],
    })
    expect(state.kind).toBe('in_progress')
    expect(state.completedSectionIds).toEqual(['s01'])
    expect(state.allLessonSectionsDone).toBe(false)
    expect(state.resumeSectionId).toBe('s02')
    expect(state.resumeSectionTitle).toBe('1.2 Core Rules')
    expect(state.resumeBeatIdx).toBe(1)
    expect(state.resumeTotalBeats).toBe(4)
  })

  it('points to Knowledge Check when all lesson sections are completed', () => {
    const state = deriveModuleReturnState({
      sections: SAMPLE_SECTIONS,
      sectionProgress: [
        { section_id: 's01', status: 'completed' },
        { section_id: 's02', status: 'completed' },
      ],
      moduleProgress: null,
      quizResults: [],
    })
    expect(state.kind).toBe('in_progress')
    expect(state.allLessonSectionsDone).toBe(true)
    expect(state.resumeSectionId).toBe('s03')
  })

  it('returns failed_quiz with weak areas when latest quiz attempt scored below 70%', () => {
    const state = deriveModuleReturnState({
      sections: SAMPLE_SECTIONS,
      sectionProgress: [
        { section_id: 's01', status: 'completed' },
        { section_id: 's02', status: 'completed' },
      ],
      moduleProgress: { status: 'in_progress', quiz_score: 5 },
      quizResults: [
        {
          score: 5,
          total: 10,
          percentage: 50,
          passed: false,
          weak_areas: ['VAT registration threshold', 'Sole trader liability'],
          completed_at: '2026-12-01T11:00:00Z',
        },
      ],
    })
    expect(state.kind).toBe('failed_quiz')
    expect(state.lastQuizPercentage).toBe(50)
    expect(state.lastQuizPassed).toBe(false)
    expect(state.failedWeakAreas).toEqual(['VAT registration threshold', 'Sole trader liability'])
  })

  it('returns completed when module is passed even if an older attempt failed', () => {
    const state = deriveModuleReturnState({
      sections: SAMPLE_SECTIONS,
      sectionProgress: [{ section_id: 's01', status: 'completed' }],
      moduleProgress: { status: 'completed', quiz_score: 9 },
      quizResults: [
        { score: 9, total: 10, percentage: 90, passed: true, weak_areas: [] },
        { score: 5, total: 10, percentage: 50, passed: false, weak_areas: ['VAT'] },
      ],
    })
    expect(state.kind).toBe('completed')
    expect(state.lastQuizPassed).toBe(true)
    expect(state.lastQuizPercentage).toBe(90)
    expect(state.failedWeakAreas).toEqual([])
  })
})

describe('Classroom resume recap and weak-area review directives', () => {
  it('handles __RESUME_RECAP__ without advancing the active beat', () => {
    const saved = {
      ...createInitialClassroomState(SAMPLE_BEATS.length),
      phase: 'CHECK_ANSWER' as const,
      beatIdx: 1,
      waitingForAnswer: true,
      masteredBeatIds: ['b0'],
    }
    const tr = transitionClassroomState({
      state: saved,
      beats: SAMPLE_BEATS,
      message: '__RESUME_RECAP__',
      evaluation: null,
    })
    expect(tr.directive).toBe('resume_checkin')
    expect(tr.nextState.beatIdx).toBe(1)
    expect(tr.activeBeat?.id).toBe('b1')
    expect(tr.sectionComplete).toBe(false)

    const prompt = buildClassroomTaskPrompt({
      studentFirstName: 'Ravi',
      sectionLabel: '1.2 Core Rules',
      transition: tr,
      allBeats: SAMPLE_BEATS,
    })
    expect(prompt).toContain('WELCOME BACK RESUME RECAP')
    expect(prompt).toContain('Sole Trader Liability')
  })

  it('handles __WEAK_REVIEW__ with targeted weak topics focus', () => {
    const tr = transitionClassroomState({
      state: createInitialClassroomState(SAMPLE_BEATS.length),
      beats: SAMPLE_BEATS,
      message: '__WEAK_REVIEW__',
      evaluation: null,
    })
    expect(tr.directive).toBe('weak_area_review')
    expect(tr.nextState.phase).toBe('CHECK_ANSWER')
    expect(tr.nextState.waitingForAnswer).toBe(true)
    expect(tr.nextState.struggleCount).toBe(0)

    const prompt = buildClassroomTaskPrompt({
      studentFirstName: 'Ravi',
      sectionLabel: '1.2 Core Rules',
      transition: tr,
      allBeats: SAMPLE_BEATS,
      weakTopicsFocus: ['VAT registration threshold'],
    })
    expect(prompt).toContain('TARGETED REVISION CLINIC')
    expect(prompt).toContain('VAT registration threshold')
  })
})
