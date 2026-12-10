'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { createClientComponentClient } from '@/lib/supabase'
import { apiFetch } from '@/lib/apiClient'
import { isTauri } from '@/lib/platform'
import { useClientKind } from '@/lib/useClientKind'
import { createDashboardLoader, type DashboardLoader } from '@/lib/dashboardLoader'
import DesktopDashboard, { DesktopDashboardLoading } from '@/components/desktop/DesktopDashboard'
import BlurText from '@/components/reactbits/BlurText'
import CountUp from '@/components/reactbits/CountUp'
import { useSelectedCourse } from '@/components/SelectedCourseContext'
import {
  COURSES,
  COURSE_BY_ID,
  ALL_MODULE_TITLES,
  getCourseProgress,
  getModuleCode,
  getPrerequisiteCourseChain,
  canOpenModuleFromCompletedSet,
  type CourseId,
  type CoursePartDefinition,
} from '@/lib/courses'
import {
  BookOpen, Award, TrendingUp, Clock,
  CheckCircle2, Circle, Lock, ChevronRight,
  AlertCircle, ChevronDown, ChevronUp,
  Flame, Target, Play, ArrowRight, Star, Trophy, Rocket,
  BookMarked, Coffee, Lightbulb, Sparkles, Shield, Download, Laptop,
} from 'lucide-react'
import { desktopAppDownload } from '@/lib/desktopAppDownload'

const MOTIVATIONAL = [
  { icon: Coffee,    text: 'One module a day keeps the confusion away.' },
  { icon: Lightbulb, text: 'Alex is ready to guide you through any topic.' },
  { icon: Rocket,    text: 'The UK\'s best accounting minds started exactly here.' },
  { icon: Star,      text: 'Consistency beats intensity — keep your streak going.' },
]

interface ProgressData {
  completedModules: string[]
  overallPercentage: number
  avgQuizScore: number
  quizResults?: unknown[]
  nextRecommendedModule: string
  certificates: Array<{ id: string; course_title?: string; verification_code: string; final_score: number; completion_date: string }>
}

// ─── Celebration particle burst ──────────────────────────────────────────────
function CelebrationBurst({ active }: { active: boolean }) {
  if (!active) return null
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 200 }}>
      {Array.from({ length: 20 }, (_, i) => {
        const angle = (i / 20) * 360
        const dist = 80 + Math.random() * 120
        const colors = ['#4ECDC4', '#9B6FD0', '#52D98B', '#E8B84B', '#E87B6F']
        return (
          <motion.div key={i}
            initial={{ x: '50vw', y: '50vh', scale: 0, opacity: 1 }}
            animate={{
              x: `calc(50vw + ${Math.cos(angle * Math.PI / 180) * dist}px)`,
              y: `calc(50vh + ${Math.sin(angle * Math.PI / 180) * dist}px)`,
              scale: [0, 1.2, 0],
              opacity: [1, 1, 0],
            }}
            transition={{ duration: 1.2, ease: 'easeOut', delay: i * 0.03 }}
            style={{
              position: 'absolute', width: 8, height: 8, borderRadius: '50%',
              background: colors[i % colors.length],
              boxShadow: `0 0 8px ${colors[i % colors.length]}`,
            }}
          />
        )
      })}
    </div>
  )
}

// ─── Progress ring ────────────────────────────────────────────────────────────
function ProgressRing({ pct, color, size = 88 }: { pct: number; color: string; size?: number }) {
  const r = (size - 10) / 2
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={5} />
      <motion.circle
        cx={size/2} cy={size/2} r={r} fill="none"
        stroke={color} strokeWidth={5} strokeLinecap="round"
        strokeDasharray={circ}
        initial={{ strokeDashoffset: circ }}
        animate={{ strokeDashoffset: circ - dash }}
        transition={{ duration: 1.4, ease: 'easeOut', delay: 0.3 }}
        style={{ filter: `drop-shadow(0 0 8px ${color})` }}
      />
    </svg>
  )
}

// ─── Stat card ────────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, countTo, color, delay, suffix }: {
  icon: React.ElementType; label: string; value: string; countTo?: number; color: string; delay: number; suffix?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}
      whileHover={{ y: -4, scale: 1.02 }}
      style={{
        background: 'var(--card-bg)',
        border: `1px solid ${color}30`,
        borderRadius: 16, padding: '18px 20px',
        display: 'flex', alignItems: 'center', gap: 14,
        position: 'relative', overflow: 'hidden',
        backdropFilter: 'blur(12px)',
        cursor: 'default',
        transition: 'box-shadow 0.2s',
      }}
      whileTap={{ scale: 0.98 }}
    >
      <div style={{ width: 44, height: 44, borderRadius: 13, background: `${color}18`, border: `1px solid ${color}35`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={19} color={color} />
      </div>
      <div>
        <p style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', letterSpacing: '0.08em', marginBottom: 3, textTransform: 'uppercase' }} className="text-micro">{label}</p>
        <p style={{ fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }} className="text-3xl">
          {countTo !== undefined
            ? <><CountUp to={countTo} from={0} duration={1.4} delay={delay} />{suffix}</>
            : value}
        </p>
      </div>
    </motion.div>
  )
}

