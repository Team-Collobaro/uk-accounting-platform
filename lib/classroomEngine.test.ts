import { describe, it, expect } from 'vitest'
import { decomposeSectionHtml, getSectionLessonPlan } from './lessonBeats'
import {
  buildClassroomTaskPrompt,
  classifyFastIntent,
  createInitialClassroomState,
  parseSavedClassroomState,
  transitionClassroomState,
} from './classroomEngine'

describe('Lesson Beat Decomposer (100% HTML coverage + whiteboard anchors)', () => {
  it('breaks large Course 1 sections (m01/s02) into atomic beats with data-beat-idx anchors', () => {
    const plan = getSectionLessonPlan('m01', 's02')
    expect(plan.beats.length).toBeGreaterThanOrEqual(6)
    expect(plan.annotatedHtml).toContain('data-beat-idx="0"')
    expect(plan.annotatedHtml).toContain(`data-beat-idx="${plan.beats.length - 1}"`)

    const allFacts = plan.beats.flatMap((b) => b.keyFacts)
    expect(allFacts.some((f) => /CT600/i.test(f))).toBe(true)
    expect(allFacts.some((f) => /CTA 2009/i.test(f))).toBe(true)
  })

  it('decomposes Course 2 (Virtual CFO) and Course 3 (Tax Investigations) sections cleanly', () => {
    const c2 = getSectionLessonPlan('a5', 's02')
    expect(c2.beats.length).toBeGreaterThanOrEqual(3)
    expect(c2.beats.some((b) => b.kind === 'table')).toBe(true)
    expect(c2.beats.some((b) => b.kind === 'example')).toBe(true)

    const c3 = getSectionLessonPlan('b1', 's01')
    expect(c3.beats.length).toBeGreaterThanOrEqual(3)
    expect(c3.beats.some((b) => b.kind === 'callout')).toBe(true)
    expect(c3.annotatedHtml).toContain('data-beat-idx="0"')
  })

  it('never drops teaching blocks when decomposing rich HTML', () => {
    const html = `
      <p><strong>Rule 1</strong>: A timely SA return has a 12-month enquiry window under TMA 1970 s.9A.</p>
      <div class="callout warn"><span class="label">Deadline Trap</span><p>Late returns extend the window to the next quarter day.</p></div>
      <div class="example-box"><span class="ex-tag">Worked Example</span><p>Filed 10 October 2024 → deadline 10 October 2025 (£0 penalty).</p></div>
    `
    const plan = decomposeSectionHtml('1.1 Enquiry Windows', html)
    expect(plan.beats).toHaveLength(3)
    expect(plan.beats.map((b) => b.kind)).toEqual(['concept', 'callout', 'example'])
    expect(plan.beats[0].keyFacts.some((f) => /TMA 1970/i.test(f))).toBe(true)
    expect(plan.beats[2].keyFacts.some((f) => /£0/.test(f))).toBe(true)
  })
})

