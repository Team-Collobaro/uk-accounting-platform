'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { createClientComponentClient } from '@/lib/supabase'
import { apiFetch } from '@/lib/apiClient'
import { useSelectedCourse } from '@/components/SelectedCourseContext'
import {
  COURSES,
  COURSE_BY_ID,
  getCourseProgress,
  getCourseForCertificateTitle,
  getModuleCode,
  getPrerequisiteCourseChain,
  type CourseId,
} from '@/lib/courses'
import { Award, Lock, CheckCircle2, ShieldCheck, Download, Circle } from 'lucide-react'

interface CertificateRow {
  id: string
  course_title: string
  verification_code: string
  final_score: number
  completion_date: string
}

interface ProgressData {
  completedModules: string[]
  overallPercentage: number
  certificates: CertificateRow[]
}

export default function CertificatePage() {
  const router = useRouter()
  const supabase = createClientComponentClient()
  const { selectedCourseId, setSelectedCourseId } = useSelectedCourse()
  const [progress, setProgress] = useState<ProgressData | null>(null)
  const [studentName, setStudentName] = useState('')
  const [loading, setLoading] = useState(true)
  const [claimingId, setClaimingId] = useState<CourseId | null>(null)
  const [claimError, setClaimError] = useState<string | null>(null)

  const reloadProgress = async () => {
    const progressRes = await apiFetch('/api/progress')
    if (progressRes.ok) {
      setProgress(await progressRes.json() as ProgressData)
    }
  }

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      const [progressRes, studentRes] = await Promise.all([
        apiFetch('/api/progress'),
        supabase.from('students').select('name').eq('id', user.id).single(),
      ])

      if (studentRes.data) setStudentName(studentRes.data.name)
      if (progressRes.ok) {
        setProgress(await progressRes.json() as ProgressData)
      }
      setLoading(false)
    }
    void load()
  }, [router, supabase])

  useEffect(() => {
    if (loading) return
    const el = document.getElementById(`cert-course-${selectedCourseId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [selectedCourseId, loading])

  const handleClaimCertificate = async (courseId: CourseId) => {
    setClaimingId(courseId)
    setClaimError(null)
    try {
      const res = await apiFetch('/api/certificate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Unable to issue certificate')
      await reloadProgress()
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to issue certificate')
    } finally {
      setClaimingId(null)
    }
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 40, height: 40, border: '3px solid var(--border-subtle)', borderTopColor: 'var(--ac-gold)', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
        <style>{`@keyframes spin { 100% { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  const completedSet = new Set(progress?.completedModules ?? [])
  const progressByCourse: Record<CourseId, ReturnType<typeof getCourseProgress>> = {
    'uk-accounting': getCourseProgress('uk-accounting', completedSet),
    'uk-virtual-cfo': getCourseProgress('uk-virtual-cfo', completedSet),
    'uk-tax-investigations': getCourseProgress('uk-tax-investigations', completedSet),
  }

  const certByCourseId = new Map<CourseId, CertificateRow>()
  for (const cert of progress?.certificates ?? []) {
    const matchedCourse = getCourseForCertificateTitle(cert.course_title)
    if (!certByCourseId.has(matchedCourse.id)) {
      certByCourseId.set(matchedCourse.id, cert)
    }
  }

  return (
    <div style={{ minHeight: '100vh', padding: '40px 28px', maxWidth: 1000, margin: '0 auto', color: 'var(--text-primary)' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 32 }}>
        <div>
          <h1 style={{ fontWeight: 800, margin: '0 0 4px' }} className="text-2xl">My Certificates</h1>
          <p style={{ color: 'var(--text-tertiary)', margin: 0 }} className="text-small">
            Earn three independent, publicly verifiable qualifications as you progress through Course 1, Course 2, and Course 3
          </p>
        </div>
      </div>

      {claimError && (
        <div role="alert" style={{ marginBottom: 20, padding: '12px 16px', borderRadius: 12, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.35)', color: '#fca5a5', fontSize: 13 }}>
          {claimError}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
        {COURSES.map((course, idx) => {
          const cert = certByCourseId.get(course.id)
          const prog = progressByCourse[course.id]
          const isCfo = course.id === 'uk-virtual-cfo'
          const isTax = course.id === 'uk-tax-investigations'
          const accent = isTax ? '#2dd4bf' : isCfo ? '#D97757' : '#E8B84B'
          const accentSoft = isTax
            ? 'rgba(45,212,191,0.15)'
            : isCfo
            ? 'rgba(217,119,87,0.15)'
            : 'rgba(232,184,75,0.15)'
          const accentBorder = isTax
            ? 'rgba(45,212,191,0.38)'
            : isCfo
            ? 'rgba(217,119,87,0.38)'
            : 'rgba(232,184,75,0.35)'
          const prereqChain = getPrerequisiteCourseChain(course.id)
          const directPrereq = course.prerequisiteCourseId ? COURSE_BY_ID[course.prerequisiteCourseId] : null

          if (cert) {
            return (
              <motion.div
                key={course.id}
                id={`cert-course-${course.id}`}
                onClick={() => setSelectedCourseId(course.id)}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.1 }}
                style={{
                  background: 'var(--card-bg)',
                  border: selectedCourseId === course.id ? `2px solid ${accent}` : `1px solid ${accentBorder}`,
                  borderRadius: 24,
                  padding: '40px',
                  position: 'relative',
                  overflow: 'hidden',
                  boxShadow: 'var(--shadow-lg)',
                }}
              >
                <div style={{ position: 'absolute', top: -100, right: -100, width: 300, height: 300, borderRadius: '50%', background: `radial-gradient(circle, ${accentSoft} 0%, transparent 70%)`, pointerEvents: 'none' }} />

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', position: 'relative', zIndex: 1 }}>
                  <Award size={60} color={accent} style={{ marginBottom: 18 }} />

                  <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: 8 }} className="text-small">
                    Course {course.order} · Certificate of Completion
                  </p>
                  <h2 style={{ fontWeight: 800, color: accent, margin: '0 0 18px' }} className="text-3xl">
                    {cert.course_title || course.certificateTitle}
                  </h2>

                  <p style={{ color: 'var(--text-secondary)', marginBottom: 5 }} className="text-base">This certifies that</p>
                  <h3 style={{ fontWeight: 700, margin: '0 0 24px' }} className="text-3xl">{studentName}</h3>

                  <p style={{ color: 'var(--text-secondary)', maxWidth: 620, lineHeight: 1.6, marginBottom: 32 }} className="text-sm">
                    {course.certificateDescription}
                  </p>

                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', gap: 32, padding: '20px 36px', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 16, marginBottom: 28 }}>
                    <div>
                      <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', marginBottom: 4 }} className="text-tiny">FINAL SCORE</p>
                      <p style={{ fontWeight: 800, color: 'var(--ac-mint)', margin: 0 }} className="text-2xl">{cert.final_score}%</p>
                    </div>
                    <div style={{ width: 1, height: 38, background: 'var(--border-subtle)' }} />
                    <div>
                      <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', marginBottom: 4 }} className="text-tiny">ISSUED DATE</p>
                      <p style={{ fontWeight: 600, margin: 0 }} className="text-base">{new Date(cert.completion_date).toLocaleDateString('en-GB')}</p>
                    </div>
                    <div style={{ width: 1, height: 38, background: 'var(--border-subtle)' }} />
                    <div>
                      <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', marginBottom: 4 }} className="text-tiny">VERIFICATION ID</p>
                      <p style={{ fontFamily: 'monospace', margin: 0 }} className="text-sm">{cert.verification_code}</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Link href={`/verify/${cert.verification_code}`} style={{ textDecoration: 'none' }}>
                      <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 24px', background: accentSoft, border: `1px solid ${accentBorder}`, borderRadius: 12, color: accent, fontWeight: 700, cursor: 'pointer' }} className="text-sm">
                        <ShieldCheck size={18} /> Public Verify Link
                      </motion.button>
                    </Link>

                    <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                      onClick={() => window.print()}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 24px', background: 'var(--card-bg)', border: '1px solid var(--border-subtle)', borderRadius: 12, color: 'var(--text-primary)', fontWeight: 600, cursor: 'pointer' }} className="text-sm">
                      <Download size={18} /> Download / Print
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            )
          }

          return (
            <motion.div
              key={course.id}
              id={`cert-course-${course.id}`}
              onClick={() => setSelectedCourseId(course.id)}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              style={{
                background: selectedCourseId === course.id ? 'var(--bg-elevated)' : 'var(--card-bg)',
                border: selectedCourseId === course.id ? `1.5px solid ${accent}` : '1px solid var(--border-subtle)',
                borderRadius: 20,
                padding: '36px 32px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                cursor: 'pointer',
                transition: 'border-color 0.2s',
              }}
            >
              <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20, position: 'relative' }}>
                <Lock size={28} color="var(--text-tertiary)" />
                <div style={{ position: 'absolute', bottom: -4, right: -4, width: 30, height: 30, borderRadius: '50%', background: accentSoft, border: `1px solid ${accentBorder}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Award size={15} color={accent} />
                </div>
              </div>

              <span style={{ fontFamily: 'monospace', fontSize: 10.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: accent, fontWeight: 700, marginBottom: 6 }}>
                Course {course.order} Certificate
              </span>
              <h2 style={{ fontWeight: 700, margin: '0 0 10px' }} className="text-[21px]">
                {course.certificateTitle}
              </h2>
              <p style={{ color: 'var(--text-secondary)', maxWidth: 540, lineHeight: 1.6, margin: '0 0 26px' }} className="text-sm">
                {directPrereq && !prog.isUnlocked
                  ? `First complete Course ${directPrereq.order} (all ${directPrereq.moduleIds.length} modules) to unlock ${course.shortTitle}, then complete all ${prog.totalCount} modules and pass ${getModuleCode(course.finalModuleId)} with 70%+.`
                  : `Complete all ${prog.totalCount} modules in ${course.shortTitle} and achieve 70% or higher on the final assessment (${getModuleCode(course.finalModuleId)}).`}
              </p>

              <div style={{ width: '100%', maxWidth: 600, background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 16, padding: '22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <h3 style={{ fontWeight: 600, margin: 0 }} className="text-sm">Your Progress</h3>
                  <span style={{ fontFamily: 'monospace', color: accent }} className="text-small">{prog.completedCount} / {prog.totalCount} Modules</span>
                </div>

                <div style={{ height: 6, borderRadius: 6, background: 'var(--bg-base)', overflow: 'hidden', marginBottom: 20 }}>
                  <motion.div initial={{ width: 0 }} animate={{ width: `${prog.percentage}%` }} transition={{ duration: 1, delay: 0.25 }}
                    style={{
                      height: '100%',
                      background: isTax
                        ? 'linear-gradient(90deg, #2dd4bf, #0f766e)'
                        : isCfo
                        ? 'linear-gradient(90deg, #D97757, #E8B84B)'
                        : 'linear-gradient(90deg, #4ECDC4, #E8B84B)',
                    }} />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 11, textAlign: 'left' }}>
                  {prereqChain.map((prereq) => {
                    const prereqProg = progressByCourse[prereq.id]
                    return (
                      <div key={prereq.id} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        {prereqProg.isCompleted ? <CheckCircle2 size={18} color="var(--ac-mint)" /> : <Circle size={18} color="var(--text-tertiary)" />}
                        <span style={{ color: prereqProg.isCompleted ? 'var(--text-primary)' : 'var(--text-secondary)' }} className="text-sm">
                          Complete Course {prereq.order} — {prereq.shortTitle} ({prereqProg.completedCount}/{prereqProg.totalCount})
                        </span>
                      </div>
                    )
                  })}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {prog.isCompleted ? <CheckCircle2 size={18} color="var(--ac-mint)" /> : <Circle size={18} color="var(--text-tertiary)" />}
                    <span style={{ color: prog.isCompleted ? 'var(--text-primary)' : 'var(--text-secondary)' }} className="text-sm">
                      Complete all {prog.totalCount} modules in {course.shortTitle}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {completedSet.has(course.finalModuleId) ? <CheckCircle2 size={18} color="var(--ac-mint)" /> : <Circle size={18} color="var(--text-tertiary)" />}
                    <span style={{ color: completedSet.has(course.finalModuleId) ? 'var(--text-primary)' : 'var(--text-secondary)' }} className="text-sm">
                      Pass the final module quiz ({getModuleCode(course.finalModuleId)}) with 70%+
                    </span>
                  </div>
                </div>

                {prog.isCompleted && prog.isUnlocked && (
                  <button
                    type="button"
                    onClick={() => handleClaimCertificate(course.id)}
                    disabled={claimingId === course.id}
                    style={{
                      marginTop: 20,
                      width: '100%',
                      padding: '11px 18px',
                      borderRadius: 10,
                      border: 0,
                      background: isTax ? '#0f766e' : accent,
                      color: isCfo || isTax ? '#fff' : '#091820',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {claimingId === course.id ? 'Issuing certificate…' : `Issue ${course.shortTitle} Certificate`}
                  </button>
                )}
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