// ─── Quick module card ────────────────────────────────────────────────────────
function QuickModuleCard({ moduleId, status, color, isNext, onClick }: {
  moduleId: string; status: 'completed' | 'available' | 'locked'; color: string; isNext?: boolean; onClick: () => void
}) {
  const isDone  = status === 'completed'
  const isAvail = status === 'available'
  return (
    <motion.div
      whileHover={status !== 'locked' ? { scale: 1.02, y: -2 } : {}}
      whileTap={status !== 'locked' ? { scale: 0.97 } : {}}
      onClick={onClick}
      style={{
        padding: '11px 13px', borderRadius: 11,
        cursor: status !== 'locked' ? 'pointer' : 'default',
        background: isDone ? `${color}12` : isNext ? 'var(--bg-hover)' : isAvail ? 'var(--bg-elevated)' : 'var(--bg-surface)',
        border: isDone ? `1px solid ${color}35` : isNext ? '1px solid var(--border-medium)' : isAvail ? '1px solid var(--border-subtle)' : '1px solid var(--border-subtle)',
        opacity: status === 'locked' ? 0.62 : 1,
        transition: 'all 0.15s',
        display: 'flex', alignItems: 'center', gap: 10,
        position: 'relative', overflow: 'hidden',
      }}
      title={status === 'locked' ? 'Complete the previous module to unlock' : (ALL_MODULE_TITLES[moduleId] ?? getModuleCode(moduleId))}
    >
      {isNext && <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(78,205,196,0.06) 0%, transparent 60%)', pointerEvents: 'none' }} />}
      <div style={{ flexShrink: 0, position: 'relative', zIndex: 1 }}>
        {isDone
          ? <div style={{ width: 22, height: 22, borderRadius: '50%', background: `${color}18`, border: `1px solid ${color}50`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={12} color={color} />
            </div>
          : isNext
            ? <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'rgba(78,205,196,0.18)', border: '1px solid rgba(78,205,196,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Play size={9} color="var(--ac-cyan)" style={{ marginLeft: 1 }} />
              </div>
            : isAvail
              ? <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Circle size={9} color="var(--text-tertiary)" />
                </div>
              : <div style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Lock size={9} color="var(--text-tertiary)" />
                </div>
        }
      </div>
      <div style={{ minWidth: 0, flex: 1, position: 'relative', zIndex: 1 }}>
        <p style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', letterSpacing: '0.08em', marginBottom: 2 }} className="text-[9px]">{getModuleCode(moduleId)}</p>
        <p
          aria-hidden={status === 'locked'}
          style={{
            fontWeight: isNext ? 600 : 500,
            color: isDone ? color : isNext ? 'var(--ac-cyan)' : isAvail ? 'var(--text-secondary)' : 'var(--text-tertiary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            transition: 'filter 0.25s ease',
            ...(status === 'locked' ? { filter: 'blur(4.5px)', userSelect: 'none' } : {}),
          }}
          className="text-xs"
        >
          {ALL_MODULE_TITLES[moduleId] ?? getModuleCode(moduleId)}
        </p>
      </div>
      {(isAvail || isNext) && <ChevronRight size={12} color={isNext ? 'var(--ac-cyan)' : 'var(--text-tertiary)'} style={{ flexShrink: 0, position: 'relative', zIndex: 1 }} />}
    </motion.div>
  )
}

// ─── Skeleton shimmer ─────────────────────────────────────────────────────────
function Shimmer({ w, h, r = 10, delay = 0 }: { w: string | number; h: number; r?: number; delay?: number }) {
  return (
    <motion.div
      animate={{ opacity: [0.04, 0.12, 0.04] }}
      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut', delay }}
      style={{ width: w, height: h, borderRadius: r, background: 'linear-gradient(90deg, rgba(78,205,196,0.08) 0%, rgba(155,111,208,0.12) 50%, rgba(78,205,196,0.08) 100%)', flexShrink: 0 }}
    />
  )
}

function DashboardSkeleton() {
  return (
    <div style={{ minHeight: '100vh', color: 'var(--text-primary)', padding: '0 0 100px' }}>
      <div style={{ padding: '28px 28px 24px', borderBottom: '1px solid var(--border-subtle)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ maxWidth: 1400, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Shimmer w={42} h={42} r={14} delay={0} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <Shimmer w={80} h={9} r={5} delay={0.05} />
                <Shimmer w={140} h={22} r={8} delay={0.1} />
                <Shimmer w={110} h={11} r={5} delay={0.15} />
              </div>
            </div>
            <Shimmer w={160} h={46} r={12} delay={0.1} />
          </div>
          <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 20, padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <Shimmer w={52} h={52} r={16} delay={0.05} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <Shimmer w={160} h={10} r={5} delay={0.1} />
                <Shimmer w={220} h={18} r={7} delay={0.15} />
                <Shimmer w={140} h={11} r={5} delay={0.2} />
              </div>
            </div>
            <Shimmer w={120} h={44} r={13} delay={0.1} />
          </div>
        </div>
      </div>
      <div style={{ padding: '24px 28px', maxWidth: 1400, margin: '0 auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 22 }}>
          {[0, 0.06, 0.12, 0.18, 0.24, 0.3].map((d, i) => (
            <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: d }}
              style={{ background: 'var(--card-bg)', border: '1px solid var(--card-border)', borderRadius: 16, padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <Shimmer w={44} h={44} r={13} delay={d} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <Shimmer w={70} h={9} r={4} delay={d + 0.05} />
                <Shimmer w={50} h={20} r={6} delay={d + 0.1} />
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── Milestone toast ──────────────────────────────────────────────────────────
function MilestoneToast({ message, icon: Icon, color, onDismiss }: {
  message: string; icon: React.ElementType; color: string; onDismiss: () => void
}) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 4000)
    return () => clearTimeout(t)
  }, [onDismiss])
  return (
    <motion.div
      initial={{ opacity: 0, y: 60, scale: 0.9 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 40, scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      onClick={onDismiss}
      style={{
        position: 'fixed', bottom: 28, left: '50%', transform: 'translateX(-50%)',
        zIndex: 300, cursor: 'pointer',
        background: `linear-gradient(135deg, ${color}18, rgba(5,8,16,0.92))`,
        border: `1px solid ${color}45`,
        borderRadius: 16, padding: '14px 22px',
        display: 'flex', alignItems: 'center', gap: 12,
        backdropFilter: 'blur(20px)',
        boxShadow: `var(--shadow-lg), 0 0 30px ${color}20`,
        minWidth: 280,
      }}
    >
      <div style={{ width: 38, height: 38, borderRadius: 12, background: `${color}20`, border: `1px solid ${color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon size={18} color={color} />
      </div>
      <div>
        <p style={{ color: color, fontFamily: 'monospace', letterSpacing: '0.12em', marginBottom: 2 }} className="text-tiny">MILESTONE</p>
        <p style={{ fontWeight: 600, color: '#E8F0FC' }} className="text-sm">{message}</p>
      </div>
    </motion.div>
  )
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function DashboardPage() {
  const router = useRouter()
  const supabase = createClientComponentClient()
  const [studentName, setStudentName] = useState('Student')
  const [progress, setProgress] = useState<ProgressData | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const clientKind = useClientKind()
  const { selectedCourseId, setSelectedCourseId } = useSelectedCourse()
  const [expandedParts, setExpandedParts] = useState<Set<string>>(new Set(['uk-accounting:1']))
  const [dailyGoal] = useState(3)
  const [todayDone] = useState(0)
  const [motivIdx] = useState(() => Math.floor(Math.random() * MOTIVATIONAL.length))
  const [celebration, setCelebration] = useState(false)
  const [milestone, setMilestone] = useState<{ message: string; icon: React.ElementType; color: string } | null>(null)
  const [hoveredModule, setHoveredModule] = useState<string | null>(null)
  const prevCompletedRef = useRef<number>(0)

  // Single loader for both layouts; the desktop view only receives its result (and retries it).
  // Only the latest request may update state, and cleanup invalidates anything still pending.
  const loaderRef = useRef<DashboardLoader<ProgressData> | null>(null)

  useEffect(() => {
    const loader = createDashboardLoader<ProgressData>(
      {
        getUserId: async () => (await supabase.auth.getUser()).data.user?.id ?? null,
        fetchName: async (userId) =>
          (await supabase.from('students').select('name').eq('id', userId).single()).data?.name ?? null,
        fetchProgress: () => apiFetch('/api/progress'),
      },
      {
        onUnauthenticated: () => router.push('/login'),
        onFailed: ({ name }) => {
          if (name !== null) setStudentName(name)
          setLoadError(true)
          setLoading(false)
        },
        onThrown: (err) => {
          setLoadError(true)
          // The browser dashboard has always left its skeleton up when this throws; only desktop surfaces it.
          if (!isTauri()) throw err
          setLoading(false)
        },
        onLoaded: ({ name, progress: data }) => {
          if (name !== null) setStudentName(name)
          setLoadError(false)
          const newCount = data.completedModules.length

          if (prevCompletedRef.current > 0 && newCount > prevCompletedRef.current) {
            setCelebration(true)
            setTimeout(() => setCelebration(false), 2000)

            if (newCount === 1) setMilestone({ message: 'First module complete!', icon: Rocket, color: '#4ECDC4' })
            else if (newCount === 5) setMilestone({ message: '5 modules done — keep it up!', icon: Star, color: '#E8B84B' })
            else if (newCount === 10) setMilestone({ message: '10 modules! You\'re on a roll.', icon: Flame, color: '#E87B6F' })
            else if (newCount === 25) setMilestone({ message: '25 modules — great momentum!', icon: Trophy, color: '#9B6FD0' })
            else if (newCount === 50) setMilestone({ message: '50 modules completed!', icon: Award, color: '#52D98B' })
            else if (newCount === 87) setMilestone({ message: 'Course 1 complete! Virtual CFO course is now unlocked!', icon: Trophy, color: '#E8B84B' })
            else if (newCount === 116) setMilestone({ message: 'Course 2 complete! Tax Investigations & Disputes is now unlocked!', icon: Trophy, color: '#2dd4bf' })
            else if (newCount === 136) setMilestone({ message: 'All 3 courses complete! Congratulations!', icon: Trophy, color: '#2dd4bf' })
          }
          prevCompletedRef.current = newCount

          setProgress(data)
          setLoading(false)
        },
      },
    )
    loaderRef.current = loader
    void loader.load()
    return () => {
      loader.cancel()
      loaderRef.current = null
    }
  }, [router, supabase])

  const retryLoad = () => {
    setLoadError(false)
    setLoading(true)
    void loaderRef.current?.load()
  }

  // Keep expanded curriculum accordion synced whenever the selected course changes (sidebar or cards)
  useEffect(() => {
    const course = COURSE_BY_ID[selectedCourseId]
    const done = new Set(progress?.completedModules ?? [])
    const prog = getCourseProgress(selectedCourseId, done)
    const activePart = course.parts.find(p => p.modules.includes(prog.nextRecommendedModule)) ?? course.parts[0]
    if (activePart) {
      setExpandedParts(new Set([activePart.key]))
    }
  }, [selectedCourseId, progress])

  const completedSet = new Set(progress?.completedModules ?? [])
  const course1Progress = getCourseProgress('uk-accounting', completedSet)
  const course2Progress = getCourseProgress('uk-virtual-cfo', completedSet)
  const course3Progress = getCourseProgress('uk-tax-investigations', completedSet)
  const progressByCourse: Record<CourseId, ReturnType<typeof getCourseProgress>> = {
    'uk-accounting': course1Progress,
    'uk-virtual-cfo': course2Progress,
    'uk-tax-investigations': course3Progress,
  }
  const selectedCourse = COURSE_BY_ID[selectedCourseId]
  const selectedCourseProgress = progressByCourse[selectedCourseId]
  const selectedPrereqChain = getPrerequisiteCourseChain(selectedCourseId)
  const selectedBlockingPrereq = selectedPrereqChain.find((c) => !progressByCourse[c.id].isCompleted) ?? null
  const selectedAccentColor =
    selectedCourseId === 'uk-tax-investigations'
      ? '#2dd4bf'
      : selectedCourseId === 'uk-virtual-cfo'
      ? '#D97757'
      : 'var(--ac-cyan)'

  function isPartUnlocked(part: CoursePartDefinition): boolean {
    if (!selectedCourseProgress.isUnlocked) return false
    if (part.number === 1) return true
    const prevPart = selectedCourse.parts.find(p => p.number === part.number - 1)
    if (!prevPart) return false
    return prevPart.modules.every(m => completedSet.has(m))
  }

  function getModuleStatus(moduleId: string): 'completed' | 'available' | 'locked' {
    if (completedSet.has(moduleId)) return 'completed'
    return canOpenModuleFromCompletedSet(moduleId, completedSet) ? 'available' : 'locked'
  }

  const togglePart = (key: string) => setExpandedParts(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })

  if (loading) return clientKind === 'desktop' ? <DesktopDashboardLoading /> : <DashboardSkeleton />

  if (clientKind === 'desktop') {
    return loadError || !progress
      ? <DesktopDashboard status="error" onRetry={retryLoad} />
      : (
          <DesktopDashboard
            status="ready"
            firstName={studentName.split(' ')[0] || 'Student'}
            progress={progress}
            selectedCourseId={selectedCourseId}
            onSelectCourse={setSelectedCourseId}
          />
        )
  }

  const completedTotal = progress?.completedModules.length ?? 0
  const nextModule = progress?.nextRecommendedModule ?? 'm01'
  const selectedNextModule = selectedCourseProgress.nextRecommendedModule
  const selectedNextTitle = ALL_MODULE_TITLES[selectedNextModule] ?? getModuleCode(selectedNextModule)
  const selectedNextPart = selectedCourse.parts.find(p => p.modules.includes(selectedNextModule)) ?? selectedCourse.parts[0]
  const directPrereqCourse = selectedCourse.prerequisiteCourseId ? COURSE_BY_ID[selectedCourse.prerequisiteCourseId] : null
  const blockingPrereqProgress = selectedBlockingPrereq ? progressByCourse[selectedBlockingPrereq.id] : null
  const streak     = Math.max(1, Math.floor(completedTotal / 3) + (completedTotal > 0 ? 1 : 0))
  const goalPct    = Math.min(100, Math.round((todayDone / dailyGoal) * 100))
  const selectedEstHours = Math.round(
    selectedCourseProgress.completedCount * (selectedCourse.hours / selectedCourse.moduleIds.length)
  )
  const _MotivIcon = MOTIVATIONAL[motivIdx].icon
  void _MotivIcon

  const selectedStatLabel =
    selectedCourseId === 'uk-tax-investigations'
      ? 'Tax Inv. done'
      : selectedCourseId === 'uk-virtual-cfo'
      ? 'VCFO done'
      : 'Course 1 done'

  const selectedAccentVar =
    selectedCourseId === 'uk-tax-investigations'
      ? 'var(--accent-tax)'
      : selectedCourseId === 'uk-virtual-cfo'
      ? 'var(--accent-cfo)'
      : 'var(--accent)'

  const heroSubtitle = !selectedCourseProgress.isUnlocked && directPrereqCourse && selectedBlockingPrereq && blockingPrereqProgress
    ? `${selectedCourse.title} (${selectedCourse.moduleIds.length} modules · ~${selectedCourse.hours}h) unlocks automatically after completing Course ${directPrereqCourse.order}. Currently ${blockingPrereqProgress.completedCount} of ${selectedBlockingPrereq.moduleIds.length} modules complete in Course ${selectedBlockingPrereq.order}.`
    : selectedCourseProgress.isCompleted
    ? `Outstanding work — you have completed all ${selectedCourseProgress.totalCount} modules of Course ${selectedCourse.order} (${selectedCourse.shortTitle}).`
    : `${selectedCourseProgress.completedCount} of ${selectedCourseProgress.totalCount} modules complete (${selectedCourseProgress.percentage}%) in ${selectedCourse.shortTitle}.${
        selectedCourseId === 'uk-accounting'
          ? ' Complete Course 1 to unlock Virtual CFO, then Tax Investigations.'
          : selectedCourseId === 'uk-virtual-cfo'
          ? ' Complete Course 2 to unlock Tax Investigations & Disputes.'
          : ''
      }`

  return (
    <div className="student-dashboard-page">
      <CelebrationBurst active={celebration} />

      <AnimatePresence>
        {milestone && <MilestoneToast {...milestone} onDismiss={() => setMilestone(null)} />}
      </AnimatePresence>

      {/* ─ Hero banner ─ */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
        className="student-dashboard-hero">
        <div style={{ maxWidth: 1400, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
            <div>
              <div className="student-dashboard-kicker" style={{ color: selectedAccentVar }}>
                Course {selectedCourse.order} &middot; {selectedCourse.shortTitle}
              </div>
              <div className="student-dashboard-title">
                <BlurText text={`Welcome back, ${studentName.split(' ')[0]}!`} className="aurora-text" delay={70} direction="top" stepDuration={0.15} />
              </div>
              <p className="student-dashboard-subtitle">{heroSubtitle}</p>
            </div>
          </div>

          {/* Selected Course Hero Card (Unlocked Continue CTA OR Locked Course Preview) */}
          <motion.div
            key={selectedCourseId}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
            className="student-continue-card"
            style={
              selectedCourseId !== 'uk-accounting'
                ? { borderColor: selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.35)' : 'rgba(217,119,87,0.35)' }
                : undefined
            }
          >
            {selectedCourseProgress.isUnlocked ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="student-continue-icon">
                    <Play size={20} color={selectedAccentVar} style={{ marginLeft: 2 }} />
                  </motion.div>
                  <div>
                    <p style={{ fontFamily: '"Montserrat", sans-serif', color: selectedAccentVar, letterSpacing: '0.15em', marginBottom: 4, opacity: 0.9, fontSize: 10, textTransform: 'uppercase', fontWeight: 700 }}>
                      {selectedCourseProgress.completedCount === 0 ? 'Start' : 'Continue'} {selectedCourse.shortTitle} &middot; {selectedNextPart ? selectedNextPart.badge : ''}
                    </p>
                    <h2 className="student-continue-title">{selectedNextTitle}</h2>
                    <p className="student-continue-meta">{getModuleCode(selectedNextModule)} &middot; Alex is ready to guide you</p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <Link href={`/course/${selectedNextModule}`} style={{ textDecoration: 'none' }}>
                    <motion.button
                      whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
                      className="student-primary-button"
                      style={
                        selectedCourseId === 'uk-tax-investigations'
                          ? { background: 'linear-gradient(135deg, #14b8a6, #0f766e)', color: '#fff' }
                          : selectedCourseId === 'uk-virtual-cfo'
                          ? { background: 'linear-gradient(135deg, #d97757, #9a3412)', color: '#fff' }
                          : undefined
                      }
                    >
                      {selectedCourseProgress.completedCount === 0 ? 'Start Course' : 'Start Now'} <ArrowRight size={15} />
                    </motion.button>
                  </Link>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <div
                    className="student-continue-icon"
                    style={{
                      background: selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.14)' : 'rgba(217,119,87,0.14)',
                      borderColor: selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.32)' : 'rgba(217,119,87,0.32)',
                    }}
                  >
                    <Lock size={20} color={selectedAccentVar} />
                  </div>
                  <div>
                    <p style={{ fontFamily: '"Montserrat", sans-serif', color: selectedAccentVar, letterSpacing: '0.15em', marginBottom: 4, opacity: 0.95, fontSize: 10, textTransform: 'uppercase', fontWeight: 700 }}>
                      Course {selectedCourse.order} &middot; Locked until Course {directPrereqCourse?.order ?? 1} complete
                    </p>
                    <h2 className="student-continue-title">{selectedCourse.shortTitle}</h2>
                    <p className="student-continue-meta">
                      {selectedCourse.moduleIds.length} modules &middot; {selectedCourse.mcqLabel} MCQs &middot; ~{selectedCourse.hours}h
                      {selectedBlockingPrereq && blockingPrereqProgress
                        ? ` · Next required: Course ${selectedBlockingPrereq.order} (${getModuleCode(blockingPrereqProgress.nextRecommendedModule)})`
                        : ''}
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {selectedBlockingPrereq && blockingPrereqProgress && (
                    <Link href={`/course/${blockingPrereqProgress.nextRecommendedModule}`} style={{ textDecoration: 'none' }}>
                      <motion.button
                        whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
                        className="student-primary-button">
                        Continue Course {selectedBlockingPrereq.order} ({getModuleCode(blockingPrereqProgress.nextRecommendedModule)}) <ArrowRight size={15} />
                      </motion.button>
                    </Link>
                  )}
                  <Link
                    href="/courses"
                    style={{
                      padding: '10px 16px',
                      borderRadius: 11,
                      border: '1px solid var(--border-medium)',
                      background: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      fontFamily: '"Montserrat", sans-serif',
                      fontSize: 12.5,
                      fontWeight: 700,
                      textDecoration: 'none',
                    }}
                  >
                    Course Details
                  </Link>
                </div>
              </>
            )}
          </motion.div>
        </div>
      </motion.div>

      <div className="student-dashboard-content">

        {/* ── Stats + Daily Goal row ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 22 }}>
          <StatCard
            key={`done-${selectedCourseId}`}
            icon={BookOpen}
            label={selectedStatLabel}
            value={`${selectedCourseProgress.completedCount}`}
            countTo={selectedCourseProgress.completedCount}
            color={selectedCourseId === 'uk-tax-investigations' ? '#2dd4bf' : selectedCourseId === 'uk-virtual-cfo' ? '#D97757' : '#4ECDC4'}
            delay={0.05}
            suffix={`/${selectedCourseProgress.totalCount}`}
          />
          <StatCard icon={TrendingUp} label="Avg quiz score" value={`${progress?.avgQuizScore ?? 0}%`}   countTo={progress?.avgQuizScore ?? 0}       color="#52D98B" delay={0.1}  suffix="%" />
          <StatCard key={`hrs-${selectedCourseId}`} icon={Clock} label="Course hours" value="" countTo={selectedEstHours} color="#E8B84B" delay={0.15} suffix="h" />
          <StatCard icon={Award}      label="Certificates"   value=""                                    countTo={progress?.certificates.length ?? 0}  color="#9B6FD0" delay={0.2} />

          {/* Streak */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
            whileHover={{ y: -4, scale: 1.02 }}
            style={{ background: 'var(--card-bg)', border: '1px solid rgba(232,184,75,0.28)', borderRadius: 16, padding: '18px 20px', display: 'flex', alignItems: 'center', gap: 14, backdropFilter: 'blur(12px)' }}>
            <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ width: 44, height: 44, borderRadius: 13, background: 'rgba(232,184,75,0.15)', border: '1px solid rgba(232,184,75,0.32)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Flame size={19} color="#E8B84B" />
            </motion.div>
            <div>
              <p style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', letterSpacing: '0.08em', marginBottom: 3, textTransform: 'uppercase' }} className="text-micro">Streak</p>
              <p style={{ fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }} className="text-3xl">
                <CountUp to={streak} from={0} duration={1.4} delay={0.25} /> <span style={{ fontWeight: 500, color: 'var(--text-tertiary)' }} className="text-small">days</span>
              </p>
            </div>
          </motion.div>

          {/* Daily goal */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            whileHover={{ y: -4, scale: 1.02 }}
            style={{ background: 'var(--card-bg)', border: '1px solid rgba(82,217,139,0.22)', borderRadius: 16, padding: '18px 20px', backdropFilter: 'blur(12px)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <Target size={15} color="#52D98B" />
              <p style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', letterSpacing: '0.08em', textTransform: 'uppercase' }} className="text-micro">Daily Goal</p>
              <span style={{ marginLeft: 'auto', fontWeight: 700, color: '#52D98B' }} className="text-tiny">{todayDone}/{dailyGoal}</span>
            </div>
            <div style={{ height: 5, borderRadius: 5, background: 'var(--bg-elevated)', overflow: 'hidden' }}>
              <motion.div initial={{ width: 0 }} animate={{ width: `${goalPct}%` }} transition={{ duration: 1, delay: 0.5 }}
                style={{ height: '100%', borderRadius: 5, background: 'linear-gradient(90deg,#52D98B,#4ECDC4)', boxShadow: '0 0 8px rgba(82,217,139,0.4)' }} />
            </div>
            <p style={{ color: 'var(--text-tertiary)', marginTop: 7 }} className="text-tiny">
              {todayDone === 0 ? `Start today — ${dailyGoal} modules goal` : `${dailyGoal - todayDone} more to hit your goal`}
            </p>
          </motion.div>
        </div>

        {/* ── Three-Course Pathway Progress Cards ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14, marginBottom: 24 }}>
          {COURSES.map((course, idx) => {
            const prog = progressByCourse[course.id]
            const isCfo = course.id === 'uk-virtual-cfo'
            const isTax = course.id === 'uk-tax-investigations'
            const isSelected = selectedCourseId === course.id
            const ringColor = isTax ? '#2dd4bf' : isCfo ? '#D97757' : 'var(--ac-cyan)'
            const rgb = isTax ? '45,212,191' : isCfo ? '217,119,87' : '79,179,196'
            const prereqCourse = course.prerequisiteCourseId ? COURSE_BY_ID[course.prerequisiteCourseId] : null
            return (
              <motion.div
                key={course.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + idx * 0.05 }}
                onClick={() => {
                  setSelectedCourseId(course.id)
                  const activePart = course.parts.find(p => p.modules.includes(prog.nextRecommendedModule)) ?? course.parts[0]
                  if (activePart) setExpandedParts(new Set([activePart.key]))
                }}
                style={{
                  background: isSelected ? 'var(--bg-elevated)' : 'var(--card-bg)',
                  border: isSelected ? `1.5px solid ${ringColor}` : '1px solid var(--border-subtle)',
                  borderRadius: 18,
                  padding: '20px 22px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 18,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <ProgressRing pct={prog.percentage} color={ringColor} size={74} />
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {!prog.isUnlocked
                      ? <Lock size={18} color="var(--text-tertiary)" />
                      : <span style={{ fontWeight: 800, color: ringColor }} className="text-[14px]">{prog.percentage}%</span>}
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: ringColor }}>
                      Course {course.order}
                    </span>
                    {prog.isCompleted ? (
                      <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 7px', borderRadius: 999, background: 'rgba(61,214,140,0.14)', color: 'var(--ac-mint)' }}>
                        COMPLETE
                      </span>
                    ) : !prog.isUnlocked ? (
                      <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 7px', borderRadius: 999, background: `rgba(${rgb},0.14)`, color: ringColor }}>
                        LOCKED · AFTER C{prereqCourse?.order ?? 1}
                      </span>
                    ) : (
                      <span style={{ fontSize: 9.5, fontWeight: 700, padding: '1px 7px', borderRadius: 999, background: 'rgba(79,179,196,0.14)', color: 'var(--ac-cyan)' }}>
                        {course.order > 1 ? 'UNLOCKED' : 'IN PROGRESS'}
                      </span>
                    )}
                  </div>
                  <h2 style={{ fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 6px' }} className="text-sm">
                    {course.shortTitle}
                  </h2>
                  <div style={{ height: 5, borderRadius: 5, background: 'var(--bg-surface)', overflow: 'hidden' }}>
                    <motion.div initial={{ width: 0 }} animate={{ width: `${prog.percentage}%` }} transition={{ duration: 1.2, ease: 'easeOut', delay: 0.4 }}
                      style={{
                        height: '100%',
                        borderRadius: 5,
                        background: isTax
                          ? 'linear-gradient(90deg, #2dd4bf, #0f766e)'
                          : isCfo
                          ? 'linear-gradient(90deg, #D97757, #E8B84B)'
                          : 'linear-gradient(90deg,var(--ac-cyan),var(--ac-violet))',
                      }} />
                  </div>
                  <p style={{ color: 'var(--text-tertiary)', marginTop: 7 }} className="text-tiny">
                    {!prog.isUnlocked && prereqCourse
                      ? `Unlocks after finishing all ${prereqCourse.moduleIds.length} Course ${prereqCourse.order} modules · ${course.moduleIds.length} modules (~${course.hours}h)`
                      : `${prog.completedCount}/${prog.totalCount} modules complete · ~${course.hours}h`}
                  </p>
                </div>
              </motion.div>
            )
          })}
        </div>

        {/* ── Curriculum Accordion for Selected Course ── */}
        <div id="dashboard-curriculum" style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
            <BookMarked size={14} color={selectedAccentColor} style={{ opacity: 0.8 }} />
            <h2 style={{ fontWeight: 600, color: 'var(--text-secondary)', margin: 0 }} className="text-small">
              {selectedCourse.shortTitle} Curriculum
            </h2>

            {!selectedCourseProgress.isUnlocked && selectedBlockingPrereq && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 11,
                  color: selectedAccentColor,
                  background: selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.12)' : 'rgba(217,119,87,0.12)',
                  border: `1px solid ${selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.32)' : 'rgba(217,119,87,0.3)'}`,
                  padding: '2px 10px',
                  borderRadius: 999,
                }}
              >
                <Lock size={10} /> Locked — complete Course {selectedBlockingPrereq.order} ({progressByCourse[selectedBlockingPrereq.id].completedCount}/{selectedBlockingPrereq.moduleIds.length}) to unlock
              </span>
            )}

            <span style={{ fontFamily: 'monospace', color: 'var(--text-tertiary)', marginLeft: 'auto' }} className="text-micro">
              {selectedCourse.parts.filter(p => isPartUnlocked(p)).length}/{selectedCourse.parts.length} parts unlocked
            </span>
          </div>

          <div style={{ position: 'relative', borderRadius: 16, overflow: 'hidden' }}>
          <div
            aria-hidden={!selectedCourseProgress.isUnlocked}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              ...(!selectedCourseProgress.isUnlocked
                ? {
                    filter: 'blur(7px)',
                    userSelect: 'none',
                    pointerEvents: 'none',
                    opacity: 0.45,
                    maxHeight: 360,
                    overflow: 'hidden',
                  }
                : {}),
            }}
          >
            {selectedCourse.parts.map((part, pi) => {
              const doneInPart  = part.modules.filter(m => completedSet.has(m)).length
              const partPct     = Math.round(doneInPart / part.modules.length * 100)
              const isExpanded  = expandedParts.has(part.key)
              const partLocked  = !isPartUnlocked(part)
              const hasNextMod  = part.modules.includes(nextModule)
              const partDone    = doneInPart === part.modules.length

              return (
                <motion.div key={part.key}
                  initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + pi * 0.03 }}
                  style={{
                    background: hasNextMod ? 'var(--bg-elevated)' : partDone ? `${part.color}08` : 'var(--card-bg)',
                    border: `1px solid ${partLocked ? 'var(--border-subtle)' : hasNextMod ? 'var(--border-medium)' : partDone ? `${part.color}25` : `${part.color}20`}`,
                    borderRadius: 16, overflow: 'hidden',
                    opacity: partLocked ? 0.72 : 1,
                    transition: 'all 0.2s',
                  }}>

                  <button
                    onClick={() => togglePart(part.key)}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                    <div style={{ width: 34, height: 34, borderRadius: 10, background: partLocked ? 'var(--bg-elevated)' : `${part.color}18`, border: `1px solid ${partLocked ? 'var(--border-subtle)' : part.color + '40'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, fontWeight: 800, color: partLocked ? 'var(--text-tertiary)' : part.color, fontFamily: 'monospace' }} className="text-xs">
                      {partLocked ? <Lock size={13} /> : partDone ? <CheckCircle2 size={14} color={part.color} /> : part.number}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                        <span style={{ display: 'block', fontFamily: 'monospace', color: partLocked ? 'var(--text-tertiary)' : `${part.color}`, letterSpacing: '0.12em', margin: 0, textTransform: 'uppercase' }} className="text-[9px]">{part.badge}</span>
                        <span style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace' }} className="text-micro">{doneInPart}/{part.modules.length}</span>
                        {hasNextMod && !partLocked && <span style={{ fontFamily: 'monospace', color: 'var(--ac-cyan)', letterSpacing: '0.1em', background: 'rgba(78,205,196,0.12)', padding: '1px 6px', borderRadius: 4 }} className="text-[9px]">ACTIVE</span>}
                        {partDone && !partLocked && <span style={{ fontFamily: 'monospace', color: part.color, letterSpacing: '0.1em', background: `${part.color}15`, padding: '1px 6px', borderRadius: 4 }} className="text-[9px]">COMPLETE</span>}
                        {partLocked && selectedCourseId !== 'uk-accounting' && (
                          <span
                            style={{
                              fontFamily: 'monospace',
                              color: selectedAccentColor,
                              letterSpacing: '0.08em',
                              background: selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.12)' : 'rgba(217,119,87,0.12)',
                              padding: '1px 6px',
                              borderRadius: 4,
                            }}
                            className="text-[9px]"
                          >
                            PREVIEW
                          </span>
                        )}
                      </div>
                      <span style={{ display: 'block', fontWeight: 600, color: partLocked ? 'var(--text-secondary)' : 'var(--text-primary)', margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} className="text-sm">{part.title}</span>
                    </div>
                    {!partLocked && (
                      <div style={{ width: 72, height: 3, borderRadius: 3, background: 'var(--bg-elevated)', flexShrink: 0, overflow: 'hidden' }}>
                        <motion.div
                          initial={{ width: 0 }} animate={{ width: `${partPct}%` }}
                          transition={{ duration: 0.9, delay: 0.3 + pi * 0.03 }}
                          style={{ height: '100%', borderRadius: 3, background: part.color, boxShadow: `0 0 5px ${part.color}` }} />
                      </div>
                    )}
                    <div style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </div>
                  </button>

                  {/* Module grid */}
                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }}
                        style={{ overflow: 'hidden' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(215px,1fr))', gap: 7, padding: '4px 14px 14px' }}>
                          {part.modules.map(moduleId => (
                            <div key={moduleId}
                              onMouseEnter={() => setHoveredModule(moduleId)}
                              onMouseLeave={() => setHoveredModule(null)}>
                              <QuickModuleCard
                                moduleId={moduleId}
                                status={getModuleStatus(moduleId)}
                                color={part.color}
                                isNext={moduleId === nextModule}
                                onClick={() => getModuleStatus(moduleId) !== 'locked' && router.push(`/course/${moduleId}`)}
                              />
                              <AnimatePresence>
                                {hoveredModule === moduleId && getModuleStatus(moduleId) !== 'locked' && (
                                  <motion.div
                                    initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}
                                    style={{ position: 'absolute', zIndex: 50, background: 'var(--glass-overlay)', border: `1px solid ${part.color}30`, borderRadius: 10, padding: '8px 12px', pointerEvents: 'none', marginTop: 4, maxWidth: 220, backdropFilter: 'blur(12px)' }}>
                                    <p style={{ color: 'var(--text-primary)', margin: 0 }} className="text-tiny">{ALL_MODULE_TITLES[moduleId]}</p>
                                    <p style={{ color: 'var(--text-tertiary)', fontFamily: 'monospace', marginTop: 2 }} className="text-[9px]">
                                      {getModuleStatus(moduleId) === 'completed' ? '✓ Completed' : 'Click to start →'}
                                    </p>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )
            })}
          </div>

          {!selectedCourseProgress.isUnlocked && selectedBlockingPrereq && blockingPrereqProgress && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 20,
                background: 'radial-gradient(circle at center, color-mix(in srgb, var(--bg) 72%, transparent), color-mix(in srgb, var(--bg) 35%, transparent))',
              }}
            >
              <div
                style={{
                  maxWidth: 440,
                  width: '100%',
                  textAlign: 'center',
                  padding: '24px 24px',
                  borderRadius: 16,
                  background: 'color-mix(in srgb, var(--bg-alt) 92%, transparent)',
                  border: `1px solid ${selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.38)' : 'rgba(217,119,87,0.38)'}`,
                  boxShadow: '0 20px 50px rgba(0,0,0,0.35)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    margin: '0 auto 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.14)' : 'rgba(217,119,87,0.14)',
                    border: `1px solid ${selectedCourseId === 'uk-tax-investigations' ? 'rgba(45,212,191,0.35)' : 'rgba(217,119,87,0.35)'}`,
                    color: selectedAccentColor,
                  }}
                >
                  <Lock size={19} />
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', fontFamily: '"Montserrat", sans-serif' }}>
                  Unlock {selectedCourse.shortTitle}
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Complete Course {directPrereqCourse?.order ?? 1} to reveal and start all {selectedCourse.moduleIds.length} modules ({blockingPrereqProgress.completedCount}/{selectedBlockingPrereq.moduleIds.length} done in Course {selectedBlockingPrereq.order}).
                </p>
                <Link href={`/course/${blockingPrereqProgress.nextRecommendedModule}`} style={{ textDecoration: 'none' }}>
                  <button
                    type="button"
                    className="student-primary-button"
                    style={{ margin: '0 auto', display: 'inline-flex' }}
                  >
                    Continue Course {selectedBlockingPrereq.order} ({getModuleCode(blockingPrereqProgress.nextRecommendedModule)}) <ArrowRight size={14} />
                  </button>
                </Link>
              </div>
            </div>
          )}
          </div>
        </div>

        {/* ── Certificates ── */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}
          style={{ marginTop: 20, background: 'var(--card-bg)', border: '1px solid rgba(232,184,75,0.20)', borderRadius: 18, padding: '20px 22px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Award size={18} color="#E8B84B" />
              <h2 style={{ fontWeight: 700, margin: 0, color: 'var(--text-primary)' }} className="text-[15px]">Certificates</h2>
            </div>
            <Link href="/certificate" style={{ fontSize: 12, color: 'var(--ac-cyan)', textDecoration: 'none', fontWeight: 600 }}>
              Manage Certificates →
            </Link>
          </div>

          {progress?.certificates && progress.certificates.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {progress.certificates.map(cert => (
                <motion.div key={cert.id} whileHover={{ scale: 1.01 }}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 18px', background: 'rgba(232,184,75,0.08)', border: '1px solid rgba(232,184,75,0.25)', borderRadius: 12, flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <p style={{ fontWeight: 700, color: '#E8B84B', margin: 0 }} className="text-sm">{cert.course_title || 'UK Bookkeeping, Accounting & Taxation'}</p>
                    <p style={{ color: 'rgba(232,184,75,0.7)', marginTop: 3 }} className="text-tiny">Score: {cert.final_score}% · Issued {new Date(cert.completion_date).toLocaleDateString('en-GB')}</p>
                  </div>
                  <Link href={`/verify/${cert.verification_code}`} style={{ textDecoration: 'none' }}>
                    <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}
                      style={{ padding: '9px 18px', background: 'rgba(232,184,75,0.15)', border: '1px solid rgba(232,184,75,0.4)', borderRadius: 9, color: '#E8B84B', fontWeight: 700, cursor: 'pointer' }} className="text-small">
                      View Certificate
                    </motion.button>
                  </Link>
                </motion.div>
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, padding: '16px 18px', background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', borderRadius: 12 }}>
              <AlertCircle size={16} color="var(--text-tertiary)" style={{ flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1 }}>
                <p style={{ fontWeight: 600, color: 'var(--text-secondary)', margin: '0 0 4px' }} className="text-small">Three verifiable certificates available</p>
                <p style={{ color: 'var(--text-tertiary)', lineHeight: 1.6, margin: '0 0 12px' }} className="text-xs">
                  Earn your Course 1 certificate after completing all 87 core modules (70%+ on M87), then unlock Course 2 (Virtual CFO) and Course 3 (Tax Investigations &amp; Disputes), each with its own verifiable certificate.
                </p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ flex: 1, height: 4, borderRadius: 4, background: 'var(--bg-surface)', overflow: 'hidden' }}>
                    <motion.div initial={{ width: 0 }} animate={{ width: `${course1Progress.percentage}%` }} transition={{ duration: 1.2, delay: 0.5 }}
                      style={{ height: '100%', borderRadius: 4, background: 'linear-gradient(90deg,#E8B84B,#9B6FD0)', boxShadow: '0 0 8px rgba(232,184,75,0.3)' }} />
                  </div>
                  <span style={{ color: 'var(--ac-cyan)', fontFamily: 'monospace', flexShrink: 0 }} className="text-tiny">{course1Progress.completedCount}/87</span>
                </div>
              </div>
            </div>
          )}
        </motion.div>

        {/* ── Quick actions row ── */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }}
          style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 10 }}>
          {[
            { label: 'Continue learning', icon: Play, color: '#4ECDC4', href: `/course/${nextModule}` },
            { label: 'View all courses', icon: BookOpen, color: '#9B6FD0', href: '/courses' },
            { label: 'Virtual CFO track', icon: Sparkles, color: '#D97757', action: () => { setSelectedCourseId('uk-virtual-cfo'); setExpandedParts(new Set(['uk-virtual-cfo:1'])) } },
            { label: 'Tax Investigations', icon: Shield, color: '#2dd4bf', action: () => { setSelectedCourseId('uk-tax-investigations'); setExpandedParts(new Set(['uk-tax-investigations:1'])) } },
            { label: 'Certificates', icon: Award, color: '#E8B84B', href: '/certificate' },
          ].map(({ label, icon: Icon, color, href, action }) => (
            <motion.div key={label}
              whileHover={{ scale: 1.03, y: -2 }} whileTap={{ scale: 0.97 }}
              onClick={() => { if (action) action(); else if (href) router.push(href) }}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderRadius: 13,
                background: 'var(--card-bg)', border: `1px solid ${color}22`, cursor: 'pointer',
                transition: 'all 0.15s',
              }}>
              <div style={{ width: 32, height: 32, borderRadius: 9, background: `${color}18`, border: `1px solid ${color}30`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon size={15} color={color} />
              </div>
              <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }} className="text-xs">{label}</span>
              <ChevronRight size={12} color={`${color}60`} style={{ marginLeft: 'auto', flexShrink: 0 }} />
            </motion.div>
          ))}
        </motion.div>

        {/* ── UKATI Desktop App Download Card (Web browser only) ── */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          style={{
            marginTop: 18,
            background: 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 10%, var(--card-bg)), var(--card-bg))',
            border: '1px solid var(--border-medium)',
            borderRadius: 18,
            padding: '18px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 18,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flex: '1 1 280px' }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'rgba(232,184,75,0.14)',
                border: '1px solid rgba(232,184,75,0.34)',
                color: '#E8B84B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Laptop size={20} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                  UKATI Desktop App
                </h2>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(82,217,139,0.14)',
                    color: '#52D98B',
                  }}
                >
                  v{desktopAppDownload.version}
                </span>
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 12.5, color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
                Download for Windows or Apple macOS — includes all 3 courses, Real-Classroom AI Tutor, Welcome Back resume, and native Exam Lockdown.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <a
              href={desktopAppDownload.windows.x64.url}
              download={desktopAppDownload.windows.x64.fileName}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 14px',
                borderRadius: 10,
                background: 'rgba(78,205,196,0.14)',
                border: '1px solid rgba(78,205,196,0.35)',
                color: 'var(--text-primary)',
                fontSize: 12.5,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              <Download size={14} /> Windows (.exe)
            </a>
            <a
              href={desktopAppDownload.apple.appleSilicon.url}
              download={desktopAppDownload.apple.appleSilicon.fileName}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 14px',
                borderRadius: 10,
                background: 'rgba(232,184,75,0.14)',
                border: '1px solid rgba(232,184,75,0.35)',
                color: 'var(--text-primary)',
                fontSize: 12.5,
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              <Download size={14} /> Mac Apple Silicon
            </a>
            <a
              href={desktopAppDownload.apple.intel.url}
              download={desktopAppDownload.apple.intel.fileName}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '9px 14px',
                borderRadius: 10,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                fontSize: 12.5,
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              <Download size={14} /> Mac Intel
            </a>
            <Link
              href="/download"
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: 'var(--ac-cyan)',
                textDecoration: 'none',
                padding: '6px 8px',
              }}
            >
              All versions →
            </Link>
          </div>
        </motion.div>

      </div>
    </div>
  )
}
