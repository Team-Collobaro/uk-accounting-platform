import {
  ALL_MODULE_TITLES,
  COURSE_BY_ID,
  COURSES,
  getCourseForCertificateTitle,
  getCourseProgress,
  getModuleCode,
  getPrerequisiteCourseChain,
  type CourseId,
} from '@/lib/courses'

/** The slice of the /api/progress response the desktop dashboard reads. */
export interface DesktopProgress {
  completedModules: string[]
  nextRecommendedModule?: string
  avgQuizScore?: number | null
  /** Present on the real API response; used to tell "no quizzes yet" from a genuine 0%. */
  quizResults?: unknown[]
  certificates: Array<{
    id: string
    course_title?: string
    verification_code: string
    final_score: number
    completion_date: string
  }>
}

export type DashboardPhase = 'new' | 'in-progress' | 'complete'

export interface PartSummary {
  key: string
  badge: string
  number: number
  title: string
  done: number
  total: number
}

export interface BlockingPrerequisiteSummary {
  courseId: CourseId
  order: number
  shortTitle: string
  completedCount: number
  totalCount: number
  nextModuleId: string
  nextModuleCode: string
}

export interface DashboardView {
  courseId: CourseId
  courseOrder: number
  courseTitle: string
  courseShortTitle: string
  hours: number
  isUnlocked: boolean
  prerequisiteOrder: number | null
  blockingPrereq: BlockingPrerequisiteSummary | null
  phase: DashboardPhase
  completed: number
  total: number
  percent: number
  /** Next module to study; null once every module in this course is complete. */
  next: { id: string; title: string; partNumber: number | null } | null
  nextPartBadge: string | null
  /** Average quiz score as a whole percentage, or null when there is nothing to average. */
  avgScore: number | null
  parts: PartSummary[]
  /** Verification code of an actual earned certificate for this course, else null. */
  certificateCode: string | null
  /** Summary for all 3 courses in pathway order for the course switcher strip. */
  courseSummaries: Array<{
    id: CourseId
    order: number
    shortTitle: string
    completedCount: number
    totalCount: number
    percentage: number
    isUnlocked: boolean
    isCompleted: boolean
  }>
}

export function deriveDashboard(progress: DesktopProgress, courseId: CourseId = 'uk-accounting'): DashboardView {
  const course = COURSE_BY_ID[courseId]
  const courseModules = course.moduleIds
  const allCompletedSet = new Set(progress.completedModules)
  const completedSet = new Set(progress.completedModules.filter((id) => courseModules.includes(id)))
  const total = courseModules.length
  const completed = completedSet.size
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100)

  const courseSummaries = COURSES.map((c) => {
    const p = getCourseProgress(c.id, allCompletedSet)
    return {
      id: c.id,
      order: c.order,
      shortTitle: c.shortTitle,
      completedCount: p.completedCount,
      totalCount: p.totalCount,
      percentage: p.percentage,
      isUnlocked: p.isUnlocked,
      isCompleted: p.isCompleted,
    }
  })

  const currentCourseProg = getCourseProgress(courseId, allCompletedSet)
  const prereqChain = getPrerequisiteCourseChain(courseId)
  const blockingCourse = prereqChain.find((c) => !getCourseProgress(c.id, allCompletedSet).isCompleted) ?? null
  const blockingPrereq: BlockingPrerequisiteSummary | null = blockingCourse
    ? (() => {
        const bp = getCourseProgress(blockingCourse.id, allCompletedSet)
        return {
          courseId: blockingCourse.id,
          order: blockingCourse.order,
          shortTitle: blockingCourse.shortTitle,
          completedCount: bp.completedCount,
          totalCount: bp.totalCount,
          nextModuleId: bp.nextRecommendedModule,
          nextModuleCode: getModuleCode(bp.nextRecommendedModule),
        }
      })()
    : null

  // The API reports 'm01' when everything is complete, so completion is decided here, not from that field.
  let nextId: string | null = null
  if (completed < total) {
    const rec = progress.nextRecommendedModule
    nextId = rec && courseModules.includes(rec) && !completedSet.has(rec)
      ? rec
      : courseModules.find((id) => !completedSet.has(id)) ?? null
  }
  const nextPart = nextId ? course.parts.find((p) => p.modules.includes(nextId!)) : undefined

  const hasQuizData = (progress.quizResults?.length ?? 0) > 0 || (progress.avgQuizScore ?? 0) > 0
  const avgScore = hasQuizData && typeof progress.avgQuizScore === 'number' && Number.isFinite(progress.avgQuizScore)
    ? Math.round(progress.avgQuizScore)
    : null

  // Match certificate to this course (fallback to certificates[0] for Course 1 when course_title is absent)
  const matchingCert = (progress.certificates ?? []).find((cert) => {
    if (!cert.course_title) return courseId === 'uk-accounting'
    return getCourseForCertificateTitle(cert.course_title)?.id === courseId
  })

  const directPrereq = course.prerequisiteCourseId ? COURSE_BY_ID[course.prerequisiteCourseId] : null

  return {
    courseId,
    courseOrder: course.order,
    courseTitle: course.title,
    courseShortTitle: course.shortTitle,
    hours: course.hours,
    isUnlocked: currentCourseProg.isUnlocked,
    prerequisiteOrder: directPrereq?.order ?? null,
    blockingPrereq,
    phase: completed === 0 ? 'new' : completed >= total ? 'complete' : 'in-progress',
    completed,
    total,
    percent,
    next: nextId
      ? {
          id: nextId,
          title: ALL_MODULE_TITLES[nextId] ?? getModuleCode(nextId),
          partNumber: nextPart?.number ?? null,
        }
      : null,
    nextPartBadge: nextPart?.badge ?? null,
    avgScore,
    parts: course.parts.map((p) => ({
      key: p.key,
      badge: p.badge,
      number: p.number,
      title: p.title,
      done: p.modules.filter((id) => completedSet.has(id)).length,
      total: p.modules.length,
    })),
    certificateCode: matchingCert?.verification_code ?? null,
    courseSummaries,
  }
}
