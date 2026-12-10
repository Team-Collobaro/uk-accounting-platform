import { useCallback, useEffect, useState } from 'react'
import {
  TUTOR_CHOICE_KEY, parseTutorChoice, resolveTutorOpen, serializeTutorChoice, tutorLayoutFor, type TutorLayout,
} from './lessonWorkspace'

/**
 * Open/closed state and layout for the desktop AI tutor panel.
 *
 * The layout comes from the measured width of the lesson row (what is left beside the navigation
 * sidebar). A user's choice is remembered for the session so it survives module-to-module navigation.
 * Nothing here touches the tutor itself: the panel is only shown or hidden, never mounted or unmounted.
 *
 * Until the first measurement the panel is reported hidden as a drawer, so a docked panel never flashes
 * in and then jumps.
 */
export function useTutorPanel(rowEl: HTMLElement | null, enabled: boolean) {
  const [width, setWidth] = useState<number | null>(null)
  const [choice, setChoice] = useState<boolean | null>(null)

  useEffect(() => {
    if (!enabled) return
    try { setChoice(parseTutorChoice(sessionStorage.getItem(TUTOR_CHOICE_KEY))) } catch { /* storage unavailable */ }
  }, [enabled])

  useEffect(() => {
    if (!enabled || !rowEl) return
    setWidth(rowEl.getBoundingClientRect().width)
    const observer = new ResizeObserver(entries => {
      const entry = entries[entries.length - 1]
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(rowEl)
    return () => observer.disconnect()
  }, [enabled, rowEl])

  const layout: TutorLayout = width === null ? 'drawer' : tutorLayoutFor(width)
  const open = width === null ? false : resolveTutorOpen(choice, layout)

  const setOpen = useCallback((next: boolean) => {
    setChoice(next)
    try { sessionStorage.setItem(TUTOR_CHOICE_KEY, serializeTutorChoice(next)) } catch { /* storage unavailable */ }
  }, [])

  return { layout, open, setOpen, measured: width !== null }
}
