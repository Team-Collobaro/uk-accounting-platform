'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { createClientComponentClient } from '@/lib/supabase'
import { apiFetch } from '@/lib/apiClient'
import { useSelectedCourse } from '@/components/SelectedCourseContext'
import {
  ALL_MODULE_TITLES,
  getCourseProgress,
  getModuleCode,
} from '@/lib/courses'
import {
  CheckCircle2, Brain, Target, Zap, AlertTriangle, Lock,
} from 'lucide-react'

interface ProgressData {
  completedModules: string[]
  overallPercentage: number
  avgQuizScore: number
  weakTopics: string[]
  quizResults: Array<{ id: string; module_id: string; score: number; percentage: number; passed: boolean; completed_at: string }>
}

function ProgressRing({ pct, color, size = 120 }: { pct: number; color: string; size?: number }) {
  const r = (size - 14) / 2
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={7} />
      <motion.circle
        cx={size/2} cy={size/2} r={r} fill="none"
        stroke={color} strokeWidth={7} strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: circ - dash }}
        transition={{ duration: 1.4, ease: 'easeOut', delay: 0.3 }}
        style={{ filter: `drop-shadow(0 0 10px ${color})` }}
      />
    </svg>
  )
}

export default function ProgressPage() {
  const router = useRouter()
  const supabase = createClientComponentClient()
  const { selectedCourseId, setSelectedCourseId } = useSelectedCourse()
  const [progress, setProgress] = useState<ProgressData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }
      const res = await apiFetch('/api/progress')
      if (res.ok) {
        setProgress(await res.json() as ProgressData)
      }
      setLoading(false)
    }
    void load()
  }, [router, supabase])

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 40, height: 40, border: '3px solid var(--border-subtle)', borderTopColor: 'var(--ac-mint)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  const completedSet = new Set(progress?.completedModules ?? [])
  const c1 = getCourseProgress('uk-accounting', completedSet)
  const c2 = getCourseProgress('uk-virtual-cfo', completedSet)
  const c3 = getCourseProgress('uk-tax-investigations', completedSet)
  const avgScore = progress?.avgQuizScore ?? 0

  return (
    <div style={{ minHeight: '100vh', padding: '40px 28px', maxWidth: 1400, margin: '0 auto', color: 'var(--text-primary)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 30 }}>
        <div>
          <h1 style={{ fontWeight: 800, margin: '0 0 4px' }} className="text-2xl">Progress &amp; Analytics</h1>
          <p style={{ color: 'var(--text-tertiary)', margin: 0 }} className="text-small">Track your completion separately for each course</p>
        </div>
      </div>

      {/* Course 1, Course 2, Course 3, and Avg Quiz Score rings */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 20, marginBottom: 30 }}>
        {/* Course 1 Completion */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
          onClick={() => setSelectedCourseId('uk-accounting')}
          style={{ background: selectedCourseId === 'uk-accounting' ? 'var(--bg-elevated)' : 'var(--card-bg)', border: selectedCourseId === 'uk-accounting' ? '1.5px solid var(--ac-cyan)' : '1px solid var(--border-subtle)', borderRadius: 16, padding: '24px', display: 'flex', alignItems: 'center', gap: 20, cursor: 'pointer', transition: 'border-color 0.2s' }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <ProgressRing pct={c1.percentage} color="var(--ac-cyan)" size={96} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontWeight: 800, color: 'var(--ac-cyan)' }} className="text-lg">{c1.percentage}%</span>
            </div>
          </div>
          <div>
            <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', letterSpacing: '0.1em', marginBottom: 4 }} className="text-tiny">COURSE 1 · UK ACCOUNTING</p>
            <h2 style={{ fontWeight: 800, margin: '0 0 6px' }} className="text-3xl">{c1.completedCount} <span style={{ fontWeight: 500, color: 'var(--text-tertiary)' }} className="text-base">/ 87</span></h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }} className="text-small">
              {c1.isCompleted ? 'Completed' : 'modules completed'}
            </p>
          </div>
        </motion.div>

        {/* Course 2 Completion (Separate Locked Course) */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          onClick={() => setSelectedCourseId('uk-virtual-cfo')}
          style={{ background: selectedCourseId === 'uk-virtual-cfo' ? 'var(--bg-elevated)' : 'var(--card-bg)', border: selectedCourseId === 'uk-virtual-cfo' ? '1.5px solid #D97757' : '1px solid var(--border-subtle)', borderRadius: 16, padding: '24px', display: 'flex', alignItems: 'center', gap: 20, opacity: c2.isUnlocked ? 1 : 0.85, cursor: 'pointer', transition: 'border-color 0.2s' }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <ProgressRing pct={c2.percentage} color="#D97757" size={96} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {c2.isUnlocked ? (
                <span style={{ fontWeight: 800, color: '#D97757' }} className="text-lg">{c2.percentage}%</span>
              ) : (
                <Lock size={22} color="var(--text-tertiary)" />
              )}
            </div>
          </div>
          <div>
            <p style={{ fontFamily: 'monospace', color: '#D97757', letterSpacing: '0.1em', marginBottom: 4 }} className="text-tiny">COURSE 2 · VIRTUAL CFO</p>
            <h2 style={{ fontWeight: 800, margin: '0 0 6px' }} className="text-3xl">{c2.completedCount} <span style={{ fontWeight: 500, color: 'var(--text-tertiary)' }} className="text-base">/ 29</span></h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }} className="text-small">
              {!c2.isUnlocked ? 'Locked until Course 1 (87/87) complete' : c2.isCompleted ? 'Completed' : 'modules completed'}
            </p>
          </div>
        </motion.div>

        {/* Course 3 Completion (Separate Locked Course) */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          onClick={() => setSelectedCourseId('uk-tax-investigations')}
          style={{ background: selectedCourseId === 'uk-tax-investigations' ? 'var(--bg-elevated)' : 'var(--card-bg)', border: selectedCourseId === 'uk-tax-investigations' ? '1.5px solid #2dd4bf' : '1px solid var(--border-subtle)', borderRadius: 16, padding: '24px', display: 'flex', alignItems: 'center', gap: 20, opacity: c3.isUnlocked ? 1 : 0.85, cursor: 'pointer', transition: 'border-color 0.2s' }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <ProgressRing pct={c3.percentage} color="#2dd4bf" size={96} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {c3.isUnlocked ? (
                <span style={{ fontWeight: 800, color: '#2dd4bf' }} className="text-lg">{c3.percentage}%</span>
              ) : (
                <Lock size={22} color="var(--text-tertiary)" />
              )}
            </div>
          </div>
          <div>
            <p style={{ fontFamily: 'monospace', color: '#2dd4bf', letterSpacing: '0.1em', marginBottom: 4 }} className="text-tiny">COURSE 3 · TAX INVESTIGATIONS</p>
            <h2 style={{ fontWeight: 800, margin: '0 0 6px' }} className="text-3xl">{c3.completedCount} <span style={{ fontWeight: 500, color: 'var(--text-tertiary)' }} className="text-base">/ 20</span></h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }} className="text-small">
              {!c3.isUnlocked ? 'Locked until Course 2 (29/29) complete' : c3.isCompleted ? 'Completed' : 'modules completed'}
            </p>
          </div>
        </motion.div>

        {/* Avg Quiz Score */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
          style={{ background: 'var(--card-bg)', border: '1px solid var(--border-subtle)', borderRadius: 16, padding: '24px', display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <ProgressRing pct={avgScore} color="var(--ac-mint)" size={96} />
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontWeight: 800, color: 'var(--ac-mint)' }} className="text-lg">{Math.round(avgScore)}%</span>
            </div>
          </div>
          <div>
            <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', letterSpacing: '0.1em', marginBottom: 4 }} className="text-tiny">AVG QUIZ SCORE</p>
            <h2 style={{ fontWeight: 800, margin: '0 0 6px', color: 'var(--ac-mint)' }} className="text-3xl">{Math.round(avgScore)}%</h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }} className="text-small">across all taken quizzes</p>
          </div>
        </motion.div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 20 }}>
        {/* Weak Topics / Focus Areas */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
          style={{ background: 'var(--card-bg)', border: '1px solid var(--border-subtle)', borderRadius: 16, padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <Target size={18} color="var(--ac-rose)" />
            <h2 style={{ fontWeight: 700, margin: 0 }} className="text-base">Focus Areas</h2>
          </div>

          {progress?.weakTopics && progress.weakTopics.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {progress.weakTopics.map((topic, i) => (
                <div key={i} style={{ padding: '12px 16px', background: 'rgba(232,80,122,0.08)', border: '1px solid rgba(232,80,122,0.2)', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 12 }}>
                  <AlertTriangle size={14} color="var(--ac-rose)" />
                  <span style={{ color: 'var(--text-primary)', fontWeight: 500 }} className="text-small">{topic}</span>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: '30px 0', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              <CheckCircle2 size={30} color="var(--ac-mint)" style={{ margin: '0 auto 10px', opacity: 0.5 }} />
              <p style={{ margin: 0 }} className="text-small">No weak areas identified yet. Great job!</p>
            </div>
          )}
        </motion.div>

        {/* Recent Quiz Results */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
          style={{ background: 'var(--card-bg)', border: '1px solid var(--border-subtle)', borderRadius: 16, padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <Zap size={18} color="var(--ac-gold)" />
            <h2 style={{ fontWeight: 700, margin: 0 }} className="text-base">Recent Quizzes</h2>
          </div>

          {progress?.quizResults && progress.quizResults.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {progress.quizResults.slice(0, 8).map(quiz => {
                const isPass = quiz.passed
                const color = isPass ? 'var(--ac-mint)' : 'var(--ac-rose)'
                return (
                  <div key={quiz.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: color, boxShadow: `0 0 8px ${color}` }} />
                      <div>
                        <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', marginBottom: 2 }} className="text-tiny">{getModuleCode(quiz.module_id)}</p>
                        <p style={{ fontWeight: 600, margin: 0 }} className="text-small">{ALL_MODULE_TITLES[quiz.module_id] ?? 'Module Quiz'}</p>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontWeight: 800, color: color, margin: '0 0 2px' }} className="text-base">{quiz.percentage}%</p>
                      <p style={{ color: 'var(--text-tertiary)' }} className="text-micro">{new Date(quiz.completed_at).toLocaleDateString()}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div style={{ padding: '30px 0', textAlign: 'center', color: 'var(--text-tertiary)' }}>
              <Brain size={30} style={{ margin: '0 auto 10px', opacity: 0.3 }} />
              <p style={{ margin: 0 }} className="text-small">You haven&apos;t taken any quizzes yet.</p>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  )
}
