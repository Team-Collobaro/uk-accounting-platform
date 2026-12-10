'use client'

import React, { useState, useEffect } from 'react'
import Image from 'next/image'
import { useParams, useRouter } from 'next/navigation'

interface SectionMeta {
  section_id: string
  section_title: string
  section_order: number
  aiPractice?: any
  explainer?: ExplainerScene[] | null
}

interface ModuleData {
  courseId?: string
  courseTitle?: string
  partBadge?: string
  partNumber?: number
  partTitle?: string
  module_title: string
  meta: string
  learningObjHtml: string
  hookHtml?: string
  hookText?: string
  animHtml?: string
  animPrefix?: string | null
  animScenes?: AnimSceneSpec[] | null
  explainer?: ExplainerScene[] | null
  sections: SectionMeta[]
  returnState?: ModuleReturnState
}

interface CourseLockInfo {
  requiredCourseId?: string
  requiredCourseTitle: string
  nextRequiredModule: string
}

interface MobileIncident {
  message: string
  severity: string
}

interface ProctorIncident {
  message: string
  severity: string
}

import { motion, AnimatePresence } from 'framer-motion'
import { Smartphone, QrCode, Download } from 'lucide-react'
import DOMPurify from 'dompurify'
import AiZone from '@/components/AiZone'
import AntiCheatWrapper, { SecurityIncidentItem } from '@/components/AntiCheatWrapper'
import ProctoringCamera from '@/components/ProctoringCamera'
import MobileDeviceStatus from '@/components/MobileDeviceStatus'
import VoiceAssistantSidebar from '@/components/VoiceAssistantSidebar'
import ModuleCountdown from '@/components/ModuleCountdown'
import ModuleReturnPrompt, { type ModuleReturnAction } from '@/components/ModuleReturnPrompt'
import type { ModuleReturnState } from '@/lib/moduleReturnState'
import ModuleExplainer from '@/components/ModuleExplainer'
import HtmlAnimExplainer from '@/components/HtmlAnimExplainer'
import type { ExplainerScene } from '@/lib/explainer'
import type { AnimSceneSpec } from '@/lib/courseCatalogData'
import {
  COURSE_BY_ID,
  getCourseForModule,
  getModuleBadgeLabel,
  getModuleCode,
  getModuleDisplayNumber,
  getNextModuleId,
  isValidCourseId,
} from '@/lib/courses'
import { ACTIVE_BEAT_EVENT, sectionVideoId, SECTION_COMPLETE_EVENT, type ActiveBeatDetail } from '@/lib/tutorPresenter'
import SecureQuiz from '@/components/SecureQuiz'
import { useProctoringConfig } from '@/lib/proctoringConfig'
import { initAnimFactory } from '@/lib/animFactory'
import { mobileAppDownload } from '@/lib/mobileAppDownload'
import { DetectionIncident } from '@/lib/proctoring/types'
import { apiFetch } from '@/lib/apiClient'
import { useClientKind } from '@/lib/useClientKind'
import { useTutorPanel } from '@/lib/useTutorPanel'
import { resetLessonScroll } from '@/lib/lessonWorkspace'
import TutorToggle from '@/components/desktop/TutorToggle'