describe('Classroom State Machine & Hard Answer Gate', () => {
  const sampleBeats = [
    { id: 'b0', index: 0, title: 'Enquiry Window', kind: 'concept' as const, content: 'HMRC has 12 months under TMA 1970 s.9A.', keyFacts: ['12 months', 'TMA 1970'], blockCount: 1 },
    { id: 'b1', index: 1, title: 'Late Returns', kind: 'callout' as const, content: 'Late returns extend the window to the next quarter day.', keyFacts: ['quarter day'], blockCount: 1 },
  ]

  it('fast-classifies skip attempts, hints, repeats, and confusion without dropping genuine answers', () => {
    expect(classifyFastIntent('continue', true)?.intent).toBe('skip_attempt')
    expect(classifyFastIntent('I understand. I am ready, please continue.', true)?.intent).toBe('skip_attempt')
    expect(classifyFastIntent('Can you give me a hint?', true)?.intent).toBe('hint_request')
    expect(classifyFastIntent('Repeat that slowly', true)?.intent).toBe('repeat')
    expect(classifyFastIntent("I'm stuck, explain differently", true)?.intent).toBe('confused')
    expect(classifyFastIntent('10 October 2025', true)).toBeNull()
    expect(classifyFastIntent('Wait, does that apply to CT600 too?', true)).toBeNull()
  })

  it('opens class on Beat 0 waiting for an answer and blocks skip attempts', () => {
    const initial = createInitialClassroomState(sampleBeats.length)
    const open = transitionClassroomState({
      state: initial,
      beats: sampleBeats,
      message: '__AUTO_START__',
      evaluation: null,
    })
    expect(open.directive).toBe('open_class')
    expect(open.nextState.beatIdx).toBe(0)
    expect(open.nextState.waitingForAnswer).toBe(true)
    expect(open.sectionComplete).toBe(false)

    // Trying to skip ("ok" / "continue") MUST NOT advance beatIdx
    const skip = transitionClassroomState({
      state: open.nextState,
      beats: sampleBeats,
      message: 'continue',
      evaluation: classifyFastIntent('continue', true),
    })
    expect(skip.directive).toBe('nudge_to_try')
    expect(skip.nextState.beatIdx).toBe(0)
    expect(skip.nextState.waitingForAnswer).toBe(true)
    expect(skip.nextState.masteredBeatIds).toEqual([])
  })

  it('answers student questions mid-beat and handles silence check-ins without losing place', () => {
    const state = {
      ...createInitialClassroomState(sampleBeats.length),
      phase: 'CHECK_ANSWER' as const,
      beatIdx: 0,
      waitingForAnswer: true,
    }

    const q = transitionClassroomState({
      state,
      beats: sampleBeats,
      message: 'Wait, what is a quarter day?',
      evaluation: {
        intent: 'question',
        understood: false,
        attempted: false,
        whatStudentDid: 'Asked what a quarter day means.',
        missingConcept: null,
      },
    })
    expect(q.directive).toBe('answer_student_question')
    expect(q.nextState.beatIdx).toBe(0)
    expect(q.nextState.waitingForAnswer).toBe(true)

    const silence = transitionClassroomState({
      state: q.nextState,
      beats: sampleBeats,
      message: '__SILENCE_CHECKIN__',
      evaluation: null,
    })
    expect(silence.directive).toBe('silence_checkin')
    expect(silence.nextState.beatIdx).toBe(0)
    expect(silence.nextState.nudgeCount).toBe(1)
  })

  it('escalates scaffolding across 1st, 2nd, and 3rd consecutive misses before advancing on mastery', () => {
    let st = {
      ...createInitialClassroomState(sampleBeats.length),
      phase: 'CHECK_ANSWER' as const,
      beatIdx: 0,
      waitingForAnswer: true,
    }

    const wrongEval = {
      intent: 'answer' as const,
      understood: false,
      attempted: true,
      whatStudentDid: 'Said 6 months instead of 12 months.',
      missingConcept: '12 months',
    }

    const m1 = transitionClassroomState({ state: st, beats: sampleBeats, message: '6 months', evaluation: wrongEval })
    expect(m1.directive).toBe('hint_and_retry')
    expect(m1.nextState.struggleCount).toBe(1)
    expect(m1.nextState.beatIdx).toBe(0)

    const m2 = transitionClassroomState({ state: m1.nextState, beats: sampleBeats, message: '9 months', evaluation: wrongEval })
    expect(m2.directive).toBe('reexplain_analogy')
    expect(m2.nextState.struggleCount).toBe(2)

    const m3 = transitionClassroomState({ state: m2.nextState, beats: sampleBeats, message: '24 months', evaluation: wrongEval })
    expect(m3.directive).toBe('worked_walkthrough')
    expect(m3.nextState.struggleCount).toBe(3)

    // Correct answer masters b0, resets struggleCount, and advances to b1
    const passB0 = transitionClassroomState({
      state: m3.nextState,
      beats: sampleBeats,
      message: '12 months from filing date',
      evaluation: {
        intent: 'answer',
        understood: true,
        attempted: true,
        whatStudentDid: 'Correctly stated 12 months from filing.',
        missingConcept: null,
      },
    })
    expect(passB0.directive).toBe('praise_and_next_beat')
    expect(passB0.nextState.beatIdx).toBe(1)
    expect(passB0.nextState.struggleCount).toBe(0)
    expect(passB0.nextState.masteredBeatIds).toEqual(['b0'])
    expect(passB0.activeBeat?.id).toBe('b1')

    // Correct answer on final beat enters WRAP_RECALL
    const passB1 = transitionClassroomState({
      state: passB0.nextState,
      beats: sampleBeats,
      message: 'It extends to the next quarter day after 12 months',
      evaluation: {
        intent: 'answer',
        understood: true,
        attempted: true,
        whatStudentDid: 'Correctly explained quarter-day extension.',
        missingConcept: null,
      },
    })
    expect(passB1.directive).toBe('praise_and_wrap_recall')
    expect(passB1.nextState.phase).toBe('WRAP_RECALL')
    expect(passB1.nextState.masteredBeatIds).toEqual(['b0', 'b1'])
    expect(passB1.sectionComplete).toBe(false)

    // Passing WRAP_RECALL completes the section
    const done = transitionClassroomState({
      state: passB1.nextState,
      beats: sampleBeats,
      message: '12 months for timely, next quarter day for late returns',
      evaluation: {
        intent: 'answer',
        understood: true,
        attempted: true,
        whatStudentDid: 'Synthesised both rules accurately.',
        missingConcept: null,
      },
    })
    expect(done.directive).toBe('complete_section')
    expect(done.nextState.phase).toBe('COMPLETE')
    expect(done.nextState.waitingForAnswer).toBe(false)
    expect(done.sectionComplete).toBe(true)

    const prompt = buildClassroomTaskPrompt({
      studentFirstName: 'Ravi',
      sectionLabel: '1.1 Enquiry Windows',
      transition: passB0,
      allBeats: sampleBeats,
    })
    expect(prompt).toContain('Step 2 of 2')
    expect(prompt).toContain('Late Returns')
  })

  it('safely restores persisted ClassroomState JSONB and clamps beatIdx', () => {
    const saved = parseSavedClassroomState(
      {
        version: 1,
        phase: 'CHECK_ANSWER',
        beatIdx: 99,
        totalBeats: 2,
        waitingForAnswer: true,
        struggleCount: 1,
        masteredBeatIds: ['b0'],
        nudgeCount: 0,
        sessionId: 'sess-123',
      },
      2
    )
    expect(saved?.beatIdx).toBe(1)
    expect(saved?.sessionId).toBe('sess-123')
    expect(parseSavedClassroomState({ invalid: true }, 2)).toBeNull()
  })
})
