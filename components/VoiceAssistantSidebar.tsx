'use client'

import React, { useRef, useState, useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import TutorMessage from './TutorMessage'
import type { VoiceMode as TutorMode } from './VoiceRibbon'
import { Volume2, VolumeX, Mic, MicOff, Send, Pause, Play } from 'lucide-react'
import { startLocalTts, localSpeak, normaliseForSpeech, subscribeLocalTts, localTtsState, pickBrowserVoice, whenAudible } from '@/lib/localTts'
import { ACTIVE_BEAT_EVENT, EXPLAINER_EVENTS, SECTION_COMPLETE_EVENT, presenterMouth, presenterSound, type ActiveBeatDetail, type ExplainerStateDetail, type ExplainerControlDetail, type ExplainerIdDetail } from '@/lib/tutorPresenter'
import { AudioLipTrack, MOUTH_REST, TextLipSync, heardTime, startOutputClock, type HeardSound, type MouthShape } from '@/lib/lipSync'
import { apiFetch } from '@/lib/apiClient'
import { createTutorMediaGate } from '@/lib/tutorMediaGate'
import { isTauri } from '@/lib/platform'
import type { ClassroomState } from '@/lib/classroomEngine'


interface VoiceAssistantSidebarProps {
  moduleId: string
  moduleTitle?: string
  partNumber?: number
  partTitle?: string
  currentSection?: { sectionId: string; sectionTitle: string; sectionOrder: number }
  hookText?: string
  /** Explainer video ids the page shows for this section, in the order the tutor presents them */
  videos?: string[]
  /** Extra attributes for the root element (id, className, role, aria-label, key handlers). Desktop workspace only. */
  containerProps?: React.HTMLAttributes<HTMLDivElement>
  /**
   * True while the panel is hidden. Stops speech and listening and keeps replies from being spoken
   * aloud into a hidden panel. The conversation, input and any in-flight reply are left alone.
   */
  suspended?: boolean
  /** When false (e.g. while the module start countdown is running), waits before starting the tutor */
  readyToStart?: boolean
  /** Controls how Alex behaves on section entry: normal guided classroom, quiet reference/Q&A, or failed-quiz weak-area clinic */
  lessonMode?: 'teach' | 'browse' | 'review_weak'
  /** Optional missed quiz topics to focus on during weak-area review */
  weakTopicsFocus?: string[]
  /** When true on a restored mid-section session, Alex speaks a brief welcome-back recap */
  spokenResumeRecap?: boolean
  /** Incremented when the student resets a module walkthrough to re-learn from Section 1 */
  resetNonce?: number
  /** Callback when student switches out of quiet reference mode into guided teaching */
  onRequestTeachMode?: () => void
}

// none → offered (welcome + "watch with your tutor") → presenting → done
type VideoFlow = 'none' | 'offered' | 'presenting' | 'done'

// Per section ("m23/s02"), so each section's video is presented once per browser session
const videoWatchedKey = (sectionKey: string) => `explainer-watched:${sectionKey}`
const videoWatched = (sectionKey: string) => {
  try { return sessionStorage.getItem(videoWatchedKey(sectionKey)) === '1' } catch { return false }
}
const markVideoWatched = (sectionKey: string) => {
  try { sessionStorage.setItem(videoWatchedKey(sectionKey), '1') } catch { /* storage unavailable */ }
}

/** The chat API answered without any reply text; message is the server's code ('unavailable', 'busy', ...) */
class TutorUnavailable extends Error {}

// Seconds between the tutor finishing a section and the next section opening
const AUTO_ADVANCE_SECONDS = 6
// Calm classroom silence check-in delay (ms) while waiting for a student answer
const SILENCE_NUDGE_MS = 18_000
const NO_VIDEOS: string[] = []

interface Message {
  role: 'user' | 'assistant'
  content: string
}

interface BeatSummary {
  id: string
  index: number
  title: string
  kind: string
  keyFacts: string[]
}

const QUICK_REPLIES_WAITING = [
  { label: 'Give me a hint', message: 'Can you give me a hint?' },
  { label: 'Explain differently', message: 'Could you explain that another way?' },
  { label: 'Repeat question', message: 'Could you repeat the question slowly?' },
] as const

const QUICK_REPLIES_OPEN = [
  { label: "I'm ready", message: "I'm ready, let's continue." },
  { label: 'Explain simply', message: 'Could you explain that more simply?' },
  { label: 'Give an example', message: 'Could you give me an example from the course material?' },
  { label: 'Repeat that', message: 'Could you repeat the last explanation?' },
] as const

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75]

type ConvState = 'idle' | 'listening' | 'processing' | 'speaking'

