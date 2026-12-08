'use client'

import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { startLocalTts } from '@/lib/localTts'
import { startOutputClock } from '@/lib/lipSync'

interface ModuleCountdownProps {
  moduleNumber: number | string
  moduleLabel?: string
  moduleTitle: string
  onComplete: (info: { skipped: boolean }) => void
}

interface CountdownStep {
  key: string
  numeral?: string
  headline: string
  subtext?: string
  durationMs: number
  breathScale: number
}

const STEPS: CountdownStep[] = [
  {
    key: 'step-3',
    numeral: '3',
    headline: "Let's get ready to study",
    durationMs: 1400,
    breathScale: 0.96,
  },
  {
    key: 'step-2',
    numeral: '2',
    headline: "You've got this",
    durationMs: 1400,
    breathScale: 1.03,
  },
  {
    key: 'step-1',
    numeral: '1',
    headline: "Let's take a breath",
    durationMs: 1700,
    breathScale: 1.14,
  },
  {
    key: 'step-go',
    headline: "Let's focus and finish this module.",
    subtext: 'Your AI Tutor is beginning now',
    durationMs: 1850,
    breathScale: 1.22,
  },
]

const EASE_CALM: [number, number, number, number] = [0.22, 1, 0.36, 1]

export default function ModuleCountdown({
  moduleNumber,
  moduleLabel,
  moduleTitle,
  onComplete,
}: ModuleCountdownProps) {
  const reduceMotion = useReducedMotion() ?? false
  const titleId = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closingRef = useRef(false)
  const completedRef = useRef(false)
  const closeTimerRef = useRef<number | undefined>(undefined)
  const onCompleteRef = useRef(onComplete)
  onCompleteRef.current = onComplete

  const [stepIndex, setStepIndex] = useState(0)

  const notifyComplete = useCallback((skipped: boolean) => {
    if (completedRef.current) return
    completedRef.current = true
    onCompleteRef.current({ skipped })
  }, [])

  const finish = useCallback((skipped: boolean) => {
    if (closingRef.current) return
    closingRef.current = true
    if (skipped) startOutputClock()

    const dialog = dialogRef.current
    if (!dialog || !dialog.open) {
      notifyComplete(skipped)
      return
    }

    // Trigger soft fade-out while staying in the top layer, then close cleanly
    dialog.setAttribute('data-closing', skipped ? 'fast' : 'soft')
    const exitMs = reduceMotion ? 120 : (skipped ? 240 : 460)
    window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      if (dialog.open) {
        dialog.close(skipped ? 'skip' : 'done')
      }
      dialog.removeAttribute('data-closing')
      notifyComplete(skipped)
    }, exitMs)
  }, [notifyComplete, reduceMotion])

  // Warm up on-device neural voice during the countdown so the tutor starts without a pause
  useEffect(() => {
    startLocalTts()
  }, [])

  // Open the native modal dialog on mount and route Esc / native close through the soft exit
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    dialog.removeAttribute('data-closing')
    if (!dialog.open) {
      try {
        dialog.showModal()
      } catch {
        // Fallback if already open in React StrictMode remount
      }
    }

    const handleCancel = (e: Event) => {
      e.preventDefault()
      finish(true)
    }

    const handleClose = () => {
      // Ignore a stale queued close event if React StrictMode already re-opened the dialog
      if (dialog.open) return
      const value = dialog.returnValue
      dialog.returnValue = ''
      notifyComplete(value !== 'done')
    }

    dialog.addEventListener('cancel', handleCancel)
    dialog.addEventListener('close', handleClose)
    return () => {
      window.clearTimeout(closeTimerRef.current)
      dialog.removeEventListener('cancel', handleCancel)
      dialog.removeEventListener('close', handleClose)
      if (dialog.open) dialog.close()
    }
  }, [finish, notifyComplete])

  // Advance calmly through 3 → 2 → 1 → Focus message, then dissolve into the lesson
  useEffect(() => {
    if (closingRef.current) return
    const step = STEPS[stepIndex]
    if (!step) return
    const timer = window.setTimeout(() => {
      if (stepIndex < STEPS.length - 1) {
        setStepIndex((prev) => prev + 1)
      } else {
        finish(false)
      }
    }, step.durationMs)
    return () => window.clearTimeout(timer)
  }, [stepIndex, finish])

  const step = STEPS[stepIndex] ?? STEPS[STEPS.length - 1]
  const isFinal = !step.numeral
  const progressPct = ((stepIndex + 1) / STEPS.length) * 100

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="module-countdown-dialog"
      onPointerDown={() => startOutputClock()}
      {...({ closedby: 'closerequest' } as Record<string, string>)}
    >
      <div className="module-countdown-stage">
        {/* Soft ambient breathing aura */}
        <div className="module-countdown-atmosphere" aria-hidden="true">
          <motion.div
            className={`module-countdown-aura ${isFinal ? 'is-warm' : ''}`}
            animate={reduceMotion ? undefined : {
              scale: step.breathScale,
              opacity: isFinal ? 0.95 : 0.78,
            }}
            transition={{ duration: 1.3, ease: EASE_CALM }}
          />
          <motion.div
            className={`module-countdown-halo ${isFinal ? 'is-warm' : ''}`}
            animate={reduceMotion ? undefined : {
              scale: step.breathScale * 1.04,
              opacity: isFinal ? 0.45 : 0.28,
            }}
            transition={{ duration: 1.35, ease: EASE_CALM }}
          />
        </div>

        {/* Quiet top module caption */}
        <p className="module-countdown-kicker">
          {moduleLabel ?? `Module ${moduleNumber}`}
          {moduleTitle ? ` · ${moduleTitle}` : ''}
        </p>

        {/* Uncluttered central focus cue */}
        <div className="module-countdown-center" aria-live="polite" aria-atomic="true">
          <AnimatePresence mode="wait">
            <motion.div
              key={step.key}
              className="module-countdown-beat"
              initial={reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.96, filter: 'blur(8px)' }}
              animate={reduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -10, scale: 1.02, filter: 'blur(6px)' }}
              transition={{ duration: reduceMotion ? 0.16 : 0.48, ease: EASE_CALM }}
            >
              {step.numeral && (
                <div className="module-countdown-numeral" aria-hidden="true">
                  {step.numeral}
                </div>
              )}

              <h1
                id={titleId}
                className={`module-countdown-headline ${isFinal ? 'is-final' : ''}`}
              >
                {step.headline}
              </h1>

              {step.subtext && (
                <p className="module-countdown-subtext">{step.subtext}</p>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Hairline progress & quiet skip */}
        <div className="module-countdown-footer">
          <div className="module-countdown-track" aria-hidden="true">
            <div
              className="module-countdown-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <button
            type="button"
            className="module-countdown-skip"
            onClick={() => finish(true)}
          >
            Skip
          </button>
        </div>
      </div>
    </dialog>
  )
}
