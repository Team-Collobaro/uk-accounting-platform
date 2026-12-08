import { MOUTH_REST, type HeardSound, type MouthShape } from '@/lib/lipSync'

// Lets the AI tutor present the explainer videos (module intro and each lesson section): a video
// publishes its narration state and mouth shape, the tutor's avatar speaks along with it, and the
// tutor carries on teaching afterwards. Each video has an id: the module id ("m23") for the intro,
// "m23/s02" for a section.

export const EXPLAINER_EVENTS = {
  /** A video started narrating (detail: ExplainerIdDetail); the tutor and other videos go quiet. */
  play: 'explainer:play',
  /** Video narration state changed (detail: ExplainerStateDetail). */
  state: 'explainer:state',
  /** The tutor asks a video to start presenting (detail: ExplainerIdDetail). */
  present: 'explainer:present',
  /** The tutor's play/pause buttons (detail: ExplainerControlDetail). */
  control: 'explainer:control',
  /** The tutor started talking; the video pauses. */
  tutorSpeaking: 'tutor:speaking',
  /** A user gesture unlocked browser audio; any muted-by-policy narration can start now. */
  unlockAudio: 'tutor:unlock-audio',
} as const

export interface ExplainerIdDetail {
  id: string
}

export interface ExplainerStateDetail {
  id: string
  state: 'playing' | 'paused' | 'ended' | 'stopped'
  /** The narration is audible right now (false while a clip is still loading) */
  voiced?: boolean
  scene: number
  total: number
  heading: string
}

export interface ExplainerControlDetail {
  /** Only this video; every video when omitted */
  id?: string
  action: 'play' | 'pause'
}

/** The tutor finished teaching the section; the page marks it done and opens the next one. */
export const SECTION_COMPLETE_EVENT = 'lesson:section-complete'

/** The tutor moved focus to a specific atomic teaching beat; the lesson page highlights & scrolls to it. */
export const ACTIVE_BEAT_EVENT = 'tutor:active-beat'

export interface ActiveBeatDetail {
  moduleId: string
  sectionId: string
  beatIdx: number | null
  masteredBeatIds: string[]
  phase: string
}

/** Key of a lesson section's explainer video */
export const sectionVideoId = (moduleId: string, sectionId: string) => `${moduleId}/${sectionId}`

// Mouth shape of the narration currently playing, for the tutor's lips
const mouthSources = new Map<string, () => MouthShape>()

export function setPresenterMouthSource(id: string, fn: (() => MouthShape) | null) {
  if (fn) mouthSources.set(id, fn)
  else mouthSources.delete(id)
}

export function presenterMouth(): MouthShape {
  let mouth = MOUTH_REST
  mouthSources.forEach((fn) => {
    try {
      const m = fn()
      if (m.open > mouth.open || m.press > mouth.press) mouth = m
    } catch { /* ignore a broken source */ }
  })
  return mouth
}

// The narration's sound itself, for the tutor's voice display: which clip is being heard and how far
// into it, or null while nothing a source plays can be heard
const soundSources = new Map<string, () => HeardSound | null>()

export function setPresenterSoundSource(id: string, fn: (() => HeardSound | null) | null) {
  if (fn) soundSources.set(id, fn)
  else soundSources.delete(id)
}

export function presenterSound(): HeardSound | null {
  for (const fn of soundSources.values()) {
    try {
      const sound = fn()
      if (sound) return sound
    } catch { /* ignore a broken source */ }
  }
  return null
}
