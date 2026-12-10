'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { PublicQuizQuestion } from '@/types'
import { COURSE_BY_ID, type CourseId } from '@/lib/courses'
import ExamTools from '@/components/ExamTools'
import { apiFetch } from '@/lib/apiClient'
import './SecureQuiz.css'

interface QuizResult {
  score: number
  total: number
  percentage: number
  passed: boolean
  weakAreas?: string[]
  certificateEarned?: boolean
  certificateCourseTitle?: string | null
  unlockedCourseId?: CourseId | null
  explanations: Record<string, { correct: string; explanation: string; userAnswer: string }>
}

interface SecureQuizProps {
  moduleId: string
  moduleTitle: string
  alreadyPassed: boolean
  onPassed: () => void
  onReviewWithTutor?: (weakAreas: string[]) => void
  onRestartModule?: () => void
}

export default function SecureQuiz({
  moduleId,
  moduleTitle,
  alreadyPassed,
  onPassed,
  onReviewWithTutor,
  onRestartModule,
}: SecureQuizProps) {
  const [attemptId, setAttemptId] = useState<string | null>(null)
  const [questions, setQuestions] = useState<PublicQuizQuestion[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<QuizResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const startQuiz = async () => {
    setLoading(true)
    setError('')
    setResult(null)
    setAnswers({})
    try {
      const response = await apiFetch('/api/quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleId, moduleTitle, count: 10 }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Unable to create the assessment')
      setAttemptId(data.attemptId)
      setQuestions(data.questions)
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : 'Unable to create the assessment')
    } finally {
      setLoading(false)
    }
  }

  const submitQuiz = async () => {
    if (!attemptId || questions.some((question) => !answers[question.id])) return
    setSubmitting(true)
    setError('')
    try {
      const response = await apiFetch('/api/quiz/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attemptId, answers }),
      })
      const data = await response.json()
      if (!response.ok) {
        if ([404, 409, 410].includes(response.status)) {
          setAttemptId(null)
          setQuestions([])
          setAnswers({})
        }
        throw new Error(data.error || 'Unable to submit the assessment')
      }
      setResult(data as QuizResult)
      if (data.passed) onPassed()
      window.dispatchEvent(new Event('progress-updated'))
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to submit the assessment')
    } finally {
      setSubmitting(false)
    }
  }

  if (!attemptId || result) {
    return (
      <div className="secure-quiz secure-quiz-intro">
        {result ? (
          <>
            <p className={`secure-quiz-status ${result.passed ? 'passed' : 'failed'}`}>
              {result.passed ? 'Assessment passed' : 'Review and try again'}
            </p>
            <h3 className="secure-quiz-score">{result.percentage}%</h3>
            <p className="secure-quiz-copy">
              You answered {result.score} of {result.total} questions correctly. A score of 70% is required.
            </p>
            {!result.passed && (onReviewWithTutor || onRestartModule) && (
              <div
                style={{
                  margin: '16px auto 20px',
                  maxWidth: 540,
                  padding: '16px 20px',
                  borderRadius: 12,
                  background: 'rgba(79, 179, 196, 0.08)',
                  border: '1px solid rgba(79, 179, 196, 0.35)',
                  textAlign: 'left',
                }}
              >
                <p style={{ margin: '0 0 6px', fontWeight: 700, fontSize: 14, color: 'var(--text-primary)' }}>
                  Need a quick recap before your next attempt?
                </p>
                <p style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                  Alex can walk through the exact concepts you missed, or take you through this module from the beginning. Your next attempt will feature freshly shuffled questions.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {onReviewWithTutor && (
                    <button
                      type="button"
                      onClick={() => onReviewWithTutor(result.weakAreas ?? [])}
                      style={{
                        padding: '8px 14px',
                        borderRadius: 8,
                        border: 'none',
                        background: 'var(--accent)',
                        color: '#091820',
                        fontWeight: 700,
                        fontSize: 12.5,
                        cursor: 'pointer',
                      }}
                    >
                      Review missed topics with Alex →
                    </button>
                  )}
                  {onRestartModule && (
                    <button
                      type="button"
                      onClick={onRestartModule}
                      style={{
                        padding: '8px 14px',
                        borderRadius: 8,
                        border: '1px solid var(--border-medium)',
                        background: 'transparent',
                        color: 'var(--text-primary)',
                        fontWeight: 700,
                        fontSize: 12.5,
                        cursor: 'pointer',
                      }}
                    >
                      Learn this module again
                    </button>
                  )}
                </div>
              </div>
            )}
            {(result.certificateEarned || result.unlockedCourseId) && (
              <div
                style={{
                  margin: '16px auto 20px',
                  maxWidth: 540,
                  padding: '16px 20px',
                  borderRadius: 12,
                  background: 'linear-gradient(135deg, rgba(212,165,55,0.16), rgba(217,119,87,0.14))',
                  border: '1px solid rgba(212,165,55,0.45)',
                  textAlign: 'left',
                }}
              >
                {result.certificateEarned && (
                  <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: 14, color: 'var(--accent)' }}>
                    🏆 Certificate Unlocked: {result.certificateCourseTitle}
                  </p>
                )}
                {result.unlockedCourseId && (
                  <p style={{ margin: '0 0 12px', fontSize: 13.5, lineHeight: 1.5, color: 'var(--text-primary)' }}>
                    Congratulations! You have unlocked Course {COURSE_BY_ID[result.unlockedCourseId].order}: <strong>{COURSE_BY_ID[result.unlockedCourseId].title}</strong>.
                  </p>
                )}
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {result.certificateEarned && (
                    <Link
                      href="/certificate"
                      style={{
                        display: 'inline-block',
                        padding: '8px 14px',
                        borderRadius: 8,
                        background: 'var(--accent)',
                        color: '#091820',
                        fontWeight: 700,
                        fontSize: 12.5,
                        textDecoration: 'none',
                      }}
                    >
                      View Certificate →
                    </Link>
                  )}
                  {result.unlockedCourseId && (
                    <Link
                      href={`/course/${COURSE_BY_ID[result.unlockedCourseId].firstModuleId}`}
                      style={{
                        display: 'inline-block',
                        padding: '8px 14px',
                        borderRadius: 8,
                        background: result.unlockedCourseId === 'uk-tax-investigations' ? '#0f766e' : '#c25934',
                        color: '#ffffff',
                        fontWeight: 700,
                        fontSize: 12.5,
                        textDecoration: 'none',
                      }}
                    >
                      Start {COURSE_BY_ID[result.unlockedCourseId].shortTitle} →
                    </Link>
                  )}
                </div>
              </div>
            )}
            <div className="secure-quiz-review">
              {questions.map((question) => {
                const explanation = result.explanations[question.id]
                const correct = explanation?.userAnswer === explanation?.correct ||
                  explanation?.userAnswer?.trim().toUpperCase().startsWith(explanation?.correct?.trim().toUpperCase())
                return (
                  <div key={question.id} className={`secure-quiz-review-item ${correct ? 'correct' : 'incorrect'}`}>
                    <strong>{correct ? 'Correct' : `Correct answer: ${explanation?.correct}`}</strong>
                    <p>{explanation?.explanation}</p>
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <>
            <p className="secure-quiz-eyebrow">Secure knowledge check</p>
            <h3 className="secure-quiz-intro-title">{alreadyPassed ? 'Module already passed' : 'Ready to begin?'}</h3>
            <p className="secure-quiz-copy secure-quiz-intro-copy">
              {alreadyPassed
                ? 'Your module completion is saved. You may retake this assessment for practice.'
                : 'Answer the multiple-choice questions in a 45-minute attempt. Score 70% or more to complete this module.'}
            </p>
          </>
        )}
        {error && <p role="alert" className="secure-quiz-error">{error}</p>}
        <button
          className="secure-quiz-primary-button"
          type="button"
          onClick={startQuiz}
          disabled={loading}
        >
          {loading ? 'Preparing questions…' : result ? 'Start a new attempt' : alreadyPassed ? 'Retake assessment' : 'Start assessment'}
        </button>
      </div>
    )
  }

  const allAnswered = questions.every((question) => Boolean(answers[question.id]))
  return (
    <div className="secure-quiz secure-quiz-active">
      <div className="secure-quiz-heading">
        <div>
          <p className="secure-quiz-eyebrow">Secure knowledge check</p>
          <h3>{moduleTitle}</h3>
        </div>
        <span className="secure-quiz-progress">{Object.keys(answers).length}/{questions.length} answered</span>
      </div>
      <ExamTools />
      <div className="secure-quiz-questions">
        {questions.map((question, questionIndex) => (
          <fieldset key={question.id} className="secure-quiz-question">
            <legend><span>{questionIndex + 1}</span>{question.question}</legend>
            <div className="secure-quiz-options">
              {question.options.map((option) => (
                <label key={option} className={answers[question.id] === option ? 'selected' : ''}>
                  <input
                    type="radio"
                    name={question.id}
                    value={option}
                    checked={answers[question.id] === option}
                    onChange={() => setAnswers((current) => ({ ...current, [question.id]: option }))}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      {error && <p role="alert" className="secure-quiz-error">{error}</p>}
      <button
        className="secure-quiz-primary-button secure-quiz-submit"
        type="button"
        onClick={submitQuiz}
        disabled={!allAnswered || submitting}
      >
        {submitting ? 'Submitting…' : allAnswered ? 'Submit assessment' : 'Answer every question to submit'}
      </button>
    </div>
  )
}