function stripVisualBlocks(text: string): string {
  return text
    .replace(/\[\[(?:NEXT|STAY|DONE)\]\]/g, '')
    .replace(/\[{1,2}[A-Z]*\]{0,2}\s*$/, '')
    .replace(/:::VISUAL\n?/g, '')
    .replace(/:::(?:PILLARS|STEPS|TERMS|MCQ)[\s\S]*?:::/g, '')
    .replace(/\*\*/g, '')
    .replace(/^\s*(?:#{1,3}\s+|[-*•]\s+|\d+[.)]\s+)/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const VoiceRibbon = dynamic(() => import('./VoiceRibbon'), { ssr: false })

export default function VoiceAssistantSidebar({
  moduleId,
  moduleTitle,
  partNumber,
  partTitle,
  currentSection,
  videos = NO_VIDEOS,
  containerProps,
  suspended = false,
  readyToStart = true,
  lessonMode = 'teach',
  weakTopicsFocus,
  spokenResumeRecap = false,
  resetNonce = 0,
  onRequestTeachMode,
}: VoiceAssistantSidebarProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [videoFlow, setVideoFlowState] = useState<VideoFlow>('none')
  const [videoInfo, setVideoInfo] = useState<ExplainerStateDetail | null>(null)
  const videoFlowRef = useRef<VideoFlow>('none')
  const presentingRef = useRef(false)
  const videosRef = useRef(videos)
  videosRef.current = videos
  const queueRef = useRef<string[]>([])
  const queuePosRef = useRef(0)
  const presentedRef = useRef<string[]>([])
  const [advanceIn, setAdvanceIn] = useState<number | null>(null)
  const setVideoFlow = useCallback((f: VideoFlow) => { videoFlowRef.current = f; setVideoFlowState(f) }, [])
  const [input, setInput] = useState('')
  const [isStreaming, setIsStreaming] = useState(false)
  const [sessionId, setSessionId] = useState<string | undefined>()
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [voiceUnlocked, setVoiceUnlocked] = useState(false)
  const [audioBlocked, setAudioBlocked] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [convState, setConvState] = useState<ConvState>('idle')
  const [liveTranscript, setLiveTranscript] = useState('')
  const [voiceSupported, setVoiceSupported] = useState(true)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const [voiceHint, setVoiceHint] = useState<string | null>(null)
  const [voiceErrorPane, setVoiceErrorPane] = useState<'microphone' | 'speech' | null>(null)
  const [beats, setBeats] = useState<BeatSummary[]>([])
  const [classroomState, setClassroomState] = useState<ClassroomState | null>(null)
  const [planReadyForSection, setPlanReadyForSection] = useState<string | null>(null)
  const [resumedSession, setResumedSession] = useState(false)
  const nudgeFiredRef = useRef(false)
  const pendingResumeRecapRef = useRef(false)
  const [isSpeechPaused, setIsSpeechPaused] = useState(false)
  const [speed, setSpeed] = useState(1)
  const speedRef = useRef(1)
  const [localVoiceNote, setLocalVoiceNote] = useState('')
  useEffect(() => {
    startLocalTts()
    const update = () => {
      const { status, percent } = localTtsState()
      setLocalVoiceNote(status === 'loading' ? `Loading natural voice\u2026 ${percent}%` : '')
    }
    update()
    return subscribeLocalTts(update)
  }, [])

  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const hasStarted = useRef(false)
  const sectionIdRef = useRef<string | undefined>(currentSection?.sectionId)

  // Refs for stale-closure-free access
  const voiceUnlockedRef = useRef(false)
  const isMutedRef = useRef(false)
  const pendingTextRef = useRef('')
  const finalTranscriptRef = useRef('')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null)
  const autoRestartListeningRef = useRef(false)
  const discardTranscriptRef = useRef(false)
  const speechRunRef = useRef(0)
  const speechWatchdogRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const blockedSpeechRef = useRef<string | null>(null)
  const micActivatedRef = useRef(false)

  const gateRef = useRef(createTutorMediaGate())

  // Sentence-by-sentence speech: on-device Kokoro voice (with pre-decoded lip track), OS voice as fallback
  type PreparedClip = { url: string; track: AudioLipTrack | null }
  type SpeechItem = { text: string; run: number; audio: Promise<PreparedClip | null> }
  const speechQueueRef = useRef<SpeechItem[]>([])
  const speechPlayingRef = useRef(false)
  const speechSpokenRef = useRef(0)
  const speechEndedRef = useRef(false)
  const speechDoneRef = useRef<(() => void) | undefined>(undefined)
  const audioElRef = useRef<HTMLAudioElement | null>(null)
  const pumpRef = useRef<() => void>(() => {})
  const struggleRef = useRef(0)

  // Lip sync: each neural-voice clip is analysed before it plays; the browser voice follows the words
  const trackRef = useRef<AudioLipTrack | null>(null)
  const textSyncRef = useRef<TextLipSync | null>(null)
  const isSpeakingRef = useRef(false)
  const isPausedRef = useRef(false)

  // Lesson structure: teaching points for the current section and where the student is in the loop
  type Phase = 'PRE_NOTES' | 'EXPLAIN' | 'CONFIRM' | 'POST_NOTES' | 'WRAP'
  const pointsRef = useRef<{ titles: string[]; contents: string[] }>({ titles: [], contents: [] })
  const pointIdxRef = useRef(0)
  const phaseRef = useRef<Phase>('PRE_NOTES')

  // Keep refs in sync
  useEffect(() => { gateRef.current.setSuspended(suspended) }, [suspended])
  useEffect(() => { voiceUnlockedRef.current = voiceUnlocked }, [voiceUnlocked])
  useEffect(() => { isMutedRef.current = isMuted }, [isMuted])
  useEffect(() => { isSpeakingRef.current = isSpeaking }, [isSpeaking])
  useEffect(() => { isPausedRef.current = isSpeechPaused }, [isSpeechPaused])

  // Restore the saved tutor voice
  useEffect(() => {
    try {
      const savedSpeed = Number(localStorage.getItem('tutor-voice-speed'))
      if (SPEEDS.includes(savedSpeed)) { setSpeed(savedSpeed); speedRef.current = savedSpeed }
    } catch { /* storage unavailable */ }
  }, [])

  // Applies instantly to the clip that is playing, and to every later one
  const changeSpeed = (s: number) => {
    setSpeed(s)
    speedRef.current = s
    if (audioElRef.current) audioElRef.current.playbackRate = s
    try { localStorage.setItem('tutor-voice-speed', String(s)) } catch { /* storage unavailable */ }
  }

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages])


  // Invalidate old utterance callbacks before cancelling so they cannot reset a new turn.
  const stopSpeaking = useCallback(() => {
    speechRunRef.current += 1
    clearTimeout(speechWatchdogRef.current)
    autoRestartListeningRef.current = false
    window.speechSynthesis.cancel()
    speechQueueRef.current.forEach((i) => { i.audio.then((clip) => { if (clip?.url) URL.revokeObjectURL(clip.url) }) })
    speechQueueRef.current = []
    speechPlayingRef.current = false
    speechEndedRef.current = false
    speechDoneRef.current = undefined
    speechSpokenRef.current = 0
    trackRef.current = null
    textSyncRef.current = null
    if (audioElRef.current) {
      audioElRef.current.onended = null
      audioElRef.current.onerror = null
      audioElRef.current.pause()
      audioElRef.current = null
    }
    setIsSpeaking(false)
    setIsSpeechPaused(false)
  }, [])

  // The module video explainer and the tutor never talk over each other
  useEffect(() => {
    const onExplainerPlay = () => {
      if (!isSpeakingRef.current && speechQueueRef.current.length === 0) return
      stopSpeaking()
      setConvState((s) => (s === 'speaking' ? 'idle' : s))
    }
    window.addEventListener(EXPLAINER_EVENTS.play, onExplainerPlay)
    return () => window.removeEventListener(EXPLAINER_EVENTS.play, onExplainerPlay)
  }, [stopSpeaking])
  useEffect(() => {
    if (isSpeaking) window.dispatchEvent(new Event(EXPLAINER_EVENTS.tutorSpeaking))
  }, [isSpeaking])

  // Chrome speechSynthesis bug fix
  useEffect(() => {
    if (!isSpeaking || isSpeechPaused) return
    const interval = setInterval(() => {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.pause()
        window.speechSynthesis.resume()
      }
    }, 10000)
    return () => clearInterval(interval)
  }, [isSpeaking, isSpeechPaused])

  const fetchNeural = useCallback(async (text: string): Promise<PreparedClip | null> => {
    const url = await localSpeak(normaliseForSpeech(text))
    if (!url) return null
    // Pre-decode lip sync while earlier clips are still playing so sentences chain with zero gap
    const track = await AudioLipTrack.load(url).catch(() => null)
    return { url, track }
  }, [])

  const handleAudioBlocked = useCallback((text: string, advance: () => void) => {
    clearTimeout(speechWatchdogRef.current)
    blockedSpeechRef.current = text
    audioElRef.current = null
    setAudioBlocked(true)
    setIsSpeaking(false)
    setConvState('idle')
    advance()
  }, [])

  const speakBrowser = useCallback((text: string, run: number, done: () => void) => {
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = 0.93 * speedRef.current
    utterance.pitch = 1.0
    const preferred = pickBrowserVoice()
    if (preferred) utterance.voice = preferred
    const sync = new TextLipSync(text, utterance.rate)
    textSyncRef.current = sync
    let startedSpeaking = false
    clearTimeout(speechWatchdogRef.current)
    speechWatchdogRef.current = setTimeout(() => {
      if (!startedSpeaking && run === speechRunRef.current) {
        window.speechSynthesis.cancel()
        handleAudioBlocked(text, done)
      }
    }, 1800)
    utterance.addEventListener('boundary', (e) => { if (run === speechRunRef.current) sync.boundary(e.charIndex, e.name) })
    // The mouth starts with the sound, not when the browser first reports the utterance started
    whenAudible(utterance, () => {
      startedSpeaking = true
      clearTimeout(speechWatchdogRef.current)
      if (run !== speechRunRef.current) return
      setAudioBlocked(false)
      blockedSpeechRef.current = null
      sync.start()
      setIsSpeaking(true)
      setConvState('speaking')
      setIsSpeechPaused(false)
    })
    utterance.onend = () => {
      clearTimeout(speechWatchdogRef.current)
      if (run !== speechRunRef.current) return
      sync.finish()
      done()
    }
    utterance.onerror = (e) => {
      clearTimeout(speechWatchdogRef.current)
      if (run !== speechRunRef.current) return
      if (e.error === 'not-allowed') {
        handleAudioBlocked(text, done)
        return
      }
      done()
    }
    window.speechSynthesis.speak(utterance)
  }, [handleAudioBlocked])

  const pumpSpeech = useCallback(() => {
    if (speechPlayingRef.current) return
    const item = speechQueueRef.current[0]
    if (!item) {
      if (speechEndedRef.current) {
        const done = speechDoneRef.current
        speechDoneRef.current = undefined
        speechEndedRef.current = false
        setIsSpeaking(false)
        setIsSpeechPaused(false)
        done?.()
      }
      return
    }
    const run = item.run
    if (run !== speechRunRef.current) return
    speechPlayingRef.current = true
    const next = () => {
      if (run !== speechRunRef.current) return
      speechQueueRef.current.shift()
      speechPlayingRef.current = false
      pumpRef.current()
    }
    item.audio.then((clip) => {
      if (run !== speechRunRef.current) { if (clip?.url) URL.revokeObjectURL(clip.url); return }
      if (!clip?.url) { audioElRef.current = null; speakBrowser(item.text, run, next); return }
      const { url, track } = clip
      const el = new Audio(url)
      audioElRef.current = el
      trackRef.current = track
      textSyncRef.current = new TextLipSync(item.text)
      el.playbackRate = speedRef.current
      // 'playing' fires when sound actually starts ('play' fires before the audio is ready)
      el.onplaying = () => {
        if (run !== speechRunRef.current) return
        setAudioBlocked(false)
        blockedSpeechRef.current = null
        setIsSpeaking(true)
        setConvState('speaking')
        setIsSpeechPaused(false)
      }
      el.onended = () => { trackRef.current = null; URL.revokeObjectURL(url); next() }
      el.onerror = () => { URL.revokeObjectURL(url); if (run === speechRunRef.current) { audioElRef.current = null; speakBrowser(item.text, run, next) } }
      el.play().catch((err: unknown) => {
        URL.revokeObjectURL(url)
        if (run !== speechRunRef.current) return
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          handleAudioBlocked(item.text, next)
          return
        }
        audioElRef.current = null
        speakBrowser(item.text, run, next)
      })
    })
  }, [speakBrowser, handleAudioBlocked])
  pumpRef.current = pumpSpeech

  // Speak each sentence as soon as it has streamed in, instead of waiting for the whole reply
  const feedSpeech = useCallback((full: string, final: boolean) => {
    if (isMutedRef.current || !voiceUnlockedRef.current || gateRef.current.suspended) return
    let cut = full.length
    for (const marker of [':::', '[[']) {
      const i = full.indexOf(marker)
      if (i >= 0 && i < cut) cut = i
    }
    const text = full.slice(0, cut).replace(/\*\*/g, '').replace(/^\s*(?:#{1,3}\s+|[-*•]\s+|\d+[.)]\s+)/gm, '')
    const from = Math.min(speechSpokenRef.current, text.length)
    const rest = text.slice(from)
    let end = 0
    if (final) end = rest.length
    else {
      const re = /[.!?…]["')\]]*\s+|\n+/g
      let m: RegExpExecArray | null
      while ((m = re.exec(rest))) {
        end = m.index + m[0].length
        // Dispatch the opening sentence immediately rather than batching with sentence 2
        if (from === 0 && end >= 8) break
      }
      // If the opening sentence is long with no period yet, split cleanly on a natural clause break
      if (end === 0 && from === 0 && rest.length >= 42) {
        const clauseRe = /[;—–:]\s+/g
        const cm = clauseRe.exec(rest)
        if (cm && cm.index >= 22) end = cm.index + cm[0].length
      }
    }
    if (end === 0) return
    const chunk = rest.slice(0, end)
    const minLen = from === 0 ? 8 : 45
    if (!final && chunk.trim().length < minLen) return
    speechSpokenRef.current = from + end
    const trimmed = chunk.trim()
    if (!trimmed) return
    speechQueueRef.current.push({ text: trimmed, run: speechRunRef.current, audio: fetchNeural(trimmed) })
    pumpRef.current()
  }, [fetchNeural])

  const beginSpeech = useCallback(() => { stopSpeaking() }, [stopSpeaking])

  const endSpeech = useCallback((full: string, onDone: () => void) => {
    if (isMutedRef.current || gateRef.current.suspended) { setConvState('idle'); onDone(); return }
    if (!voiceUnlockedRef.current) { pendingTextRef.current = full; setConvState('idle'); return }
    feedSpeech(full, true)
    speechDoneRef.current = onDone
    speechEndedRef.current = true
    pumpRef.current()
  }, [feedSpeech])

  const emitActiveBeat = useCallback((state: ClassroomState | null, secId: string | undefined) => {
    if (!secId) return
    const beatIdx = !state || state.phase === 'WRAP_RECALL' || state.phase === 'COMPLETE'
      ? null
      : state.beatIdx
    window.dispatchEvent(
      new CustomEvent<ActiveBeatDetail>(ACTIVE_BEAT_EVENT, {
        detail: {
          moduleId,
          sectionId: secId,
          beatIdx,
          masteredBeatIds: state?.masteredBeatIds ?? [],
          phase: state?.phase ?? 'INTRO',
        },
      })
    )
  }, [moduleId])

  // sendMessage — stable via ref
  const sendMessageImpl = useCallback(async (message: string) => {
    if (isStreaming) return
    setIsStreaming(true)
    setConvState('processing')
    setVoiceHint(null)
    beginSpeech()

    // Media generation this reply belongs to. A close invalidates it for good, even if the panel reopens.
    const mediaToken = gateRef.current.token()
    const isAutoStart = message === '__AUTO_START__' || message === '__EXPLAINER_DONE__'
    const isSilenceCheckin = message === '__SILENCE_CHECKIN__'
    const isResumeRecap = message === '__RESUME_RECAP__'
    const isWeakReview = message === '__WEAK_REVIEW__'
    const isSystemTrigger = isAutoStart || isSilenceCheckin || isResumeRecap || isWeakReview
    if (!isSystemTrigger) {
      nudgeFiredRef.current = false
      setResumedSession(false)
      setMessages((prev) => [...prev, { role: 'user', content: message }])
    }
    setMessages((prev) => [...prev, { role: 'assistant', content: '' }])

    try {
      const body = {
        message, moduleId, sessionId, moduleTitle, partNumber, partTitle, currentSection,
        explainerIds: message === '__EXPLAINER_DONE__' ? presentedRef.current : undefined,
        weakTopicsFocus: weakTopicsFocus && weakTopicsFocus.length > 0 ? weakTopicsFocus : undefined,
      }
      let fullResponse = ''
      let streamError: string | null = null
      let serverSectionComplete = false
      const addToken = (token: string) => {
        fullResponse += token
        if (gateRef.current.replyFinished(mediaToken)) feedSpeech(fullResponse, false)
        setMessages((prev) => {
          const updated = [...prev]
          updated[updated.length - 1] = { role: 'assistant', content: fullResponse }
          return updated
        })
      }

      const res = await apiFetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (!res.ok || !res.body) throw new Error('Chat API error')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let pending = '' // an event can arrive split across two chunks
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        pending += decoder.decode(value, { stream: true })
        const lines = pending.split('\n')
        pending = lines.pop() ?? ''
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          try {
            const json = JSON.parse(line.slice(6))
            if (json.error) streamError = String(json.error)
            if (json.classroomState) {
              const nextCs = json.classroomState as ClassroomState
              setClassroomState(nextCs)
              emitActiveBeat(nextCs, currentSection?.sectionId)
            }
            if (json.sectionComplete === true) {
              serverSectionComplete = true
            }
            if (json.token) addToken(json.token)
            if (json.done && json.sessionId) setSessionId(json.sessionId)
          } catch { /* not JSON */ }
        }
      }

      // Never leave an empty bubble: no reply text means the tutor could not answer
      if (streamError || !fullResponse.trim()) throw new TutorUnavailable(streamError ?? 'empty')

      // Authoritative server sectionComplete flag (with legacy [[DONE]] fallback when no beats exist)
      const sectionDone = serverSectionComplete || (!isSystemTrigger && /\[\[DONE\]\]/.test(fullResponse))

      // Speaks and re-opens the microphone only if the panel was not closed while this reply streamed.
      gateRef.current.finishReply(mediaToken, {
        speak: (done) => endSpeech(fullResponse, done),
        idle: () => {
          setConvState('idle')
          if (sectionDone) setAdvanceIn(AUTO_ADVANCE_SECONDS)
        },
        requestListening: () => {
          if (sectionDone) setAdvanceIn(AUTO_ADVANCE_SECONDS)
          else if (micActivatedRef.current && !isSilenceCheckin) autoRestartListeningRef.current = true
        },
      })
      // Without voice there is no speech to wait for
      if (sectionDone && (!voiceUnlockedRef.current || isMutedRef.current)) setAdvanceIn(AUTO_ADVANCE_SECONDS)
    } catch (err) {
      console.error('AI Tutor error:', err)
      stopSpeaking()
      const code = err instanceof TutorUnavailable ? err.message : 'network'
      const notice = code === 'unavailable'
        ? "I'm not available right now: the AI service isn't accepting requests. You can keep reading the lesson and watching the videos, and try me again later."
        : code === 'busy'
          ? "I'm a bit busy right now. Please try again in a minute."
          : "Sorry, I couldn't connect right now. Please try again."
      setMessages((prev) => {
        const updated = [...prev]
        updated[updated.length - 1] = { role: 'assistant', content: notice }
        return updated
      })
      setConvState('idle')
    } finally {
      setIsStreaming(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId, sessionId, moduleTitle, partNumber, partTitle, currentSection, isStreaming, beginSpeech, feedSpeech, endSpeech, stopSpeaking, emitActiveBeat])

  const sendMessageRef = useRef(sendMessageImpl)
  useEffect(() => { sendMessageRef.current = sendMessageImpl }, [sendMessageImpl])

  // Start listening — skip if already active
  const isRecognitionActiveRef = useRef(false)
  const recognitionTokenRef = useRef(0)
  const startListeningFn = useCallback(() => {
    if (!gateRef.current.canActivateMedia()) return
    if (!recognitionRef.current) {
      setVoiceError('Speech recognition is unavailable in this browser. Try Chrome or type your reply below.')
      return
    }
    if (isRecognitionActiveRef.current) return  // Already running
    try {
      micActivatedRef.current = true
      setAudioBlocked(false)
      setVoiceError(null)
      setVoiceHint(null)
      setVoiceErrorPane(null)
      discardTranscriptRef.current = false
      autoRestartListeningRef.current = false
      pendingTextRef.current = ''
      stopSpeaking()
      setIsSpeaking(false)
      setIsSpeechPaused(false)
      finalTranscriptRef.current = ''
      setLiveTranscript('')
      setConvState('listening')
      isRecognitionActiveRef.current = true
      recognitionTokenRef.current = gateRef.current.token()
      recognitionRef.current.start()
    } catch (e) {
      console.error('recognition.start error:', e)
      isRecognitionActiveRef.current = false
      setVoiceError('Could not start the microphone. Check microphone access for this site and try again.')
      setConvState('idle')
    }
  }, [stopSpeaking])

  const startListeningRef = useRef(startListeningFn)
  useEffect(() => { startListeningRef.current = startListeningFn }, [startListeningFn])

  // Auto-restart listening after AI finishes
  useEffect(() => {
    if (convState === 'idle' && autoRestartListeningRef.current && voiceUnlocked) {
      autoRestartListeningRef.current = false
      gateRef.current.scheduleRestart(600, () => startListeningRef.current())
      return () => gateRef.current.cancelRestart()
    }
  }, [convState, voiceUnlocked])

  // Initialize SpeechRecognition once on mount
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
    if (!SR) { setVoiceSupported(false); return }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recognition: any = new SR()
    recognition.continuous = false
    recognition.interimResults = true
    recognition.lang = 'en-GB'

    recognition.onresult = (event: any) => gateRef.current.recognitionResult(recognitionTokenRef.current, () => {
      // Accumulate ALL recognized text — both interim and final
      // This ensures onend always has something even if isFinal never fires
      let full = ''
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript
      }
      finalTranscriptRef.current = full
      setLiveTranscript(full)
    })

    recognition.onend = () => {
      isRecognitionActiveRef.current = false
      const transcript = discardTranscriptRef.current ? '' : finalTranscriptRef.current.trim()
      finalTranscriptRef.current = ''
      setLiveTranscript('')
      const discard = discardTranscriptRef.current
      if (discard) discardTranscriptRef.current = false
      gateRef.current.recognitionEnded(recognitionTokenRef.current, { transcript, discard }, {
        submit: (text) => sendMessageRef.current(text),
        // No speech detected — go back to idle
        idle: () => setConvState('idle'),
      })
    }

    recognition.onerror = (event: any) => {
      console.error('SpeechRecognition error:', event.error)
      finalTranscriptRef.current = ''
      setLiveTranscript('')
      autoRestartListeningRef.current = false
      const desktop = isTauri()
      const errors: Record<string, string> = {
        'not-allowed': desktop
          ? 'Microphone access was blocked. Allow Microphone for UKATI in System Settings → Privacy & Security, then tap to speak again.'
          : 'Microphone access was blocked. Allow Microphone in your browser’s site settings, then tap to speak again.',
        'service-not-allowed': desktop
          ? 'Speech recognition access is unavailable for UKATI. Allow Speech Recognition in System Settings → Privacy & Security, or type your reply below.'
          : 'Speech recognition is unavailable in this browser. Check your browser’s speech & microphone settings, or type your reply below.',
        'audio-capture': 'No microphone is available. Check your input device and microphone access, then try again.',
        'network': 'Speech recognition could not connect. Check your internet connection and try again.',
        'no-speech': 'No speech was detected. Tap to speak and try again.',
        'language-not-supported': 'English speech recognition is unavailable on this device. You can type your reply below.',
      }
      if (event.error === 'no-speech') {
        setVoiceError(null)
        setVoiceErrorPane(null)
        setVoiceHint("Take your time — tap the mic or type your answer whenever you're ready.")
      } else if (event.error !== 'aborted') {
        setVoiceHint(null)
        setVoiceError(errors[event.error] ?? 'Speech recognition stopped. Tap to speak to try again.')
        setVoiceErrorPane(
          desktop && event.error === 'not-allowed'
            ? 'microphone'
            : desktop && event.error === 'service-not-allowed'
              ? 'speech'
              : null
        )
      }
      isRecognitionActiveRef.current = false
      setConvState('idle')
    }

    recognitionRef.current = recognition
    return () => {
      recognition.onresult = null
      recognition.onend = null
      recognition.onerror = null
      recognition.abort()
      recognitionRef.current = null
      isRecognitionActiveRef.current = false
      autoRestartListeningRef.current = false
      stopSpeaking()
    }
  }, [stopSpeaking]) // stable recognition instance

  const stopListening = useCallback(() => {
    // Just stop recognition, let onend handle sending the message and state changes
    if (recognitionRef.current) {
      recognitionRef.current.stop()
    }
  }, [])

  // Called from the user's tap or after the module countdown, enabling tutor speech
  const unlockAudio = useCallback(() => {
    startOutputClock()
    voiceUnlockedRef.current = true
    setVoiceUnlocked(true)
  }, [])

  // Unlocks browser audio after an autoplay block (e.g. direct page reload with no prior click)
  const resumeBlockedAudio = useCallback(() => {
    unlockAudio()
    setAudioBlocked(false)
    window.dispatchEvent(new Event(EXPLAINER_EVENTS.unlockAudio))
    const text = blockedSpeechRef.current
    blockedSpeechRef.current = null
    if (!presentingRef.current && !gateRef.current.suspended && text && !isMutedRef.current) {
      beginSpeech()
      endSpeech(text, () => setConvState('idle'))
    }
  }, [unlockAudio, beginSpeech, endSpeech])

  // If the browser blocked autoplay, unlock automatically on the user's very first interaction
  useEffect(() => {
    if (!audioBlocked) return
    const onGesture = () => resumeBlockedAudio()
    window.addEventListener('pointerdown', onGesture, { once: true, capture: true })
    window.addEventListener('keydown', onGesture, { once: true, capture: true })
    return () => {
      window.removeEventListener('pointerdown', onGesture, { capture: true })
      window.removeEventListener('keydown', onGesture, { capture: true })
    }
  }, [audioBlocked, resumeBlockedAudio])

  // Start recognition directly from the user's gesture, including permission retries.
  const unlockAndStart = useCallback(() => {
    unlockAudio()
    startListeningFn()
  }, [unlockAudio, startListeningFn])

  // ── Teaching with explainer videos: the module intro (first section) and each section's own video ──
  const sectionMatch = currentSection?.sectionTitle.match(/^(\d+\.\d+)\s+(.*)$/)
  const sectionName = sectionMatch ? `Section ${sectionMatch[1]}: ${sectionMatch[2]}` : (currentSection?.sectionTitle ?? 'This section')
  const welcomeLine = videos[0] === moduleId
    ? `Welcome to Module ${parseInt(moduleId.replace(/\D/g, ''), 10) || ''}${moduleTitle ? `: ${moduleTitle}` : ''}. `
      + `Let's start with a short video overview. I'll talk you through it, then we'll go through the details together.`
    : `${sectionName}. Let's watch a short video on it first. I'll talk you through it, then we'll work through it together.`
  const welcomeLineRef = useRef(welcomeLine)
  welcomeLineRef.current = welcomeLine
  const watchKey = `${moduleId}/${currentSection?.sectionId ?? ''}`
  const watchKeyRef = useRef(watchKey)
  watchKeyRef.current = watchKey

  const presentVideo = useCallback((id: string) => {
    setVideoFlow('presenting')
    window.dispatchEvent(new CustomEvent<ExplainerIdDetail>(EXPLAINER_EVENTS.present, { detail: { id } }))
  }, [setVideoFlow])

  // Present the videos one after another; the tutor follows up after the last one
  const presentQueue = useCallback((ids: string[]) => {
    if (!ids.length) return
    queueRef.current = ids
    queuePosRef.current = 0
    presentVideo(ids[0])
  }, [presentVideo])

  // Say the welcome line, then start the videos
  const introduceVideo = useCallback(() => {
    setVideoFlow('presenting')
    beginSpeech()
    endSpeech(welcomeLineRef.current, () => { setConvState('idle'); presentQueue(videosRef.current) })
  }, [setVideoFlow, beginSpeech, endSpeech, presentQueue])

  const offerVideo = useCallback(() => {
    setVideoFlow('offered')
    setVideoInfo(null)
    setMessages([{ role: 'assistant', content: welcomeLineRef.current }])
    // With voice on, the tutor goes straight into the video; otherwise it waits for a tap
    if (voiceUnlockedRef.current) introduceVideo()
  }, [setVideoFlow, introduceVideo])

  const watchWithTutor = () => {
    unlockAudio()
    introduceVideo()
  }

  // Any time: the tutor stops what it is saying and presents this section's video (again)
  const explainWithVideo = () => {
    const list = videosRef.current
    const id = list.find((v) => v !== moduleId) ?? list[0]
    if (!id) return
    unlockAudio()
    stopSpeaking()
    setAdvanceIn(null)
    setConvState('idle')
    presentQueue([id])
  }

  const skipVideo = () => {
    markVideoWatched(watchKeyRef.current)
    setVideoFlow('done')
    window.dispatchEvent(new CustomEvent<ExplainerControlDetail>(EXPLAINER_EVENTS.control, { detail: { action: 'pause' } }))
    stopSpeaking()
    sendMessageRef.current('__AUTO_START__')
  }

  const controlVideo = (action: ExplainerControlDetail['action']) => {
    window.dispatchEvent(new CustomEvent<ExplainerControlDetail>(EXPLAINER_EVENTS.control, { detail: { id: videoInfo?.id, action } }))
  }

  // Opens each section: the tutor presents its video(s) first, then teaches
  const startLesson = useCallback(() => {
    if (videosRef.current.length && !videoWatched(watchKeyRef.current)) offerVideo()
    else sendMessageRef.current('__AUTO_START__')
  }, [offerVideo])
  const startLessonRef = useRef(startLesson)
  startLessonRef.current = startLesson

  // Follow the videos: the hologram speaks while one narrates, and the tutor teaches on after the last
  useEffect(() => {
    const onState = (e: Event) => {
      const d = (e as CustomEvent<ExplainerStateDetail>).detail
      if (d.state === 'stopped') {
        setVideoInfo((prev) => {
          if (prev?.id !== d.id) return prev
          presentingRef.current = false
          return null
        })
        return
      }
      presentingRef.current = d.state === 'playing'
      setVideoInfo(d)
      const flow = videoFlowRef.current
      if (d.state === 'playing' && flow === 'offered') {
        // The student pressed play on a video themselves: present from that one
        setVideoFlow('presenting')
        const pos = videosRef.current.indexOf(d.id)
        queueRef.current = pos >= 0 ? videosRef.current.slice(pos) : [d.id]
        queuePosRef.current = 0
      }
      if (d.state === 'ended' && (flow === 'offered' || flow === 'presenting') && d.id === queueRef.current[queuePosRef.current]) {
        const next = queueRef.current[queuePosRef.current + 1]
        if (next) {
          queuePosRef.current += 1
          setTimeout(() => { if (videoFlowRef.current === 'presenting') presentVideo(next) }, 800)
          return
        }
        markVideoWatched(watchKeyRef.current)
        setVideoFlow('done')
        presentedRef.current = [...queueRef.current]
        sendMessageRef.current('__EXPLAINER_DONE__')
      }
    }
    window.addEventListener(EXPLAINER_EVENTS.state, onState)
    return () => window.removeEventListener(EXPLAINER_EVENTS.state, onState)
  }, [setVideoFlow, presentVideo])

  // Section finished: after a short countdown the page marks it done and opens the next one
  useEffect(() => {
    if (advanceIn === null) return
    if (advanceIn <= 0) {
      setAdvanceIn(null)
      window.dispatchEvent(new Event(SECTION_COMPLETE_EVENT))
      return
    }
    const t = setTimeout(() => setAdvanceIn((s) => (s === null ? null : s - 1)), 1000)
    return () => clearTimeout(t)
  }, [advanceIn])

  // 1. Load atomic teaching beats + restore any saved classroom session for this section (race-free)
  useEffect(() => {
    const sectionId = currentSection?.sectionId
    sectionIdRef.current = sectionId
    setPlanReadyForSection(null)
    setResumedSession(false)
    setBeats([])
    setClassroomState(null)
    pointsRef.current = { titles: [], contents: [] }
    pointIdxRef.current = 0
    phaseRef.current = 'PRE_NOTES'
    struggleRef.current = 0
    nudgeFiredRef.current = false
    pendingResumeRecapRef.current = false

    // Reset live turn state cleanly when changing sections
    autoRestartListeningRef.current = false
    discardTranscriptRef.current = true
    finalTranscriptRef.current = ''
    recognitionRef.current?.abort()
    setLiveTranscript('')
    setVoiceError(null)
    setVoiceHint(null)
    setVoiceErrorPane(null)
    setConvState('idle')
    setMessages([])
    setSessionId(undefined)
    stopSpeaking()
    setIsSpeaking(false)
    pendingTextRef.current = ''
    hasStarted.current = false
    setVideoFlow('none')
    setVideoInfo(null)
    setAdvanceIn(null)
    presentingRef.current = false
    queueRef.current = []

    if (!sectionId || !moduleId) return
    let cancelled = false
    const secKey = `${moduleId}/${sectionId}`

    apiFetch(`/api/teaching-points?moduleId=${encodeURIComponent(moduleId)}&sectionId=${encodeURIComponent(sectionId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return
        const loadedBeats: BeatSummary[] = Array.isArray(d?.beats) ? d.beats : []
        setBeats(loadedBeats)
        pointsRef.current = { titles: d?.points ?? [], contents: d?.pointContents ?? [] }

        const savedState: ClassroomState | null = d?.savedState ?? null
        const savedSession: { id: string; messages: Message[] } | null = d?.savedSession ?? null

        if (
          lessonMode !== 'review_weak' &&
          savedState &&
          savedSession &&
          savedSession.messages.length > 0 &&
          savedState.phase !== 'COMPLETE'
        ) {
          setClassroomState(savedState)
          setSessionId(savedSession.id)
          setMessages(savedSession.messages)
          setResumedSession(true)
          hasStarted.current = true
          pendingResumeRecapRef.current = true
          emitActiveBeat(savedState, sectionId)
        } else if (loadedBeats.length > 0) {
          setClassroomState({
            version: 1,
            phase: 'INTRO',
            beatIdx: 0,
            totalBeats: loadedBeats.length,
            waitingForAnswer: false,
            struggleCount: 0,
            masteredBeatIds: [],
            nudgeCount: 0,
          })
        }
        setPlanReadyForSection(secKey)
      })
      .catch(() => {
        if (!cancelled) setPlanReadyForSection(secKey)
      })

    return () => { cancelled = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moduleId, currentSection?.sectionId, resetNonce])

  // 2. Auto-start classroom ONLY after BOTH module countdown/return prompt finishes AND lesson beats/state have loaded
  useEffect(() => {
    const sectionId = currentSection?.sectionId
    const expectedKey = sectionId ? `${moduleId}/${sectionId}` : null
    if (!readyToStart || !expectedKey || planReadyForSection !== expectedKey) return
    if (lessonMode === 'browse') return

    // Speak a brief welcome-back recap when resuming an existing mid-section session
    if (pendingResumeRecapRef.current && spokenResumeRecap && lessonMode === 'teach') {
      pendingResumeRecapRef.current = false
      hasStarted.current = true
      unlockAudio()
      sendMessageRef.current('__RESUME_RECAP__')
      return
    }

    if (hasStarted.current) return
    hasStarted.current = true
    unlockAudio()
    if (lessonMode === 'review_weak') {
      sendMessageRef.current('__WEAK_REVIEW__')
    } else {
      startLessonRef.current()
    }
  }, [readyToStart, planReadyForSection, moduleId, currentSection?.sectionId, unlockAudio, lessonMode, spokenResumeRecap])

  // 3. Calm classroom waiting loop: if Alex asked a question and student is quiet for 18s, check in gently once
  useEffect(() => {
    const waiting = Boolean(classroomState?.waitingForAnswer)
    if (
      suspended ||
      lessonMode === 'browse' ||
      !waiting ||
      convState !== 'idle' ||
      isStreaming ||
      isSpeaking ||
      advanceIn !== null ||
      videoFlow === 'offered' ||
      videoFlow === 'presenting' ||
      input.trim().length > 0 ||
      messages.length === 0 ||
      nudgeFiredRef.current
    ) {
      return
    }

    const timer = setTimeout(() => {
      if (nudgeFiredRef.current || gateRef.current.suspended) return
      nudgeFiredRef.current = true
      sendMessageRef.current('__SILENCE_CHECKIN__')
    }, SILENCE_NUDGE_MS)

    return () => clearTimeout(timer)
  }, [suspended, lessonMode, classroomState?.waitingForAnswer, classroomState?.beatIdx, convState, isStreaming, isSpeaking, advanceIn, videoFlow, input, messages.length])

  // Hidden panel: stop speech and listening so nothing keeps running out of sight. Conversation state is kept.
  useEffect(() => {
    if (!suspended) return
    autoRestartListeningRef.current = false
    discardTranscriptRef.current = true
    finalTranscriptRef.current = ''
    recognitionRef.current?.abort()
    setLiveTranscript('')
    setConvState('idle')
    stopSpeaking()
  }, [suspended, stopSpeaking])

  const sendReply = (message: string) => {
    const msg = message.trim()
    if (!msg || isStreaming) return
    setInput('')
    setAdvanceIn(null) // they want to keep talking about this section
    if (videoFlowRef.current === 'offered') setVideoFlow('done') // they chose to talk instead
    stopSpeaking()
    discardTranscriptRef.current = true
    finalTranscriptRef.current = ''
    recognitionRef.current?.abort()
    setLiveTranscript('')
    sendMessageRef.current(msg)
  }

  const handleTextSend = () => sendReply(input)
  const lastMessage = messages[messages.length - 1]
  const showQuickReplies = lastMessage?.role === 'assistant' && Boolean(lastMessage.content.trim())
    && !isStreaming && convState !== 'processing'
    && videoFlow !== 'offered' && videoFlow !== 'presenting' && advanceIn === null

  const toggleMute = () => {
    const next = !isMuted
    setIsMuted(next)
    isMutedRef.current = next
    if (next) { 
      stopSpeaking()
      setIsSpeaking(false)
      setIsSpeechPaused(false)
    }
  }

  const togglePause = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (isSpeechPaused) {
      audioElRef.current?.play().catch(() => {})
      window.speechSynthesis.resume()
      textSyncRef.current?.resume()
      setIsSpeechPaused(false)
    } else {
      audioElRef.current?.pause()
      window.speechSynthesis.pause()
      textSyncRef.current?.hold()
      setIsSpeechPaused(true)
    }
  }

  const micLabel =
    convState === 'listening' ? 'Listening…' :
    convState === 'processing' ? 'Processing…' :
    convState === 'speaking' ? 'Speaking…' :
    'Tap to speak'
  void micLabel

  const canListen = convState === 'idle' && voiceUnlocked && voiceSupported

  // The avatar's mouth: from the clip's sound for the neural voice, from the words for the browser voice
  const getMouth = useCallback((): MouthShape => {
    if (presentingRef.current) return presenterMouth() // speaking the video's narration
    if (!isSpeakingRef.current || isPausedRef.current) return MOUTH_REST
    const sync = textSyncRef.current
    const el = audioElRef.current
    if (el) {
      // Between sentences, while the next clip is still being made, there is nothing to hear
      if (el.paused || el.ended) return MOUTH_REST
      if (trackRef.current) return trackRef.current.shapeAt(heardTime(el))
      return sync && el.duration ? sync.shapeAt(el.currentTime / el.duration) : MOUTH_REST
    }
    return sync ? sync.shape() : MOUTH_REST
  }, [])
  // The voice display follows the sound being heard: the clip itself for the neural voice and the
  // videos' narration; the browser voice's sound cannot be read, so it follows the lip sync
  const getSound = useCallback((): HeardSound | null => {
    if (presentingRef.current) return presenterSound()
    const el = audioElRef.current
    const track = trackRef.current
    if (!isSpeakingRef.current || isPausedRef.current || !el || !track || el.paused || el.ended) return null
    return { track, seconds: heardTime(el) }
  }, [])
  const getLevel = useCallback(() => getMouth().open, [getMouth])

  const tutorMode: TutorMode =
    (isSpeaking && !isSpeechPaused) || (videoInfo?.state === 'playing' && videoInfo.voiced) ? 'speaking'
    : convState === 'listening' ? 'listening'
    : (convState === 'processing' || isStreaming) ? 'thinking'
    : 'idle'

  const statusDotClass =
    isSpeaking ? 'is-speaking'
    : convState === 'listening' ? 'is-listening'
    : (convState === 'processing' || isStreaming) ? 'is-thinking'
    : ''

  const pillClass = [
    'tutor-pill',
    convState === 'listening' ? 'is-listening' : '',
    isSpeechPaused ? 'is-paused' : '',
  ].filter(Boolean).join(' ')

  const { className: containerClassName, style: containerStyle, ...restContainerProps } = containerProps ?? {}

  return (
    <div
      {...restContainerProps}
      className={['tutor-sidebar', containerClassName].filter(Boolean).join(' ')}
      style={{ width: '340px', ...containerStyle }}
    >

      {/* Header */}
      <div className="tutor-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className={`tutor-status-dot ${statusDotClass}`} />
          <span className="tutor-title">AI Tutor</span>
          {isStreaming && <span className="tutor-typing">typing…</span>}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            value={speed}
            onChange={(e) => changeSpeed(Number(e.target.value))}
            title="Speaking speed"
            aria-label="Speaking speed"
            className="tutor-speed-select"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>{s}x</option>
            ))}
          </select>
          {voiceUnlocked && (
            <button
              type="button"
              onClick={toggleMute}
              title={isMuted ? 'Unmute' : 'Mute'}
              aria-label={isMuted ? 'Unmute tutor' : 'Mute tutor'}
              className={`tutor-icon-btn ${isMuted ? 'is-muted' : ''}`}
            >
              {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          )}
          {!voiceSupported && (
            <span className="tutor-voice-badge">
              Voice input unavailable
            </span>
          )}
        </div>
      </div>

      {/* Animated tutor */}
      <div style={{ padding: '10px 12px 0', flexShrink: 0 }}>
        <VoiceRibbon mode={tutorMode} getSound={getSound} getLevel={getLevel} height={150} />
        {localVoiceNote && (
          <div role="status" className="tutor-note">{localVoiceNote}</div>
        )}
      </div>

      {/* Live Classroom Agenda & Beat Mastery Strip */}
      {beats.length > 0 && classroomState && (
        <div className="tutor-classroom-strip" aria-label="Lesson progress">
          <div className="tutor-classroom-strip-top">
            <span className="tutor-classroom-kicker">
              {classroomState.phase === 'COMPLETE'
                ? `ALL ${beats.length} STEPS MASTERED`
                : classroomState.phase === 'WRAP_RECALL'
                ? 'FINAL RECALL CHECK'
                : `STEP ${Math.min(classroomState.beatIdx + 1, beats.length)} OF ${beats.length}`}
            </span>
            {classroomState.phase === 'COMPLETE' ? (
              <span className="tutor-waiting-badge is-done">Mastered</span>
            ) : classroomState.waitingForAnswer && !isStreaming && !isSpeaking ? (
              <span className="tutor-waiting-badge">
                <span className="tutor-waiting-dot" />
                Waiting for answer
              </span>
            ) : resumedSession && !isStreaming && !isSpeaking ? (
              <span className="tutor-waiting-badge">Resumed</span>
            ) : null}
          </div>
          <div className="tutor-classroom-beat-title" title={beats[classroomState.beatIdx]?.title}>
            {classroomState.phase === 'WRAP_RECALL'
              ? 'Closed-book synthesis check'
              : (beats[classroomState.beatIdx]?.title ?? currentSection?.sectionTitle ?? 'Lesson')}
          </div>
          <div className="tutor-classroom-bars" role="progressbar" aria-valuenow={classroomState.masteredBeatIds.length} aria-valuemax={beats.length}>
            {beats.map((b) => {
              const isDone = classroomState.masteredBeatIds.includes(b.id)
              const isActive = classroomState.phase !== 'WRAP_RECALL' && classroomState.phase !== 'COMPLETE' && b.index === classroomState.beatIdx
              return (
                <span
                  key={b.id}
                  title={`${b.index + 1}. ${b.title}`}
                  className={`tutor-classroom-bar ${isDone ? 'is-done' : isActive ? 'is-active' : ''}`}
                />
              )
            })}
          </div>
        </div>
      )}

      {/* Video overview: offer, then what the tutor is presenting */}
      {videoFlow === 'offered' && videoInfo === null && (
        <div className="tutor-video-card">
          <div className="tutor-video-kicker" style={{ marginBottom: 8 }}>
            {videos[0] === moduleId ? 'VIDEO OVERVIEW' : 'SECTION VIDEO'} · ABOUT {videos.length > 1 ? 2 : 1} MIN
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button type="button" onClick={watchWithTutor} className="tutor-primary-btn">
              <Play size={14} fill="currentColor" /> Watch with your tutor
            </button>
            <button type="button" onClick={skipVideo} className="tutor-ghost-btn" style={{ padding: '9px 6px' }}>
              Skip
            </button>
          </div>
        </div>
      )}
      {videoInfo && videoInfo.state !== 'ended' && (videoFlow === 'offered' || videoFlow === 'presenting') && (
        <div className="tutor-video-card is-presenting">
          <button
            type="button"
            onClick={() => controlVideo(videoInfo.state === 'playing' ? 'pause' : 'play')}
            aria-label={videoInfo.state === 'playing' ? 'Pause the video' : 'Resume the video'}
            className="tutor-video-play-btn"
          >
            {videoInfo.state === 'playing' ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" style={{ marginLeft: 1 }} />}
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="tutor-video-kicker" style={{ letterSpacing: '0.12em' }}>
              {videoInfo.state === 'playing' ? 'PRESENTING' : 'PAUSED'} · {videoInfo.scene + 1}/{videoInfo.total}
            </div>
            <div style={{ fontFamily: '"Montserrat", sans-serif', fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{videoInfo.heading}</div>
          </div>
          <button type="button" onClick={skipVideo} className="tutor-ghost-btn" style={{ fontSize: 11.5 }}>
            Skip to lesson
          </button>
        </div>
      )}
      {advanceIn !== null && (
        <div role="status" className="tutor-complete-card">
          <div style={{ flex: 1, minWidth: 0, fontFamily: '"Montserrat", sans-serif' }}>
            <div className="tutor-complete-kicker">SECTION COMPLETE</div>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>Moving on in {advanceIn}s…</div>
          </div>
          <button type="button" onClick={() => setAdvanceIn(0)} className="tutor-complete-btn">
            Next now
          </button>
          <button type="button" onClick={() => setAdvanceIn(null)} className="tutor-ghost-btn" style={{ fontSize: 11.5 }}>
            Stay here
          </button>
        </div>
      )}

      {/* Audio unlock fallback: only shown if the browser blocked unmuted autoplay */}
      {audioBlocked && !isMuted && (
        <button type="button" onClick={resumeBlockedAudio} className="tutor-unlock-btn">
          <Volume2 size={14} style={{ flexShrink: 0 }} />
          <span>
            Browser paused audio — tap here to enable tutor voice
          </span>
        </button>
      )}

      {/* Unlock prompt (fallback if readyToStart is active and voice is not yet unlocked) */}
      {readyToStart && !voiceUnlocked && videoFlow !== 'offered' && (
        <button type="button" onClick={unlockAndStart} className="tutor-unlock-btn">
          <Mic size={14} style={{ flexShrink: 0 }} />
          <span>
            Tap to start voice conversation with your tutor
          </span>
        </button>
      )}

      {/* Interactive Avatar Pill */}
      {voiceUnlocked && (
        <div style={{ padding: '24px 24px 12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <button
            type="button"
            onClick={
              convState === 'speaking' ? startListeningFn :
              canListen ? startListeningFn : 
              convState === 'listening' ? stopListening : undefined
            }
            disabled={convState === 'processing' || !voiceSupported}
            className={pillClass}
            style={{
              cursor: (canListen || convState === 'listening' || convState === 'speaking') ? 'pointer' : 'default',
              opacity: convState === 'processing' ? 0.9 : 1,
            }}
          >
            {/* Icon / Animation */}
            <div style={{ display: 'flex', gap: 4, alignItems: 'center', height: 20 }}>
              {isSpeaking && !isSpeechPaused ? (
                <>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: 'dot-pulse 1.4s infinite ease-in-out both', animationDelay: '-0.32s' }} />
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: 'dot-pulse 1.4s infinite ease-in-out both', animationDelay: '-0.16s' }} />
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: 'dot-pulse 1.4s infinite ease-in-out both', animationDelay: '0s' }} />
                </>
              ) : isSpeechPaused ? (
                <Play size={16} fill="currentColor" />
              ) : convState === 'processing' ? (
                <>
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: 'dot-pulse 1.4s infinite ease-in-out both', animationDelay: '-0.32s' }} />
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: 'dot-pulse 1.4s infinite ease-in-out both', animationDelay: '-0.16s' }} />
                  <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor', animation: 'dot-pulse 1.4s infinite ease-in-out both', animationDelay: '0s' }} />
                </>
              ) : convState === 'listening' ? (
                <MicOff size={16} />
              ) : (
                <Mic size={16} />
              )}
            </div>
            
            {/* Status Text */}
            <span style={{ fontFamily: '"Montserrat", sans-serif', fontSize: 16, fontWeight: 700, letterSpacing: '-0.02em' }}>
              {isSpeaking ? 'Interrupt & speak' : convState === 'processing' ? 'Thinking' : convState === 'listening' ? 'Listening...' : !voiceSupported ? 'Voice unavailable' : 'Tap to speak'}
            </span>
          </button>
          {isSpeaking && (
            <button
              type="button"
              onClick={togglePause}
              aria-label={isSpeechPaused ? 'Resume tutor speech' : 'Pause tutor speech'}
              className="tutor-ghost-btn"
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 12px' }}
            >
              {isSpeechPaused ? <Play size={14} /> : <Pause size={14} />}
              {isSpeechPaused ? 'Resume tutor' : 'Pause tutor'}
            </button>
          )}
        </div>
      )}

      {voiceHint && !voiceError && (
        <div role="status" className="tutor-alert-info">{voiceHint}</div>
      )}

      {voiceError && (
        <div role="alert" className="tutor-alert-warn">
          <div>{voiceError}</div>
          {voiceErrorPane && typeof window !== 'undefined' && window.__UKATI_DESKTOP__?.openPrivacySettings && (
            <button
              type="button"
              onClick={() => window.__UKATI_DESKTOP__?.openPrivacySettings?.(voiceErrorPane)}
              className="tutor-ghost-btn"
              style={{ marginTop: 6, padding: '4px 10px', fontSize: 11.5 }}
            >
              Open System Settings
            </button>
          )}
        </div>
      )}

      {/* Live transcript while speaking */}
      {liveTranscript && (
        <div className="tutor-transcript">
          <span>"{liveTranscript}"</span>
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {messages.length === 0 && !isStreaming && (
          lessonMode === 'browse' && readyToStart ? (
            <div style={{ padding: '16px 12px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <p className="tutor-empty" style={{ margin: 0 }}>
                Reference mode — read at your own pace, or ask Alex any question below.
              </p>
              <button
                type="button"
                onClick={() => {
                  onRequestTeachMode?.()
                  hasStarted.current = true
                  unlockAudio()
                  startLessonRef.current()
                }}
                className="tutor-primary-btn"
                style={{ fontSize: 12, padding: '8px 14px' }}
              >
                Start guided lesson with Alex
              </button>
            </div>
          ) : (
            <p className="tutor-empty">
              {readyToStart ? 'Your AI tutor is starting up…' : 'Getting ready to study…'}
            </p>
          )
        )}
        {messages.map((msg, idx) => {
          const isLast = idx === messages.length - 1
          return (
            <div key={idx} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
              <div className={`tutor-bubble ${msg.role === 'user' ? 'tutor-bubble-user' : 'tutor-bubble-assistant'}`}>
                {msg.content === '' && isLast && isStreaming
                  ? <span style={{ opacity: 0.55 }}>thinking…</span>
                  : msg.role === 'assistant' ? <TutorMessage content={msg.content} /> : msg.content}
              </div>
            </div>
          )
        })}
      </div>

      {showQuickReplies && (
        <div role="group" aria-label="Suggested replies" style={{ padding: '8px 12px 10px', flexShrink: 0 }}>
          <span className="tutor-quick-label">Quick replies</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {videos.length > 0 && (
              <button type="button" onClick={explainWithVideo} className="tutor-chip is-featured">
                Explain with the video
              </button>
            )}
            {(classroomState?.waitingForAnswer ? QUICK_REPLIES_WAITING : QUICK_REPLIES_OPEN).map(reply => (
              <button key={reply.label} type="button" onClick={() => sendReply(reply.message)} className="tutor-chip">
                {reply.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Text input fallback */}
      <div className="tutor-input-bar">
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleTextSend() } }}
          placeholder={
            classroomState?.waitingForAnswer
              ? "Answer Alex's question…"
              : voiceUnlocked
              ? 'Or type a reply…'
              : 'Type your reply…'
          }
          disabled={isStreaming}
          className="tutor-input"
          style={{ opacity: isStreaming ? 0.6 : 1 }}
        />
        <button
          type="button"
          onClick={handleTextSend}
          disabled={isStreaming || !input.trim()}
          aria-label="Send message"
          className="tutor-send-btn"
        >
          <Send size={13} />
        </button>
      </div>

      <style>{`
        @keyframes dot-pulse {
          0%, 80%, 100% { transform: scale(0); }
          40% { transform: scale(1); }
        }
      `}</style>
    </div>
  )
}
