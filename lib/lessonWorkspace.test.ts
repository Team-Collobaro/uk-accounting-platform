import { describe, it, expect, vi } from 'vitest'
import {
  tutorLayoutFor, resolveTutorOpen, parseTutorChoice, serializeTutorChoice, resetLessonScroll,
  TUTOR_DOCK_MIN_WIDTH, TUTOR_PANEL_WIDTH, MIN_LESSON_COLUMN_WIDTH,
} from './lessonWorkspace'

describe('tutorLayoutFor: decided from the measured lesson row, not the window', () => {
  // The row is the window minus the 252px navigation sidebar: a 1100px window leaves 848, a 1440px one 1188.
  it('uses a drawer at the 1100px window (848px row) and docks at the 1440px window (1188px row)', () => {
    expect(tutorLayoutFor(1100 - 252)).toBe('drawer')
    expect(tutorLayoutFor(1440 - 252)).toBe('docked')
  })
  it('switches exactly where the lesson keeps its minimum readable column beside the panel', () => {
    expect(TUTOR_DOCK_MIN_WIDTH).toBe(TUTOR_PANEL_WIDTH + MIN_LESSON_COLUMN_WIDTH)
    expect(tutorLayoutFor(TUTOR_DOCK_MIN_WIDTH - 1)).toBe('drawer')
    expect(tutorLayoutFor(TUTOR_DOCK_MIN_WIDTH)).toBe('docked')
  })
  it('never docks on an unusable measurement', () => {
    for (const bad of [0, -1, NaN, Infinity * 0]) expect(tutorLayoutFor(bad)).toBe('drawer')
  })
})

describe('resolveTutorOpen: an explicit choice beats the default', () => {
  it('defaults to open when docked and closed as a drawer', () => {
    expect(resolveTutorOpen(null, 'docked')).toBe(true)
    expect(resolveTutorOpen(null, 'drawer')).toBe(false)
  })
  it('keeps the student\'s choice across layout changes', () => {
    expect(resolveTutorOpen(false, 'docked')).toBe(false)
    expect(resolveTutorOpen(true, 'drawer')).toBe(true)
  })
})

describe('remembered choice', () => {
  it('round-trips and treats anything unrecognised as no choice', () => {
    expect(parseTutorChoice(serializeTutorChoice(true))).toBe(true)
    expect(parseTutorChoice(serializeTutorChoice(false))).toBe(false)
    for (const junk of [null, undefined, '', 'true', 'OPEN', '1']) expect(parseTutorChoice(junk)).toBeNull()
  })
})

describe('resetLessonScroll: scroll the element that actually scrolls', () => {
  const spies = () => ({ lessonScroll: { scrollTo: vi.fn() }, main: { scrollTo: vi.fn() }, win: { scrollTo: vi.fn() } })

  it('desktop: resets the lesson column and the shell main, and leaves the window alone', () => {
    const s = spies()
    resetLessonScroll({ desktop: true, ...s })
    expect(s.lessonScroll.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0 })
    expect(s.main.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0 })
    expect(s.win.scrollTo).not.toHaveBeenCalled()
  })
  it('browser: keeps scrolling the window and touches no element', () => {
    const s = spies()
    resetLessonScroll({ desktop: false, ...s })
    expect(s.win.scrollTo).toHaveBeenCalledWith(0, 0)
    expect(s.lessonScroll.scrollTo).not.toHaveBeenCalled()
    expect(s.main.scrollTo).not.toHaveBeenCalled()
  })
  it('desktop: tolerates a missing element (lesson still loading)', () => {
    const win = { scrollTo: vi.fn() }
    expect(() => resetLessonScroll({ desktop: true, lessonScroll: null, main: null, win })).not.toThrow()
    expect(win.scrollTo).not.toHaveBeenCalled()
  })
})
