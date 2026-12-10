/**
 * Desktop lesson workspace helpers: tutor panel layout decision, remembered choice, and which
 * element to scroll when lesson navigation moves to a new section. Pure so they can be tested.
 */

/** Width of the tutor panel. Kept in sync with --lesson-tutor-w in desktop-lesson.css. */
export const TUTOR_PANEL_WIDTH = 340
/** Narrowest lesson column that still reads comfortably next to the tutor. */
export const MIN_LESSON_COLUMN_WIDTH = 760
/** Lesson-row width from which the tutor can sit beside the lesson instead of over it. */
export const TUTOR_DOCK_MIN_WIDTH = TUTOR_PANEL_WIDTH + MIN_LESSON_COLUMN_WIDTH

export type TutorLayout = 'docked' | 'drawer'

/**
 * `rowWidth` is the measured width of the lesson row, i.e. what is left after the navigation
 * sidebar. A viewport media query cannot know that, which is why this takes a measurement.
 */
export function tutorLayoutFor(rowWidth: number): TutorLayout {
  return Number.isFinite(rowWidth) && rowWidth >= TUTOR_DOCK_MIN_WIDTH ? 'docked' : 'drawer'
}

/** An explicit user choice wins; otherwise the panel is open when docked and closed as a drawer. */
export function resolveTutorOpen(choice: boolean | null, layout: TutorLayout): boolean {
  return choice ?? layout === 'docked'
}

export const TUTOR_CHOICE_KEY = 'uk-lesson-tutor-open'

export function parseTutorChoice(raw: string | null | undefined): boolean | null {
  if (raw === 'open') return true
  if (raw === 'closed') return false
  return null
}

export function serializeTutorChoice(open: boolean): 'open' | 'closed' {
  return open ? 'open' : 'closed'
}

interface Scrollable { scrollTo(options: { top: number; left: number }): void }

/**
 * Moves a lesson to the top after section navigation.
 *
 * On the desktop shell the lesson scrolls inside its own column (and the shell's main element), so
 * `window.scrollTo` moves nothing. The browser keeps its existing behaviour: scroll the window.
 */
export function resetLessonScroll(args: {
  desktop: boolean
  lessonScroll: Scrollable | null
  main: Scrollable | null
  win: { scrollTo(x: number, y: number): void }
}): void {
  const { desktop, lessonScroll, main, win } = args
  if (!desktop) {
    win.scrollTo(0, 0)
    return
  }
  lessonScroll?.scrollTo({ top: 0, left: 0 })
  main?.scrollTo({ top: 0, left: 0 })
}
