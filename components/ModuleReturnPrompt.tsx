'use client'

import React from 'react'
import { ArrowRight, BookOpen, CheckCircle2, ClipboardCheck, RotateCcw, Sparkles } from 'lucide-react'
import type { ModuleReturnState } from '@/lib/moduleReturnState'

export type ModuleReturnAction =
  | 'resume'
  | 'learn_again'
  | 'browse'
  | 'review_weak'
  | 'go_quiz'

interface ModuleReturnPromptProps {
  moduleCode: string
  moduleTitle: string
  returnState: ModuleReturnState
  hasQuizSection: boolean
  busyAction?: ModuleReturnAction | null
  onAction: (action: ModuleReturnAction) => void
}

export default function ModuleReturnPrompt({
  moduleCode,
  moduleTitle,
  returnState,
  hasQuizSection,
  busyAction = null,
  onAction,
}: ModuleReturnPromptProps) {
  const isCompleted = returnState.kind === 'completed'
  const isFailedQuiz = returnState.kind === 'failed_quiz'
  const allLessonsDone = returnState.allLessonSectionsDone
  const disabled = busyAction !== null

  const eyebrow = isCompleted
    ? `MODULE COMPLETED · ${moduleCode}`
    : isFailedQuiz
    ? `KNOWLEDGE CHECK REVIEW · ${moduleCode}`
    : `WELCOME BACK · ${moduleCode}`

  const heading = isCompleted
    ? 'Do you want to learn this module again?'
    : isFailedQuiz
    ? 'Ready to strengthen this module before retrying?'
    : allLessonsDone
    ? 'Ready for your Knowledge Check, or want to learn again?'
    : 'Continue where you left off, or learn this module again?'

  const subtitle = isCompleted
    ? `You've already passed ${moduleCode} · ${moduleTitle}${returnState.lastQuizPercentage !== null ? ` (${returnState.lastQuizPercentage}%)` : ''}. Your completion and certificate stay safely saved even if you revise from the start.`
    : isFailedQuiz
    ? `Your last Knowledge Check was ${returnState.lastQuizPercentage ?? 0}% (70% is needed to pass). Alex can walk through what you missed or teach ${moduleCode} again from Section 1.`
    : allLessonsDone
    ? `You've finished all ${returnState.lessonSectionCount} lesson sections of ${moduleCode} · ${moduleTitle}. Only the Knowledge Check remains.`
    : `You reached ${returnState.resumeSectionTitle ?? 'your last section'}${
        returnState.resumeBeatIdx !== null && returnState.resumeTotalBeats
          ? ` · Step ${Math.min(returnState.resumeBeatIdx + 1, returnState.resumeTotalBeats)} of ${returnState.resumeTotalBeats}`
          : ''
      } in ${moduleCode} · ${moduleTitle}.`

  const accentColor = isCompleted ? '#3dd68c' : isFailedQuiz ? '#f59e0b' : 'var(--ac-cyan, #4fb3c4)'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="module-return-title"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        background: 'rgba(6, 16, 24, 0.76)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        fontFamily: '"Montserrat", system-ui, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 520,
          borderRadius: 20,
          padding: '28px 28px 24px',
          background: 'var(--bg-alt, #0c1f2b)',
          border: '1px solid var(--border-medium, rgba(255,255,255,0.14))',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.45)',
          color: 'var(--text-primary, #e8f1f5)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 11,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: isCompleted
                ? 'rgba(61, 214, 140, 0.14)'
                : isFailedQuiz
                ? 'rgba(245, 158, 11, 0.14)'
                : 'rgba(79, 179, 196, 0.14)',
              border: `1px solid ${
                isCompleted
                  ? 'rgba(61, 214, 140, 0.35)'
                  : isFailedQuiz
                  ? 'rgba(245, 158, 11, 0.35)'
                  : 'rgba(79, 179, 196, 0.35)'
              }`,
              color: accentColor,
              flexShrink: 0,
            }}
          >
            {isCompleted ? (
              <CheckCircle2 size={20} />
            ) : isFailedQuiz ? (
              <Sparkles size={19} />
            ) : (
              <BookOpen size={19} />
            )}
          </div>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              color: accentColor,
            }}
          >
            {eyebrow}
          </span>
        </div>

        <h2
          id="module-return-title"
          style={{
            margin: '0 0 10px',
            fontSize: 21,
            fontWeight: 800,
            lineHeight: 1.25,
            letterSpacing: '-0.015em',
            color: 'var(--text-primary, #e8f1f5)',
          }}
        >
          {heading}
        </h2>

        <p
          style={{
            margin: '0 0 18px',
            fontSize: 14,
            lineHeight: 1.6,
            color: 'var(--text-secondary, #9db4c0)',
            fontFamily: '"Source Sans 3", system-ui, sans-serif',
          }}
        >
          {subtitle}
        </p>

        {isFailedQuiz && returnState.failedWeakAreas.length > 0 && (
          <div style={{ marginBottom: 18 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--text-tertiary, #7f97a4)',
                marginBottom: 7,
              }}
            >
              Areas to tighten up
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {returnState.failedWeakAreas.map((topic) => (
                <span
                  key={topic}
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    padding: '4px 10px',
                    borderRadius: 999,
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    color: '#f59e0b',
                  }}
                >
                  {topic}
                </span>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {isCompleted ? (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction('learn_again')}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: 'none',
                  background: 'linear-gradient(135deg, #e2b547, #b88a22)',
                  color: '#0a1a21',
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: disabled ? 'wait' : 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <RotateCcw size={15} />
                  {busyAction === 'learn_again' ? 'Resetting walkthrough…' : 'Yes, learn this module again with Alex'}
                </span>
                <ArrowRight size={15} />
              </button>

              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction('browse')}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '12px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border-medium, rgba(255,255,255,0.16))',
                  background: 'var(--bg-surface, rgba(255,255,255,0.04))',
                  color: 'var(--text-primary, #e8f1f5)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: disabled ? 'wait' : 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <BookOpen size={15} />
                  No thanks — just read &amp; reference notes
                </span>
                <ArrowRight size={14} style={{ opacity: 0.7 }} />
              </button>

              {hasQuizSection && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAction('go_quiz')}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--ac-cyan, #4fb3c4)',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: disabled ? 'wait' : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <ClipboardCheck size={14} />
                  Practice Knowledge Check
                </button>
              )}
            </>
          ) : isFailedQuiz ? (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction('review_weak')}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: 'none',
                  background: 'linear-gradient(135deg, #e2b547, #b88a22)',
                  color: '#0a1a21',
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: disabled ? 'wait' : 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={15} />
                  Review missed topics with Alex
                </span>
                <ArrowRight size={15} />
              </button>

              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction('learn_again')}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '12px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border-medium, rgba(255,255,255,0.16))',
                  background: 'var(--bg-surface, rgba(255,255,255,0.04))',
                  color: 'var(--text-primary, #e8f1f5)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: disabled ? 'wait' : 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <RotateCcw size={15} />
                  {busyAction === 'learn_again' ? 'Resetting walkthrough…' : 'Learn this module again from Section 1'}
                </span>
                <ArrowRight size={14} style={{ opacity: 0.7 }} />
              </button>

              {hasQuizSection && (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAction('go_quiz')}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--ac-cyan, #4fb3c4)',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: disabled ? 'wait' : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <ClipboardCheck size={14} />
                  Retry Knowledge Check directly
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction(allLessonsDone && hasQuizSection ? 'go_quiz' : 'resume')}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '13px 16px',
                  borderRadius: 12,
                  border: 'none',
                  background: 'linear-gradient(135deg, #e2b547, #b88a22)',
                  color: '#0a1a21',
                  fontSize: 13.5,
                  fontWeight: 800,
                  cursor: disabled ? 'wait' : 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {allLessonsDone && hasQuizSection ? <ClipboardCheck size={15} /> : <BookOpen size={15} />}
                  {allLessonsDone && hasQuizSection ? 'Go to Knowledge Check' : 'Resume where I left off'}
                </span>
                <ArrowRight size={15} />
              </button>

              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction('learn_again')}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '12px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--border-medium, rgba(255,255,255,0.16))',
                  background: 'var(--bg-surface, rgba(255,255,255,0.04))',
                  color: 'var(--text-primary, #e8f1f5)',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: disabled ? 'wait' : 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <RotateCcw size={15} />
                  {busyAction === 'learn_again' ? 'Resetting walkthrough…' : 'Learn this module again from Section 1'}
                </span>
                <ArrowRight size={14} style={{ opacity: 0.7 }} />
              </button>

              <button
                type="button"
                disabled={disabled}
                onClick={() => onAction('browse')}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: '10px 14px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--ac-cyan, #4fb3c4)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: disabled ? 'wait' : 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                Just read &amp; reference quietly
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