export default function CourseLessonPage() {
  const params = useParams()
  const router = useRouter()
  const moduleId = (params.moduleId as string) || 'm01'

  const [loading, setLoading] = useState(true)
  const [moduleData, setModuleData] = useState<ModuleData | null>(null)
  const [currentIdx, setCurrentIdx] = useState(0)
  const currentSection = moduleData?.sections[currentIdx]
  const isKnowledgeCheck = currentSection?.section_title?.trim().toLowerCase() === 'knowledge check'
  const [contentHtml, setContentHtml] = useState('')
  const [activeBeatState, setActiveBeatState] = useState<{ beatIdx: number | null; masteredBeatIds: string[] }>({
    beatIdx: null,
    masteredBeatIds: [],
  })
  const [quizPassed, setQuizPassed] = useState(false)
  const [lockedByModule, setLockedByModule] = useState<string | null>(null)
  const [courseLockInfo, setCourseLockInfo] = useState<CourseLockInfo | null>(null)
  const [countdownDoneModuleId, setCountdownDoneModuleId] = useState<string | null>(null)
  const [returnChoiceModuleId, setReturnChoiceModuleId] = useState<string | null>(null)
  const [returnBusyAction, setReturnBusyAction] = useState<ModuleReturnAction | null>(null)
  const [lessonMode, setLessonMode] = useState<'teach' | 'browse' | 'review_weak'>('teach')
  const [weakTopicsFocus, setWeakTopicsFocus] = useState<string[]>([])
  const [spokenResumeRecap, setSpokenResumeRecap] = useState(false)
  const [tutorResetNonce, setTutorResetNonce] = useState(0)

  const [isViolatingProctoring, setIsViolatingProctoring] = useState(false)
  const [proctoringWarning, setProctoringWarning] = useState('')
  const [mobileIncidents, setMobileIncidents] = useState<Record<string, MobileIncident>>({})
  const [laptopIncidents, setLaptopIncidents] = useState<Record<string, ProctorIncident>>({})
  const [isProctoringAgreed, setIsProctoringAgreed] = useState(false)
  const [proctorSessionId, setProctorSessionId] = useState<string | null>(null)
  const [proctorQrValue, setProctorQrValue] = useState<string | null>(null)
  const [proctorExpiresAt, setProctorExpiresAt] = useState<string | null>(null)
  const [mobileStatus, setMobileStatus] = useState<string>('not_linked')
  const [mobileMonitoringStarted, setMobileMonitoringStarted] = useState(false)
  const [showResumeNotice, setShowResumeNotice] = useState(false)
  const [regeneratingQr, setRegeneratingQr] = useState(false)
  const [qrRecoveryError, setQrRecoveryError] = useState('')
  const [sessionNoticeKind, setSessionNoticeKind] = useState<'restored' | 'replaced'>('restored')
  const sessionRecoveryRef = React.useRef(false)

  // Desktop workspace (the browser keeps its existing layout): the tutor panel can be hidden or shown
  // without unmounting it, and lesson navigation scrolls the lesson's own container.
  const desktop = useClientKind() === 'desktop'
  const [desktopLockedDown, setDesktopLockedDown] = useState(false)
  const [lessonRowEl, setLessonRowEl] = useState<HTMLDivElement | null>(null)
  const tutorPanel = useTutorPanel(lessonRowEl, desktop)
  // The tutor panel exists in every section except the Knowledge Check, which shows the Exam Integrity panel.
  const tutorPresent = currentSection?.section_title !== 'Knowledge Check'
  const scrollLessonToTop = () => resetLessonScroll({
    desktop,
    lessonScroll: document.getElementById('lesson-scroll'),
    main: document.getElementById('main'),
    win: window,
  })
  const focusTutorPanel = () => {
    const panel = document.getElementById('lesson-tutor')
    const target = panel?.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled])') ?? panel
    target?.focus()
  }
  const toggleTutor = () => {
    const willOpen = !tutorPanel.open
    tutorPanel.setOpen(willOpen)
    // An overlay drawer takes focus when opened so keyboard users land inside it.
    if (willOpen && tutorPanel.layout === 'drawer') requestAnimationFrame(focusTutorPanel)
  }

  const sessionKey = `proctor-session:${moduleId}`
  const sectionKey = `exam-section:${moduleId}`

  const { config } = useProctoringConfig()

  const handleProctoringViolation = React.useCallback((isViolating: boolean, message: string) => {
    setIsViolatingProctoring(isViolating)
    setProctoringWarning(isViolating ? message : '')
  }, [])

  const handleLaptopProctoringIncidents = React.useCallback((incidents: DetectionIncident[]) => {
    const map: Record<string, ProctorIncident> = {}
    for (const inc of incidents) {
      map[inc.type] = { message: inc.description, severity: inc.severity }
    }
    setLaptopIncidents(map)
  }, [])

  const handleMobileProctoringViolation = React.useCallback((
    isViolating: boolean,
    message: string,
    incidentType: string,
    severity: string,
  ) => {
    setMobileIncidents((current) => {
      if (!isViolating && incidentType === '*') return {}
      const next = { ...current }
      if (isViolating) next[incidentType] = { message, severity }
      else delete next[incidentType]
      return next
    })
  }, [])

  const activeMobileIncidents = Object.entries(mobileIncidents)
  const hardMobileIncidents = activeMobileIncidents.filter(([, incident]) => incident.severity === 'hard' || incident.severity === 'technical')
  const warningMobileIncidents = activeMobileIncidents.filter(([, incident]) => incident.severity === 'warning' || incident.severity === 'soft')
  const hardMobileIncident = hardMobileIncidents[0]
  const isMobileViolating = activeMobileIncidents.length > 0
  const activeMobileIncident = hardMobileIncident || activeMobileIncidents[0]
  const mobileWarningMessage = activeMobileIncident
    ? `📱 Mobile Alert: ${activeMobileIncident[1].message}`
    : ''

  const activeLaptopIncidents = Object.entries(laptopIncidents)
  const hardLaptopIncidents = activeLaptopIncidents.filter(([, incident]) => incident.severity === 'hard' || incident.severity === 'technical')
  const warningLaptopIncidents = activeLaptopIncidents.filter(([, incident]) => incident.severity === 'warning' || incident.severity === 'soft')

  const combinedLockedIncidents: SecurityIncidentItem[] = [
    ...(desktop && isKnowledgeCheck && !quizPassed && !desktopLockedDown
      ? [{
          source: 'system',
          message: 'Desktop Lockdown Mode is required for this assessment. Keep UKATI in Locked Kiosk Mode to continue.',
          severity: 'hard',
        }]
      : []),
    ...hardLaptopIncidents.map(([, inc]) => ({
      source: 'laptop',
      message: inc.message,
      severity: inc.severity,
    })),
    ...hardMobileIncidents.map(([, inc]) => ({
      source: 'mobile',
      message: inc.message,
      severity: inc.severity,
    })),
  ]

  const combinedWarningIncidents: SecurityIncidentItem[] = [
    ...warningLaptopIncidents.map(([, inc]) => ({
      source: 'laptop',
      message: inc.message,
      severity: inc.severity,
    })),
    ...warningMobileIncidents.map(([, inc]) => ({
      source: 'mobile',
      message: inc.message,
      severity: inc.severity,
    })),
  ]

  const handleAgreeProctoring = async () => {
    // BUG 1 FIX: Skip POST if session already exists (avoid duplicate creation)
    if (!proctorSessionId) {
      try {
        const res = await apiFetch('/api/proctor-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ moduleId })
        })
        const data = await res.json()
        if (data.sessionId) {
          setProctorSessionId(data.sessionId)
          setProctorQrValue(data.qrPayload || `lms://proctor/${data.sessionId}`)
          if (data.expiresAt) setProctorExpiresAt(data.expiresAt)
          // If already paired (reused session), advance immediately
          if (data.status === 'paired') {
            setMobileStatus('paired')
          }
        }
      } catch (e) {
        console.error('Failed to get proctor session', e)
      }
    }
    setIsProctoringAgreed(true)
    sessionStorage.setItem(`proctor-agreed:${moduleId}`, 'true')
  }

  const handleRegenerateQr = async () => {
    if (regeneratingQr) return
    setRegeneratingQr(true)
    setQrRecoveryError('')
    try {
      const res = await apiFetch('/api/proctor-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId, forceNew: true }),
      })
      const data = await res.json()
      if (!res.ok || !data.sessionId || !data.qrPayload) {
        throw new Error(data.error || 'Could not create a new phone pairing QR. Please try again.')
      }
      setProctorSessionId(data.sessionId)
      setProctorQrValue(data.qrPayload)
      setProctorExpiresAt(data.expiresAt || null)
      setMobileStatus('not_linked')
      setShowResumeNotice(false)
    } catch (error) {
      setQrRecoveryError(error instanceof Error ? error.message : 'Could not reconnect the phone.')
    } finally {
      setRegeneratingQr(false)
    }
  }

  const handleInvalidProctorSession = React.useCallback(async (message: string) => {
    if (sessionRecoveryRef.current) return
    sessionRecoveryRef.current = true

    sessionStorage.removeItem(sessionKey)
    localStorage.removeItem(sessionKey)
    setProctorSessionId(null)
    setProctorQrValue(null)
    setProctorExpiresAt(null)
    setMobileStatus('not_linked')
    setMobileIncidents({})

    try {
      const res = await apiFetch('/api/proctor-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.sessionId) {
        throw new Error(data.error || 'Could not create a replacement monitoring session.')
      }

      setProctorSessionId(data.sessionId)
      setProctorQrValue(data.qrPayload || `lms://proctor/${data.sessionId}`)
      setProctorExpiresAt(data.expiresAt || null)
      setSessionNoticeKind('replaced')
      setShowResumeNotice(true)
    } catch (error) {
      console.error('Failed to recover proctor session:', error)
      setProctoringWarning(error instanceof Error ? error.message : 'Could not recover the monitoring session.')
    } finally {
      sessionRecoveryRef.current = false
    }
  }, [moduleId, sessionKey])

  // BUG 1 FIX: Only reset proctoring state when moduleId changes, NOT on section navigation.
  // Also persist the active session across component re-renders so the link survives
  // a route refresh or a temporary state reset.
  useEffect(() => {
    const storedSessionId = sessionStorage.getItem(sessionKey) || localStorage.getItem(sessionKey)
    if (storedSessionId) {
      let cancelled = false
      let retryTimer: ReturnType<typeof setTimeout> | undefined
      setProctorSessionId(storedSessionId)
      setMobileStatus('not_linked')

      const clearStoredSession = () => {
        sessionStorage.removeItem(sessionKey)
        localStorage.removeItem(sessionKey)
        setProctorSessionId(null)
        setProctorQrValue(null)
        setProctorExpiresAt(null)
        setMobileStatus('not_linked')
      }

      const retryRestore = () => {
        if (cancelled) return
        setMobileStatus('reconnecting')
        retryTimer = setTimeout(restoreStoredSession, 5_000)
      }

      // Restore the pending QR payload or the paired/active state. Previously
      // only the UUID was restored, leaving the QR blank after a refresh.
      const restoreStoredSession = async () => {
        try {
          const res = await apiFetch(`/api/proctor-session?sessionId=${storedSessionId}`)
          if (cancelled) return
          if (!res.ok) {
            if ([400, 403, 404, 410].includes(res.status)) clearStoredSession()
            else retryRestore()
            return
          }
          const data = await res.json()
          if (cancelled) return
          if (data.qrPayload) setProctorQrValue(data.qrPayload)
          if (data.expiresAt) setProctorExpiresAt(data.expiresAt)
          if (['paired', 'active', 'paused'].includes(data.status)) {
            setMobileStatus(data.status === 'active' ? 'reconnecting' : 'paired')
            setIsProctoringAgreed(true)
            sessionStorage.setItem(`proctor-agreed:${moduleId}`, 'true')
            const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
            if (navigation?.type === 'reload') {
              setSessionNoticeKind('restored')
              setShowResumeNotice(true)
            }
          }
        } catch (_) {
          retryRestore()
        }
      }

      void restoreStoredSession()
      return () => {
        cancelled = true
        if (retryTimer) clearTimeout(retryTimer)
      }
    }

    setIsProctoringAgreed(false)
    setProctorSessionId(null)
    setProctorQrValue(null)
    setProctorExpiresAt(null)
    setMobileStatus('not_linked')
  }, [moduleId, sessionKey])

  useEffect(() => {
    if (moduleData && isKnowledgeCheck && countdownDoneModuleId !== moduleId) {
      setCountdownDoneModuleId(moduleId)
    }
  }, [moduleData, isKnowledgeCheck, countdownDoneModuleId, moduleId])

  useEffect(() => {
    if (currentSection?.section_id) {
      sessionStorage.setItem(sectionKey, currentSection.section_id)
    }
  }, [currentSection?.section_id, sectionKey])

  // Sync desktop lockdown state with native Tauri lockdown events
  useEffect(() => {
    if (!desktop || typeof window === 'undefined') return
    if (typeof window.__UKATI_LOCKDOWN_ACTIVE__ === 'boolean') {
      setDesktopLockedDown(window.__UKATI_LOCKDOWN_ACTIVE__)
    }
    const onLockdownChange = (event: Event) => {
      const detail = (event as CustomEvent<boolean>).detail
      if (typeof detail === 'boolean') {
        setDesktopLockedDown(detail)
      } else if (typeof window.__UKATI_LOCKDOWN_ACTIVE__ === 'boolean') {
        setDesktopLockedDown(window.__UKATI_LOCKDOWN_ACTIVE__)
      }
    }
    window.addEventListener('ukati-lockdown-changed', onLockdownChange)
    return () => window.removeEventListener('ukati-lockdown-changed', onLockdownChange)
  }, [desktop])

  // Automatically engage native OS Kiosk Lockdown as soon as the student enters the
  // Knowledge Check (including Integrity Agreement, Mobile QR Scan, and Quiz)
  // and release it only when leaving the Knowledge Check or completing the assessment.
  useEffect(() => {
    if (!desktop || typeof window === 'undefined') return
    const shouldLockDesktop = Boolean(isKnowledgeCheck && !quizPassed)
    window.__UKATI_DESKTOP__?.setLockdown(shouldLockDesktop)
    return () => {
      if (shouldLockDesktop) {
        window.__UKATI_DESKTOP__?.setLockdown(false)
      }
    }
  }, [desktop, isKnowledgeCheck, quizPassed])

  useEffect(() => {
    const shouldWarn = Boolean(
      proctorSessionId &&
      isProctoringAgreed &&
      currentSection?.section_title === 'Knowledge Check'
    )
    if (!shouldWarn) return

    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeUnload)
    return () => window.removeEventListener('beforeunload', warnBeforeUnload)
  }, [proctorSessionId, isProctoringAgreed, currentSection?.section_title])

  useEffect(() => {
    if (proctorSessionId) {
      sessionStorage.setItem(sessionKey, proctorSessionId)
      localStorage.setItem(sessionKey, proctorSessionId)
    }
  }, [proctorSessionId, sessionKey])

  useEffect(() => {
    if (currentSection?.section_title === 'Knowledge Check' && !proctorSessionId && !sessionRecoveryRef.current) {
      apiFetch('/api/proctor-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId })
      })
        .then(res => res.json())
        .then(data => {
          if (data.sessionId) {
            setProctorSessionId(data.sessionId)
            setProctorQrValue(data.qrPayload || `lms://proctor/${data.sessionId}`)
            if (data.expiresAt) setProctorExpiresAt(data.expiresAt)
            // If reused session is already paired, advance immediately
            if (data.status === 'paired') {
              setMobileStatus('paired')
            }
          }
        })
        .catch(err => console.error('Failed to auto-init proctor session:', err))
    }
  }, [currentSection?.section_title, moduleId, proctorSessionId])

  useEffect(() => {
    let cancelled = false
    setQuizPassed(false)
    apiFetch('/api/progress')
      .then((response) => response.ok ? response.json() : null)
      .then((progress) => {
        if (!cancelled && progress?.completedModules?.includes(moduleId)) setQuizPassed(true)
      })
      .catch(() => {/* The assessment remains available if progress cannot be loaded. */})
    return () => { cancelled = true }
  }, [moduleId])

  useEffect(() => {
    setLoading(true)
    setModuleData(null)
    setLockedByModule(null)
    setCourseLockInfo(null)
    setReturnChoiceModuleId(null)
    setReturnBusyAction(null)
    setLessonMode('teach')
    setWeakTopicsFocus([])
    setSpokenResumeRecap(false)
    apiFetch(`/api/sections?moduleId=${moduleId}`)
      .then(async (res) => ({ ok: res.ok, status: res.status, data: await res.json() }))
      .then(({ ok, status, data }) => {
        if (!ok) {
          if (status === 403) {
            if (data.courseLocked && data.requiredCourseTitle) {
              setCourseLockInfo({
                requiredCourseId: data.requiredCourseId,
                requiredCourseTitle: data.requiredCourseTitle,
                nextRequiredModule: data.nextRequiredModule ?? 'm01',
              })
            }
            setLockedByModule(data.prerequisite ?? 'the previous module')
          }
          setLoading(false)
          return
        }
        if (data.sections && data.sections.length > 0) {
          setModuleData(data)
          const sectionsList = data.sections as SectionMeta[]
          const storedSectionId = sessionStorage.getItem(sectionKey)
          const storedIdx = storedSectionId
            ? sectionsList.findIndex((section) => section.section_id === storedSectionId)
            : -1
          const hasActiveExamSession = Boolean(
            sessionStorage.getItem(sessionKey) || localStorage.getItem(sessionKey)
          )
          const storedIsExam =
            storedIdx >= 0 &&
            sectionsList[storedIdx].section_title.trim().toLowerCase() === 'knowledge check'

          // Never interrupt an active proctored exam reload
          if (hasActiveExamSession && storedIsExam) {
            setReturnChoiceModuleId(moduleId)
            setCountdownDoneModuleId(moduleId)
            setCurrentIdx(storedIdx)
            loadSectionContent(moduleId, sectionsList[storedIdx].section_id)
            return
          }

          // Cross-restart resume: prefer persisted DB resumeSectionId when returning mid-module
          const returnState = data.returnState as ModuleReturnState | undefined
          const dbResumeIdx =
            returnState?.kind === 'in_progress' && returnState.resumeSectionId
              ? sectionsList.findIndex((section) => section.section_id === returnState.resumeSectionId)
              : -1

          const initialIdx = dbResumeIdx >= 0 ? dbResumeIdx : Math.max(0, storedIdx)
          if (!returnState || returnState.kind === 'first_visit') {
            setReturnChoiceModuleId(moduleId)
          }
          setCurrentIdx(initialIdx)
          loadSectionContent(moduleId, sectionsList[initialIdx].section_id)
        } else {
          setLoading(false)
        }
      })
      .catch(console.error)
  }, [moduleId, sectionKey, sessionKey])

  const clearClientModuleReturnCache = (mId: string) => {
    try {
      sessionStorage.removeItem(`exam-section:${mId}`)
      const prefix = `explainer-watched:${mId}/`
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const k = sessionStorage.key(i)
        if (k && k.startsWith(prefix)) sessionStorage.removeItem(k)
      }
    } catch { /* storage unavailable */ }
  }

  const handleReturnAction = async (action: ModuleReturnAction) => {
    if (!moduleData) return
    const sectionsList = moduleData.sections
    const quizIdx = sectionsList.findIndex((s) => s.section_title.trim().toLowerCase() === 'knowledge check')

    if (action === 'learn_again') {
      setReturnBusyAction('learn_again')
      try {
        await apiFetch('/api/sections/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ moduleId }),
        })
      } catch (err) {
        console.error('Failed to reset module walkthrough:', err)
      } finally {
        setReturnBusyAction(null)
      }
      clearClientModuleReturnCache(moduleId)
      setLessonMode('teach')
      setWeakTopicsFocus([])
      setSpokenResumeRecap(false)
      setCurrentIdx(0)
      loadSectionContent(moduleId, sectionsList[0].section_id)
      scrollLessonToTop()
      setTutorResetNonce((n) => n + 1)
      setReturnChoiceModuleId(moduleId)
      setCountdownDoneModuleId(moduleId)
      return
    }

    if (action === 'resume') {
      const targetId = moduleData.returnState?.resumeSectionId
      const targetIdx = targetId
        ? Math.max(0, sectionsList.findIndex((s) => s.section_id === targetId))
        : currentIdx
      setLessonMode('teach')
      setWeakTopicsFocus([])
      setSpokenResumeRecap(true)
      if (targetIdx !== currentIdx) {
        setCurrentIdx(targetIdx)
        loadSectionContent(moduleId, sectionsList[targetIdx].section_id)
        scrollLessonToTop()
      }
      setReturnChoiceModuleId(moduleId)
      setCountdownDoneModuleId(moduleId)
      return
    }

    if (action === 'browse') {
      setLessonMode('browse')
      setWeakTopicsFocus([])
      setSpokenResumeRecap(false)
      setReturnChoiceModuleId(moduleId)
      setCountdownDoneModuleId(moduleId)
      return
    }

    if (action === 'review_weak') {
      setLessonMode('review_weak')
      setWeakTopicsFocus(moduleData.returnState?.failedWeakAreas ?? [])
      setSpokenResumeRecap(false)
      setCurrentIdx(0)
      loadSectionContent(moduleId, sectionsList[0].section_id)
      scrollLessonToTop()
      setTutorResetNonce((n) => n + 1)
      setReturnChoiceModuleId(moduleId)
      setCountdownDoneModuleId(moduleId)
      return
    }

    if (action === 'go_quiz' && quizIdx >= 0) {
      setLessonMode('teach')
      setSpokenResumeRecap(false)
      setCurrentIdx(quizIdx)
      loadSectionContent(moduleId, sectionsList[quizIdx].section_id)
      scrollLessonToTop()
      setReturnChoiceModuleId(moduleId)
      setCountdownDoneModuleId(moduleId)
    }
  }

  const handleReviewFailedQuizWithTutor = (areas: string[]) => {
    if (!moduleData || moduleData.sections.length === 0) return
    setLessonMode('review_weak')
    setWeakTopicsFocus(areas)
    setSpokenResumeRecap(false)
    setCurrentIdx(0)
    loadSectionContent(moduleId, moduleData.sections[0].section_id)
    scrollLessonToTop()
    setTutorResetNonce((n) => n + 1)
    setReturnChoiceModuleId(moduleId)
    setCountdownDoneModuleId(moduleId)
  }

  const loadSectionContent = async (mId: string, sId: string) => {
    setLoading(true)
    try {
      const res = await apiFetch(`/api/section-content?moduleId=${mId}&sectionId=${sId}`)
      const data = await res.json()
      if (!res.ok) {
        if (res.status === 403) {
          if (data.courseLocked && data.requiredCourseTitle) {
            setCourseLockInfo({
              requiredCourseId: data.requiredCourseId,
              requiredCourseTitle: data.requiredCourseTitle,
              nextRequiredModule: data.nextRequiredModule ?? 'm01',
            })
          }
          setLockedByModule(data.prerequisite ?? 'the previous module')
        }
        throw new Error(data.error || 'Unable to load section')
      }
      setContentHtml(data.content || '<p>No content available.</p>')
    } catch (err) {
      console.error(err)
      setContentHtml('<p>Error loading content.</p>')
    } finally {
      setLoading(false)
    }
  }

  const handlePrev = () => {
    if (currentIdx > 0) {
      const newIdx = currentIdx - 1
      setCurrentIdx(newIdx)
      loadSectionContent(moduleId, moduleData!.sections[newIdx].section_id)
      scrollLessonToTop()
    } else {
      router.push('/courses')
    }
  }

  const handleNext = () => {
    if (currentIdx < moduleData!.sections.length - 1) {
      const newIdx = currentIdx + 1
      setCurrentIdx(newIdx)
      loadSectionContent(moduleId, moduleData!.sections[newIdx].section_id)
      scrollLessonToTop()
    } else {
      const nextMod = getNextModuleId(moduleId)
      if (nextMod) {
        router.push(`/course/${nextMod}`)
      } else if (moduleId === 'm87') {
        // Course 1 complete — Course 2 (Virtual CFO) is now unlocked
        router.push('/courses?unlocked=uk-virtual-cfo')
      } else if (moduleId === 'a20') {
        // Course 2 complete — Course 3 (Tax Investigations & Disputes) is now unlocked
        router.push('/courses?unlocked=uk-tax-investigations')
      } else {
        router.push('/certificate')
      }
    }
  }

  const handleMarkDone = async () => {
    try {
      const currentSection = moduleData!.sections[currentIdx]
      if (!currentSection) return
      if (isKnowledgeCheck && !quizPassed) return
      const response = await apiFetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          moduleId,
          sectionId: currentSection.section_id,
          sectionTitle: currentSection.section_title,
          status: 'completed',
        }),
      })
      if (!response.ok) throw new Error('Unable to save section progress')
      window.dispatchEvent(new Event('progress-updated'))
      handleNext()
    } catch (err) {
      console.error('Failed to mark done', err)
    }
  }

  // The AI tutor finished teaching this section: save it as done and open the next one
  const markDoneRef = React.useRef(handleMarkDone)
  markDoneRef.current = handleMarkDone
  useEffect(() => {
    const onSectionComplete = () => { void markDoneRef.current() }
    window.addEventListener(SECTION_COMPLETE_EVENT, onSectionComplete)
    return () => window.removeEventListener(SECTION_COMPLETE_EVENT, onSectionComplete)
  }, [])

  // Whiteboard highlight sync: follow whichever atomic teaching beat Alex is currently teaching
  useEffect(() => {
    const onActiveBeat = (event: Event) => {
      const detail = (event as CustomEvent<ActiveBeatDetail>).detail
      if (!detail || detail.moduleId !== moduleId) return
      if (currentSection?.section_id && detail.sectionId !== currentSection.section_id) return
      setActiveBeatState({
        beatIdx: detail.beatIdx,
        masteredBeatIds: detail.masteredBeatIds ?? [],
      })
    }
    window.addEventListener(ACTIVE_BEAT_EVENT, onActiveBeat)
    return () => window.removeEventListener(ACTIVE_BEAT_EVENT, onActiveBeat)
  }, [moduleId, currentSection?.section_id])

  // Reset whiteboard highlight when switching sections
  useEffect(() => {
    setActiveBeatState({ beatIdx: null, masteredBeatIds: [] })
  }, [moduleId, currentSection?.section_id])

  // Apply .classroom-beat-active / .classroom-beat-done classes & scroll active beat into view
  useEffect(() => {
    const container = document.getElementById('section-reading-content')
    if (!container) return
    const nodes = Array.from(container.querySelectorAll<HTMLElement>('[data-beat-idx]'))
    if (nodes.length === 0) return

    const masteredSet = new Set(activeBeatState.masteredBeatIds)
    let firstActiveEl: HTMLElement | null = null

    for (const el of nodes) {
      const idxAttr = el.getAttribute('data-beat-idx')
      const idx = idxAttr !== null ? Number(idxAttr) : -1
      const isActive = activeBeatState.beatIdx !== null && idx === activeBeatState.beatIdx
      const isMastered = idx >= 0 && masteredSet.has(`b${idx}`)

      el.classList.toggle('classroom-beat-active', isActive)
      el.classList.toggle('classroom-beat-done', isMastered && !isActive)
      if (isActive && !firstActiveEl) firstActiveEl = el
    }

    if (firstActiveEl) {
      firstActiveEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [contentHtml, activeBeatState])

  // Handle AnimFactory initialization and extraction
  useEffect(() => {
    if (!contentHtml) return;
    initAnimFactory();
    
    // Extract and run AnimFactory scenes from contentHtml (strips scripts, so we parse them out)
    const scriptRegex = /AnimFactory\.create\('([^']+)',\s*(\[\s*\{[\s\S]*?\}\s*\])\s*\);/g;
    let match;
    while ((match = scriptRegex.exec(contentHtml)) !== null) {
      const prefix = match[1];
      let scenes;
      try {
        const jsonStr = match[2]
          .replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, '"$2": ')
          .replace(/'/g, '"')
          .replace(/,\s*}/g, '}');
        scenes = JSON.parse(jsonStr);
      } catch (e) {
        console.error('Failed to parse animation scenes for', prefix, e);
        continue;
      }
      if (scenes && (window as any).AnimFactory) {
        // Run on the next tick so the DOM nodes are painted by dangerouslySetInnerHTML
        setTimeout(() => {
          (window as any).AnimFactory.create(prefix, scenes);
        }, 50);
      }
    }
  }, [contentHtml])

  if (lockedByModule) {
    const lockedCode = getModuleCode(lockedByModule)
    const nextReqCode = courseLockInfo ? getModuleCode(courseLockInfo.nextRequiredModule) : lockedCode
    const targetCourse = getCourseForModule(moduleId)
    const requiredCourse =
      courseLockInfo?.requiredCourseId && isValidCourseId(courseLockInfo.requiredCourseId)
        ? COURSE_BY_ID[courseLockInfo.requiredCourseId]
        : null
    return (
      <div style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: 24 }}>
        <div style={{ maxWidth: 540, textAlign: 'center', padding: 32, border: '1px solid var(--line-soft)', borderRadius: 16, background: 'var(--bg-alt)' }}>
          <div style={{ fontSize: 34, marginBottom: 12 }} aria-hidden="true">🔒</div>
          <h1 style={{ margin: '0 0 10px', color: 'var(--ink)' }}>
            {courseLockInfo ? 'Course locked' : 'Module locked'}
          </h1>
          <p style={{ color: 'var(--ink-soft)', lineHeight: 1.6 }}>
            {courseLockInfo
              ? `Complete all ${requiredCourse?.moduleIds.length ?? 87} modules of ${courseLockInfo.requiredCourseTitle} before starting ${targetCourse?.shortTitle ?? 'this course'}.`
              : `Pass the ${lockedCode} knowledge check with 70% or more before opening this module.`}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap', marginTop: 18 }}>
            <button
              type="button"
              onClick={() => router.push(`/course/${courseLockInfo ? courseLockInfo.nextRequiredModule : lockedByModule}`)}
              style={{ border: 0, borderRadius: 8, padding: '11px 18px', background: 'var(--accent-2)', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
            >
              {courseLockInfo ? `Continue Course ${requiredCourse?.order ?? 1} (${nextReqCode})` : `Go to ${lockedCode}`}
            </button>
            <button
              type="button"
              onClick={() => router.push('/courses')}
              style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '11px 18px', background: 'transparent', color: 'var(--ink)', fontWeight: 700, cursor: 'pointer' }}
            >
              View Courses
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!moduleData && !loading) {
    return <div style={{ padding: 40, textAlign: 'center' }}>Module content not found.</div>
  }

  const moduleCode = getModuleCode(moduleId)
  const moduleBadgeLabel = getModuleBadgeLabel(moduleId)
  const moduleDisplayNumber = getModuleDisplayNumber(moduleId)

  // Extract Part name from structured API metadata or fallback to meta text
  const partNameMatch = moduleData?.meta.match(/Part (\d+) of \d+/)
  const partName = moduleData?.partBadge ?? (partNameMatch ? `Part ${partNameMatch[1]}` : 'Part')
  const partNumber = moduleData?.partNumber ?? (partNameMatch ? parseInt(partNameMatch[1], 10) : 1)
  const partTitle = moduleData?.partTitle || (moduleData?.meta.match(/Part \d+ · ([^·]+)/)?.[1]?.trim() ?? '')

  // "23.2" from "23.2 Worker categories" or "3a.1" from "3a.1 The honest framing"
  const sectionNumber = currentSection?.section_title.match(/^\d+[a-z]?\.\d+/i)?.[0] ?? null
  // Explainer videos the tutor presents when this section opens, in order
  const lessonVideos = [
    ...(currentIdx === 0 && moduleData?.explainer?.length ? [moduleId] : []),
    ...(currentSection?.explainer?.length && !isKnowledgeCheck ? [sectionVideoId(moduleId, currentSection.section_id)] : []),
  ]

  const hasQuizSection = Boolean(
    moduleData?.sections.some((s) => s.section_title.trim().toLowerCase() === 'knowledge check')
  )

  const needsReturnPrompt =
    Boolean(moduleData?.returnState) &&
    moduleData!.returnState!.kind !== 'first_visit' &&
    !lockedByModule &&
    returnChoiceModuleId !== moduleId

  const showModuleCountdown =
    Boolean(moduleData) &&
    !lockedByModule &&
    !isKnowledgeCheck &&
    !needsReturnPrompt &&
    countdownDoneModuleId !== moduleId

  const tutorReadyToStart =
    Boolean(moduleData) &&
    Boolean(currentSection) &&
    !lockedByModule &&
    !isKnowledgeCheck &&
    !needsReturnPrompt &&
    countdownDoneModuleId === moduleId

  return (
    <div id="lesson-screen" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', fontFamily: '"Charter", Georgia, serif' }}>
      {needsReturnPrompt && moduleData?.returnState && (
        <ModuleReturnPrompt
          moduleCode={moduleCode}
          moduleTitle={moduleData.module_title}
          returnState={moduleData.returnState}
          hasQuizSection={hasQuizSection}
          busyAction={returnBusyAction}
          onAction={handleReturnAction}
        />
      )}
      {showModuleCountdown && moduleData && (
        <ModuleCountdown
          key={moduleId}
          moduleNumber={moduleDisplayNumber}
          moduleLabel={moduleBadgeLabel}
          moduleTitle={moduleData.module_title}
          onComplete={() => setCountdownDoneModuleId(moduleId)}
        />
      )}
      {showResumeNotice && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="resume-exam-title"
          style={{
            position: 'fixed', inset: 0, zIndex: 10000, display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: 20,
            background: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(6px)',
          }}
        >
          <div style={{ maxWidth: 460, borderRadius: 14, padding: 24, background: '#fff', boxShadow: '0 24px 60px rgba(0,0,0,.3)', fontFamily: 'Montserrat, sans-serif' }}>
            <h2 id="resume-exam-title" style={{ margin: 0, color: '#0f172a', fontSize: 20 }}>
              {sessionNoticeKind === 'replaced' ? 'New camera link required' : 'Exam session restored'}
            </h2>
            <p style={{ color: '#475569', fontSize: 14, lineHeight: 1.55, margin: '12px 0 8px' }}>
              {sessionNoticeKind === 'replaced'
                ? 'Your previous monitoring session expired. A fresh QR code is now available in the Exam Integrity panel.'
                : 'Your browser was reloaded, but you remain in the same proctoring session. A new QR code or exam session was not created.'}
            </p>
            <p style={{ color: '#b45309', fontSize: 13, lineHeight: 1.5, margin: '0 0 18px' }}>
              {sessionNoticeKind === 'replaced'
                ? 'Open UKATI Mobile and scan the new QR code before continuing the assessment.'
                : 'Keep UKATI Mobile open to reconnect. If you reinstalled the app or changed phones, choose “Pair phone again” to scan a fresh QR instead.'}
            </p>
            <button
              type="button"
              onClick={() => setShowResumeNotice(false)}
              style={{ width: '100%', border: 0, borderRadius: 9, padding: '11px 14px', background: '#1d4ed8', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
            >
              {sessionNoticeKind === 'replaced' ? 'Show New QR Code' : 'Continue Same Session'}
            </button>
            {sessionNoticeKind === 'restored' && mobileStatus !== 'live' && hardMobileIncidents.length === 0 && (
              <button type="button" onClick={handleRegenerateQr} disabled={regeneratingQr}
                style={{ width: '100%', marginTop: 10, padding: '11px 14px', borderRadius: 9, border: '1px solid #cbd5e1', background: '#fff', color: '#0f172a', fontWeight: 700, cursor: 'pointer' }}>
                {regeneratingQr ? 'Creating QR…' : 'Pair phone again'}
              </button>
            )}
            {qrRecoveryError && <p role="alert" style={{ color: '#b91c1c', fontSize: 13 }}>{qrRecoveryError}</p>}
          </div>
        </div>
      )}
      
      {/* ─ Top bar ─ */}
      <div id="lesson-topbar" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '12px 40px', borderBottom: '1px solid var(--line-soft)',
        background: 'var(--bg-alt)', zIndex: 10, flexShrink: 0,
      }}>
        <div id="topbar-breadcrumb" style={{ fontFamily: '"Montserrat", sans-serif', fontSize: 12.5, color: 'var(--ink-faint)', letterSpacing: '0.02em' }}>
          <span style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', marginRight: 8 }}>{partName}</span>
          <span style={{ color: 'var(--line)' }}>›</span>
          <strong style={{ color: 'var(--ink)', marginLeft: 8 }}>{moduleCode} · {moduleData?.module_title || 'Module'}</strong>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {desktop && tutorPresent && <TutorToggle open={tutorPanel.open} controlsId="lesson-tutor" onToggle={toggleTutor} />}
          <div style={{ fontFamily: '"Montserrat", sans-serif', fontSize: 11, color: 'var(--ink-faint)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
            Section {currentIdx + 1} / {moduleData?.sections.length || 0}
          </div>
          <button
            onClick={handleMarkDone}
            disabled={isKnowledgeCheck && !quizPassed}
            style={{
              background: 'var(--accent-3)', color: '#fff', border: 'none',
              padding: '7px 16px', borderRadius: 4, fontSize: 12.5, fontWeight: 700,
              cursor: isKnowledgeCheck && !quizPassed ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              fontFamily: '"Montserrat", sans-serif', letterSpacing: '0.02em', transition: '0.15s',
              opacity: isKnowledgeCheck && !quizPassed ? 0.5 : 1,
            }}
            onMouseOver={e => e.currentTarget.style.background = '#166534'}
            onMouseOut={e => e.currentTarget.style.background = 'var(--accent-3)'}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
            {isKnowledgeCheck && !quizPassed ? 'Assessment required' : 'Mark Done'}
          </button>
        </div>
      </div>

      <div
        id="lesson-columns"
        ref={desktop ? setLessonRowEl : undefined}
        data-tutor-layout={desktop && tutorPresent ? tutorPanel.layout : undefined}
        data-tutor-open={desktop && tutorPresent ? String(tutorPanel.open) : undefined}
        style={{ display: 'flex', flex: 1, minHeight: 0 }}
      >
        {/* Main Content Area */}
        <div 
          id="lesson-scroll"
          className="lesson-content-col"
          style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflowY: 'auto' }}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.scrollHeight > el.clientHeight) {
              let pct = Math.round((el.scrollTop / (el.scrollHeight - el.clientHeight)) * 100);
              if (pct > 100) pct = 100;
              if (pct < 0) pct = 0;
              window.dispatchEvent(new CustomEvent('reading-progress', { detail: pct }));
            }
          }}
        >
          {/* Lesson Body */}
          <div id="lesson-body" style={{ flex: 1, padding: '40px 60px 80px', maxWidth: 860, margin: '0 auto', width: '100%' }}>
        {loading && !moduleData ? (
          <div style={{ textAlign: 'center', color: 'var(--ink-faint)', padding: 40, fontFamily: '"Montserrat", sans-serif' }}>Loading content...</div>
        ) : (
          <>
            {currentIdx === 0 && moduleData && (
              <>
                {/* Module header — matching HTML book style */}
                <div className="lesson-module-badge">{moduleBadgeLabel}</div>
                <h1 className="lesson-module-title">{moduleData.module_title}</h1>
                <div className="lesson-module-meta">{moduleData.meta}</div>
                {moduleData.explainer?.length ? (
                  <ModuleExplainer
                    key={moduleId}
                    videoId={moduleId}
                    moduleNumber={moduleDisplayNumber}
                    moduleTitle={moduleData.module_title}
                    scenes={moduleData.explainer}
                    hookHtml={moduleData.hookHtml}
                  />
                ) : (
                  <>
                    {moduleData.hookHtml && (
                      <div
                        className="module-hook"
                        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(moduleData.hookHtml) }}
                      />
                    )}
                    {moduleData.animHtml && moduleData.animPrefix && moduleData.animScenes?.length ? (
                      <HtmlAnimExplainer
                        key={`anim-${moduleId}`}
                        animHtml={moduleData.animHtml}
                        animPrefix={moduleData.animPrefix}
                        animScenes={moduleData.animScenes}
                      />
                    ) : null}
                  </>
                )}
                {moduleData.learningObjHtml && (
                  <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(moduleData.learningObjHtml) }} />
                )}
                <div style={{ marginTop: 28 }} />
              </>
            )}

            <div className="section-card" style={{ opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s' }}>
              <div className="section-card-header">
                <h2>{currentSection?.section_title}</h2>
              </div>
              <div className="section-content-wrapper">
                {isKnowledgeCheck ? (
                  !(isProctoringAgreed || config.gates.bypassIntegrityAgreement) ? (
                    <div style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '40px',
                      background: '#1f2937',
                      border: '1px solid #4b5563',
                      borderRadius: '12px',
                      maxWidth: '560px',
                      margin: '30px auto',
                      textAlign: 'center',
                      color: '#ffffff',
                      boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.5)',
                      fontFamily: 'Montserrat, sans-serif'
                    }}>
                      <div style={{
                        width: '64px',
                        height: '64px',
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: '#ef4444',
                        borderRadius: '9999px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginBottom: '24px'
                      }}>
                        <svg style={{ width: '32px', height: '32px' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                      </div>
                      <h2 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '12px', letterSpacing: '-0.025em', color: '#ffffff' }}>Academic Integrity Agreement</h2>
                      <p style={{ color: '#d1d5db', fontSize: '14px', lineHeight: 1.6, marginBottom: '24px' }}>
                        To ensure the fairness and credibility of this certification, this session uses real-time local proctoring. Please be honest and follow the exam rules.
                      </p>

                      <div style={{
                        width: '100%',
                        textAlign: 'left',
                        background: '#111827',
                        padding: '20px',
                        borderRadius: '8px',
                        border: '1px solid #374151',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '16px',
                        fontSize: '12.5px',
                        color: '#d1d5db',
                        marginBottom: '32px',
                        lineHeight: 1.5
                      }}>
                        <div style={{ display: 'flex', gap: '12px' }}>
                          <span style={{ color: '#ef4444', fontWeight: 700 }}>1.</span>
                          <div><strong style={{ color: '#ffffff' }}>Camera & Mic:</strong> Evaluates local AI to confirm only 1 person faces the screen. If flagged locally, specific images are securely sent to our Tier-2 AI (Claude) for secondary review. </div>
                        </div>
                        <div style={{ display: 'flex', gap: '12px' }}>
                          <span style={{ color: '#ef4444', fontWeight: 700 }}>2.</span>
                          <div><strong style={{ color: '#ffffff' }}>Focus Mode:</strong> Keep this window active. Switching tabs or capturing screenshots will log a violation.</div>
                        </div>
                        <div style={{ display: 'flex', gap: '12px' }}>
                          <span style={{ color: '#ef4444', fontWeight: 700 }}>3.</span>
                          <div><strong style={{ color: '#ffffff' }}>Privacy & Appeals:</strong> Tier-2 images are retained for 30 days for appeal review and then securely deleted. Only authorized instructors can review flags. If you lack a second device, please contact support for an alternative arrangement.</div>
                        </div>
                      </div>

                      <button 
                        onClick={handleAgreeProctoring}
                        style={{
                          width: '100%',
                          background: '#ef4444',
                          color: '#ffffff',
                          fontWeight: 600,
                          padding: '12px 24px',
                          borderRadius: '8px',
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: '14px',
                          transition: 'background 0.2s'
                        }}
                        onMouseOver={e => e.currentTarget.style.background = '#dc2626'}
                        onMouseOut={e => e.currentTarget.style.background = '#ef4444'}
                      >
                        I Agree, Start Knowledge Check
                      </button>
                    </div>
                  ) : (
                    <AntiCheatWrapper 
                      isViolatingProctoring={isViolatingProctoring}
                      proctoringWarning={proctoringWarning}
                      isViolatingMobile={isMobileViolating}
                      mobileWarning={mobileWarningMessage}
                      sessionId={proctorSessionId || undefined}
                      lockedIncidents={combinedLockedIncidents}
                      warningIncidents={combinedWarningIncidents}
                    >
                      {(!config.gates.bypassMobileCameraRequired && mobileStatus !== 'live' && !mobileMonitoringStarted) ? (
                        <div style={{
                          maxWidth: 680,
                          margin: '32px auto',
                          padding: '40px 32px',
                          borderRadius: 20,
                          background: 'linear-gradient(150deg, #0d2230 0%, #06141d 100%)',
                          border: '1px solid rgba(79, 179, 196, 0.24)',
                          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
                          position: 'relative',
                          overflow: 'hidden',
                          textAlign: 'center',
                          fontFamily: '"Montserrat", sans-serif',
                        }}>
                          {/* Ambient background glow */}
                          <div style={{
                            position: 'absolute',
                            top: -90,
                            left: '50%',
                            transform: 'translateX(-50%)',
                            width: 340,
                            height: 180,
                            background: 'radial-gradient(circle, rgba(79, 179, 196, 0.22), transparent 70%)',
                            pointerEvents: 'none',
                          }} />

                          {/* Header badge & icon */}
                          <div style={{
                            width: 58,
                            height: 58,
                            margin: '0 auto 16px',
                            borderRadius: 16,
                            background: 'linear-gradient(135deg, rgba(79, 179, 196, 0.20), rgba(61, 214, 140, 0.12))',
                            border: '1px solid rgba(79, 179, 196, 0.35)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#4fb3c4',
                            boxShadow: '0 8px 24px rgba(79, 179, 196, 0.16)',
                          }}>
                            <Smartphone size={28} />
                          </div>

                          <span style={{
                            display: 'inline-block',
                            padding: '4px 12px',
                            borderRadius: 999,
                            background: 'rgba(79, 179, 196, 0.12)',
                            border: '1px solid rgba(79, 179, 196, 0.30)',
                            color: '#4fb3c4',
                            fontSize: 10.5,
                            fontWeight: 700,
                            letterSpacing: '0.14em',
                            textTransform: 'uppercase',
                            marginBottom: 12,
                          }}>
                            Dual-Camera Exam Requirement
                          </span>

                          <h2 style={{
                            fontSize: 'clamp(22px, 3vw, 26px)',
                            fontWeight: 800,
                            color: '#ffffff',
                            letterSpacing: '-0.02em',
                            margin: '0 0 10px',
                            lineHeight: 1.25,
                          }}>
                            Link Your Phone to Continue
                          </h2>

                          <p style={{
                            fontSize: 14,
                            color: 'rgba(229, 238, 241, 0.76)',
                            lineHeight: 1.6,
                            maxWidth: 500,
                            margin: '0 auto 22px',
                            fontFamily: '"Source Sans 3", sans-serif',
                          }}>
                            To verify assessment integrity, secondary mobile camera monitoring is required. Set up your phone to capture a clear side view using its back camera:
                          </p>

                          {/* Setup visual example */}
                          <div style={{
                            margin: '0 auto 24px',
                            maxWidth: 540,
                            borderRadius: 14,
                            overflow: 'hidden',
                            border: '1px solid rgba(79, 179, 196, 0.28)',
                            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
                            background: '#040d12',
                            position: 'relative',
                          }}>
                            <div style={{ position: 'relative', width: '100%', height: 260 }}>
                              <Image
                                src="/proctor-phone-setup.jpg"
                                alt="Recommended mobile camera proctoring setup: side view using phone back camera"
                                fill
                                style={{ objectFit: 'cover' }}
                                sizes="(max-width: 768px) 100vw, 540px"
                                priority
                              />
                              <div style={{
                                position: 'absolute',
                                bottom: 0,
                                left: 0,
                                right: 0,
                                background: 'linear-gradient(to top, rgba(6, 20, 29, 0.96) 0%, rgba(6, 20, 29, 0.65) 65%, transparent 100%)',
                                padding: '16px 18px 12px',
                                textAlign: 'left',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 12,
                              }}>
                                <div>
                                  <div style={{ color: '#ffffff', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                                    <span>✓ Side View Setup (Mobile Back Camera)</span>
                                  </div>
                                  <div style={{ color: 'rgba(229, 238, 241, 0.82)', fontSize: 11.5, marginTop: 2, fontFamily: '"Source Sans 3", sans-serif' }}>
                                    Point phone back camera at a side view of student (1–1.5m away), capturing you, desk &amp; laptop screen
                                  </div>
                                </div>
                                <span style={{
                                  padding: '3px 9px',
                                  borderRadius: 6,
                                  background: 'rgba(61, 214, 140, 0.18)',
                                  border: '1px solid rgba(61, 214, 140, 0.35)',
                                  color: '#3dd68c',
                                  fontSize: 10,
                                  fontWeight: 700,
                                  letterSpacing: '0.08em',
                                  textTransform: 'uppercase',
                                  flexShrink: 0,
                                }}>
                                  Side View
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Step by Step Cards */}
                          <div style={{
                            display: 'grid',
                            gap: 10,
                            textAlign: 'left',
                            maxWidth: 540,
                            margin: '0 auto 24px',
                          }}>
                            {/* Step 1 */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 14,
                              padding: '13px 18px',
                              borderRadius: 12,
                              background: 'rgba(255, 255, 255, 0.045)',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                            }}>
                              <div style={{
                                width: 26,
                                height: 26,
                                borderRadius: 8,
                                background: 'rgba(79, 179, 196, 0.18)',
                                color: '#4fb3c4',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 12,
                                fontWeight: 800,
                                fontFamily: '"JetBrains Mono", monospace',
                                flexShrink: 0,
                              }}>
                                1
                              </div>
                              <div style={{ flex: 1, fontSize: 13.5, color: '#e5eef1', lineHeight: 1.45 }}>
                                Open the <strong style={{ color: '#ffffff', fontWeight: 700 }}>LMS Mobile App</strong> on your phone
                              </div>
                            </div>

                            {/* Step 2 */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 14,
                              padding: '13px 18px',
                              borderRadius: 12,
                              background: 'rgba(255, 255, 255, 0.045)',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                            }}>
                              <div style={{
                                width: 26,
                                height: 26,
                                borderRadius: 8,
                                background: 'rgba(79, 179, 196, 0.18)',
                                color: '#4fb3c4',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 12,
                                fontWeight: 800,
                                fontFamily: '"JetBrains Mono", monospace',
                                flexShrink: 0,
                              }}>
                                2
                              </div>
                              <div style={{ flex: 1, fontSize: 13.5, color: '#e5eef1', lineHeight: 1.45 }}>
                                Tap <strong style={{ color: '#ffffff', fontWeight: 700 }}>Scan Desktop QR Code</strong>
                              </div>
                            </div>

                            {/* Step 3 */}
                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 14,
                              padding: '13px 18px',
                              borderRadius: 12,
                              background: 'rgba(255, 255, 255, 0.045)',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                            }}>
                              <div style={{
                                width: 26,
                                height: 26,
                                borderRadius: 8,
                                background: 'rgba(212, 165, 55, 0.18)',
                                color: '#d4a537',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 12,
                                fontWeight: 800,
                                fontFamily: '"JetBrains Mono", monospace',
                                flexShrink: 0,
                              }}>
                                3
                              </div>
                              <div style={{ flex: 1, fontSize: 13.5, color: '#e5eef1', lineHeight: 1.45 }}>
                                Scan the <strong style={{ color: '#ffffff', fontWeight: 700 }}>QR code shown in the sidebar</strong> &amp; position phone to your side with the back camera facing you
                              </div>
                            </div>
                          </div>

                          {/* Helpful banner pointing to sidebar QR */}
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 16px',
                            borderRadius: 999,
                            background: 'rgba(61, 214, 140, 0.10)',
                            border: '1px solid rgba(61, 214, 140, 0.25)',
                            color: '#3dd68c',
                            fontSize: 12,
                            fontWeight: 650,
                            marginBottom: 26,
                          }}>
                            <QrCode size={15} />
                            <span>QR code is waiting in the Exam Integrity panel on the right</span>
                          </div>

                          {/* Download Section */}
                          <div style={{
                            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                            paddingTop: 20,
                          }}>
                            <div style={{ fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(229, 238, 241, 0.52)', fontWeight: 700, marginBottom: 14 }}>
                              Need to install the companion app?
                            </div>
                            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
                              <a
                                href={mobileAppDownload.android.url}
                                download={mobileAppDownload.android.fileName}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  padding: '10px 18px',
                                  borderRadius: 10,
                                  background: 'linear-gradient(135deg, #0f766e, #115e59)',
                                  boxShadow: '0 8px 20px rgba(15, 118, 110, 0.25)',
                                  color: '#ffffff',
                                  fontWeight: 700,
                                  fontSize: 12.5,
                                  textDecoration: 'none',
                                  transition: 'transform 0.18s, box-shadow 0.18s',
                                }}
                              >
                                <Download size={15} />
                                <span>Download Android APK</span>
                              </a>
                              <a
                                href={mobileAppDownload.ios.url}
                                download={mobileAppDownload.ios.fileName}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  padding: '10px 18px',
                                  borderRadius: 10,
                                  background: 'rgba(255, 255, 255, 0.07)',
                                  border: '1px solid rgba(255, 255, 255, 0.16)',
                                  color: '#ffffff',
                                  fontWeight: 700,
                                  fontSize: 12.5,
                                  textDecoration: 'none',
                                  transition: 'transform 0.18s, background 0.18s',
                                }}
                              >
                                <Download size={15} />
                                <span>Download iOS IPA</span>
                              </a>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <SecureQuiz
                          moduleId={moduleId}
                          moduleTitle={moduleData?.module_title || moduleBadgeLabel}
                          alreadyPassed={quizPassed}
                          onPassed={() => setQuizPassed(true)}
                          onReviewWithTutor={handleReviewFailedQuizWithTutor}
                          onRestartModule={() => void handleReturnAction('learn_again')}
                        />
                      )}
                    </AntiCheatWrapper>
                  )
                ) : (
                  <>
                    {currentSection?.explainer?.length ? (
                      <ModuleExplainer
                        key={sectionVideoId(moduleId, currentSection.section_id)}
                        videoId={sectionVideoId(moduleId, currentSection.section_id)}
                        moduleNumber={moduleDisplayNumber}
                        moduleTitle={currentSection.section_title}
                        scenes={currentSection.explainer}
                        kicker={sectionNumber ? `SECTION ${sectionNumber}` : moduleBadgeLabel.toUpperCase()}
                        badge={sectionNumber ?? moduleCode}
                      />
                    ) : null}
                    <div
                      id="section-reading-content"
                      className="section-content-html"
                      dangerouslySetInnerHTML={{
                        __html: DOMPurify.sanitize(contentHtml, {
                          USE_PROFILES: { html: true, svg: true, svgFilters: true },
                          ADD_ATTR: ['data-beat-idx'],
                        }),
                      }}
                    />
                  </>
                )}
              </div>
            </div>
            
            {/* AI Zone */}
            {currentSection && contentHtml && !loading && currentSection.aiPractice && (
              <AiZone 
                sectionTitle={currentSection.section_title}
                contentHtml={contentHtml}
                preGeneratedData={currentSection.aiPractice}
              />
            )}
          </>
        )}
      </div>

      {/* ─ Navigation bar ─ */}
      <div id="nav-bar" style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '14px 40px', background: 'var(--bg-alt)', borderTop: '1px solid var(--line-soft)',
        position: 'sticky', bottom: 0, zIndex: 10,
      }}>
        <button
          id="btn-prev"
          onClick={handlePrev}
          disabled={currentIdx === 0 && moduleId === 'm01'}
          style={{
            background: 'transparent', border: '1px solid var(--line)', color: 'var(--ink-soft)',
            padding: '9px 20px', borderRadius: 4, fontSize: 14, fontWeight: 600,
            cursor: 'pointer', fontFamily: '"Montserrat", sans-serif', transition: '0.15s',
            opacity: (currentIdx === 0 && moduleId === 'm01') ? 0.3 : 1,
          }}
          onMouseOver={e => { if (!(currentIdx === 0 && moduleId === 'm01')) e.currentTarget.style.borderColor = 'var(--accent-2)' }}
          onMouseOut={e => e.currentTarget.style.borderColor = 'var(--line)'}
        >
          ← Back
        </button>

        {/* Section dots */}
        <div id="nav-dots" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {moduleData?.sections.map((sec, idx) => (
            <div
              key={sec.section_id}
              style={{
                width: idx === currentIdx ? 22 : 7,
                height: 7, borderRadius: 4,
                background: idx === currentIdx ? 'var(--accent)' : idx < currentIdx ? '#94a3b8' : 'var(--line)',
                cursor: 'pointer', transition: 'all 0.25s ease',
              }}
              title={sec.section_title}
              onClick={() => {
                setCurrentIdx(idx)
                loadSectionContent(moduleId, moduleData.sections[idx].section_id)
                scrollLessonToTop()
              }}
            />
          ))}
        </div>

        <button
          id="btn-next"
          onClick={handleMarkDone}
          disabled={isKnowledgeCheck && !quizPassed}
          style={{
            background: 'var(--accent-2)', color: '#fff', border: 'none',
            padding: '9px 24px', borderRadius: 4, fontSize: 14, fontWeight: 700,
            cursor: isKnowledgeCheck && !quizPassed ? 'not-allowed' : 'pointer', fontFamily: '"Montserrat", sans-serif', letterSpacing: '0.02em', transition: '0.15s',
            opacity: isKnowledgeCheck && !quizPassed ? 0.5 : 1,
          }}
          onMouseOver={e => e.currentTarget.style.background = '#1e3a8a'}
          onMouseOut={e => e.currentTarget.style.background = 'var(--accent-2)'}
        >
          {isKnowledgeCheck && !quizPassed
            ? 'Pass assessment to continue'
            : currentIdx === (moduleData?.sections.length || 0) - 1 ? 'Finish Module →' : 'Continue →'}
        </button>
      </div>
    </div>
    
    {/* Voice Assistant Sidebar or Proctoring */}
    {currentSection?.section_title === 'Knowledge Check' ? (
      <div style={{ 
        width: '320px', 
        flexShrink: 0,
        minHeight: 0,
        overflowY: 'auto',
        borderLeft: '1px solid var(--line-soft)', 
        background: 'var(--bg-alt)',
        display: 'flex', 
        flexDirection: 'column', 
        padding: '24px' 
      }}>
        <h3 style={{ fontFamily: 'Montserrat', fontSize: 18, fontWeight: 600, color: 'var(--ink)' }}>Exam Integrity</h3>
        <p style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 8, marginBottom: 18, lineHeight: 1.5 }}>
          Your camera{desktop ? ' and desktop system lockdown are' : ' is'} active to ensure academic integrity. Please face the screen during the entire Knowledge Check.
        </p>

        {desktop && (
          <div
            style={{
              marginBottom: 18,
              padding: '14px 16px',
              borderRadius: 12,
              border: desktopLockedDown
                ? '1px solid rgba(16, 185, 129, 0.45)'
                : '1px solid rgba(245, 158, 11, 0.45)',
              background: desktopLockedDown
                ? 'rgba(16, 185, 129, 0.08)'
                : 'rgba(245, 158, 11, 0.08)',
              fontFamily: 'Montserrat, sans-serif',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, color: 'var(--ink)' }}>
                <span aria-hidden="true">{desktopLockedDown ? '🔒' : '🔓'}</span>
                <span>Desktop App Lockdown</span>
              </div>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: 999,
                  fontSize: 10,
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  background: desktopLockedDown ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 158, 11, 0.18)',
                  color: desktopLockedDown ? '#10b981' : '#d97706',
                }}
              >
                {desktopLockedDown ? 'Locked' : 'Unlocked'}
              </span>
            </div>

            <div style={{ display: 'grid', gap: 5, fontSize: 11.5, color: 'var(--ink-soft)', lineHeight: 1.4 }}>
              <div>
                {desktopLockedDown ? '✓' : '•'}{' '}
                {typeof navigator !== 'undefined' && /Win/i.test(navigator.platform || navigator.userAgent || '')
                  ? 'App Switcher (Alt+Tab), Taskbar & Win keys locked'
                  : 'App Switcher (Cmd+Tab), Dock & Menu Bar locked'}
              </div>
              <div>{desktopLockedDown ? '✓' : '•'} Screenshots &amp; screen recording blacked out</div>
              <div>{desktopLockedDown ? '✓' : '•'} Background AI, chat &amp; overlay apps isolated</div>
            </div>

            {!desktopLockedDown && (
              <button
                type="button"
                onClick={() => window.__UKATI_DESKTOP__?.setLockdown(true)}
                style={{
                  marginTop: 12,
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 8,
                  border: '1px solid rgba(16, 185, 129, 0.5)',
                  background: '#10b981',
                  color: '#ffffff',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: 'Montserrat, sans-serif',
                }}
              >
                Engage Desktop Lockdown
              </button>
            )}
          </div>
        )}

        {(isProctoringAgreed || config.gates.bypassIntegrityAgreement) ? (
          <>
            {proctorSessionId && !config.gates.bypassMobileCameraRequired && (
              <div style={{ marginBottom: 20 }}>
                <MobileDeviceStatus 
                  sessionId={proctorSessionId} 
                  onStatusChange={(s) => {
                    setMobileStatus(s)
                    if (s === 'live') setMobileMonitoringStarted(true)
                  }}
                  onMonitoringStarted={() => setMobileMonitoringStarted(true)}
                  onViolation={handleMobileProctoringViolation}
                  onSessionInvalid={handleInvalidProctorSession}
                />
              </div>
            )}
            {proctorSessionId && !proctorQrValue && mobileStatus !== 'live' && hardMobileIncidents.length === 0 && (
              <div style={{ marginBottom: 16, padding: 12, border: '1px solid #cbd5e1', borderRadius: 10 }}>
                <p style={{ fontSize: 12, margin: '0 0 8px' }}>Reinstalled UKATI Mobile or changed phones? Scan a fresh QR to pair again.</p>
                <button type="button" onClick={handleRegenerateQr} disabled={regeneratingQr}
                  style={{ width: '100%', padding: 10, border: 0, borderRadius: 8, background: '#2563eb', color: '#fff', cursor: 'pointer' }}>
                  {regeneratingQr ? 'Creating QR…' : 'Pair phone again'}
                </button>
                {qrRecoveryError && <p role="alert" style={{ color: '#dc2626', fontSize: 12 }}>{qrRecoveryError}</p>}
              </div>
            )}
            {combinedLockedIncidents.length > 0 && (
              <div
                role="alert"
                aria-live="assertive"
                style={{
                  display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 12,
                  padding: '12px 14px', borderRadius: 10,
                  border: '1px solid rgba(239, 68, 68, 0.55)', background: 'rgba(239, 68, 68, 0.12)',
                  color: '#ef4444', fontFamily: 'Montserrat, sans-serif',
                }}
              >
                <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>🛑</span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>
                    Monitoring Incident (Exam Locked)
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--ink)' }}>
                    {combinedLockedIncidents.map((incident, idx) => (
                      <div key={idx} style={{ marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, textTransform: 'capitalize' }}>[{incident.source}]</span> {incident.message}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            
            {combinedWarningIncidents.length > 0 && (
              <div
                role="alert"
                aria-live="polite"
                style={{
                  display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 20,
                  padding: '12px 14px', borderRadius: 10,
                  border: '1px solid rgba(245, 158, 11, 0.55)', background: 'rgba(245, 158, 11, 0.12)',
                  color: '#d97706', fontFamily: 'Montserrat, sans-serif',
                }}
              >
                <span aria-hidden="true" style={{ fontSize: 18, lineHeight: 1 }}>⚠️</span>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 4 }}>
                    Provisional Warning
                  </div>
                  <div style={{ fontSize: 12, lineHeight: 1.45, color: 'var(--ink)' }}>
                    {combinedWarningIncidents.map((incident, idx) => (
                      <div key={idx} style={{ marginBottom: 4 }}>
                        <span style={{ fontWeight: 700, textTransform: 'capitalize' }}>[{incident.source}]</span> {incident.message}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <ProctoringCamera 
              onViolation={handleProctoringViolation} 
              onIncidentsChange={handleLaptopProctoringIncidents}
              sessionId={proctorSessionId || undefined} 
              qrValue={proctorQrValue || undefined} 
              expiresAt={proctorExpiresAt || undefined}
              onRegenerateQr={mobileStatus === 'not_linked' ? handleRegenerateQr : undefined}
            />
          </>
        ) : (
          <div style={{
            background: 'rgba(15, 23, 42, 0.5)',
            border: '1px dashed #334155',
            borderRadius: '8px',
            padding: '24px',
            textAlign: 'center',
            fontSize: '12px',
            color: '#64748b',
            lineHeight: 1.4
          }}>
            Camera activation pending integrity agreement.
          </div>
        )}
      </div>
    ) : (
      <VoiceAssistantSidebar
        key={moduleId}
        containerProps={desktop ? {
          id: 'lesson-tutor',
          className: 'lesson-tutor-col',
          role: 'complementary',
          'aria-label': 'AI tutor',
          tabIndex: -1,
          onKeyDown: (e) => {
            if (e.key === 'Escape' && tutorPanel.layout === 'drawer' && tutorPanel.open) {
              tutorPanel.setOpen(false)
              document.getElementById('tutor-toggle')?.focus()
            }
          },
        } : undefined}
        suspended={desktop && !tutorPanel.open}
        moduleId={moduleId}
        moduleTitle={moduleData?.module_title}
        partNumber={partNumber}
        partTitle={partTitle}
        currentSection={currentSection ? {
          sectionId: currentSection.section_id,
          sectionTitle: currentSection.section_title,
          sectionOrder: currentSection.section_order,
        } : undefined}
        videos={lessonVideos}
        readyToStart={tutorReadyToStart}
        lessonMode={lessonMode}
        weakTopicsFocus={weakTopicsFocus}
        spokenResumeRecap={spokenResumeRecap}
        resetNonce={tutorResetNonce}
        onRequestTeachMode={() => setLessonMode('teach')}
      />
    )}
  </div>

</div>
  )
}
