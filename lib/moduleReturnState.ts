export type ModuleReturnKind = 'first_visit' | 'in_progress' | 'failed_quiz' | 'completed'

export interface ModuleReturnState {
  kind: ModuleReturnKind
  completedSectionIds: string[]
  lessonSectionCount: number
  allLessonSectionsDone: boolean
  resumeSectionId: string | null
  resumeSectionTitle: string | null
  resumeBeatIdx: number | null
  resumeTotalBeats: number | null
  quizAttemptCount: number
  lastQuizPercentage: number | null
  lastQuizPassed: boolean
  failedWeakAreas: string[]
}

export interface ReturnSectionInfo {
  section_id: string
  section_title: string
}

export interface ReturnSectionProgressRow {
  section_id: string
  status?: string | null
  teaching_point_idx?: number | null
  teaching_points?: unknown
  updated_at?: string | null
}

export interface ReturnModuleProgressRow {
  status?: string | null
  quiz_score?: number | null
  completed_at?: string | null
}

export interface ReturnQuizResultRow {
  score?: number | null
  total?: number | null
  percentage?: number | null
  passed?: boolean | null
  weak_areas?: unknown
  completed_at?: string | null
}

function isKnowledgeCheckTitle(title: string): boolean {
  return title.trim().toLowerCase() === 'knowledge check'
}

function extractSavedBeatInfo(raw: unknown): {
  beatIdx: number | null
  totalBeats: number | null
  hasActivity: boolean
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { beatIdx: null, totalBeats: null, hasActivity: false }
  }
  const obj = raw as Record<string, unknown>
  if (obj.version !== 1) return { beatIdx: null, totalBeats: null, hasActivity: false }

  const beatIdx = typeof obj.beatIdx === 'number' && Number.isFinite(obj.beatIdx) ? Math.max(0, Math.floor(obj.beatIdx)) : null
  const totalBeats = typeof obj.totalBeats === 'number' && Number.isFinite(obj.totalBeats) ? Math.max(0, Math.floor(obj.totalBeats)) : null
  const masteredCount = Array.isArray(obj.masteredBeatIds) ? obj.masteredBeatIds.length : 0
  const hasSession = typeof obj.sessionId === 'string' && obj.sessionId.trim().length > 0
  const hasActivity = masteredCount > 0 || (beatIdx !== null && beatIdx > 0) || Boolean(obj.waitingForAnswer) || hasSession

  return { beatIdx, totalBeats, hasActivity }
}

/**
 * Computes how a returning student should be welcomed back to a module based on
 * persisted Supabase progress (section_progress, module_progress, and quiz_results).
 */
export function deriveModuleReturnState(params: {
  sections: ReturnSectionInfo[]
  sectionProgress: ReturnSectionProgressRow[]
  moduleProgress: ReturnModuleProgressRow | null
  quizResults: ReturnQuizResultRow[]
}): ModuleReturnState {
  const { sections, sectionProgress, moduleProgress, quizResults } = params
  const lessonSections = sections.filter((s) => !isKnowledgeCheckTitle(s.section_title))
  const quizSection = sections.find((s) => isKnowledgeCheckTitle(s.section_title)) ?? null

  const progressBySection = new Map<string, ReturnSectionProgressRow>()
  for (const row of sectionProgress) {
    if (row?.section_id) progressBySection.set(row.section_id, row)
  }

  const completedSectionIds = lessonSections
    .filter((s) => progressBySection.get(s.section_id)?.status === 'completed')
    .map((s) => s.section_id)
  const completedSet = new Set(completedSectionIds)
  const allLessonSectionsDone = lessonSections.length > 0 && completedSectionIds.length >= lessonSections.length

  const quizAttemptCount = quizResults.length
  const latestQuiz = quizResults[0] ?? null
  const lastQuizPercentage =
    latestQuiz && typeof latestQuiz.percentage === 'number' && Number.isFinite(latestQuiz.percentage)
      ? Math.round(latestQuiz.percentage)
      : null
  const hasPassedQuiz = quizResults.some((q) => q.passed === true)
  const isModuleCompleted = moduleProgress?.status === 'completed' || hasPassedQuiz

  const failedWeakAreas = latestQuiz && !latestQuiz.passed && Array.isArray(latestQuiz.weak_areas)
    ? latestQuiz.weak_areas
        .filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        .map((w) => w.trim())
        .slice(0, 6)
    : []

  if (isModuleCompleted) {
    const first = lessonSections[0] ?? sections[0] ?? null
    return {
      kind: 'completed',
      completedSectionIds,
      lessonSectionCount: lessonSections.length,
      allLessonSectionsDone,
      resumeSectionId: first?.section_id ?? null,
      resumeSectionTitle: first?.section_title ?? null,
      resumeBeatIdx: null,
      resumeTotalBeats: null,
      quizAttemptCount,
      lastQuizPercentage,
      lastQuizPassed: true,
      failedWeakAreas: [],
    }
  }

  if (latestQuiz && latestQuiz.passed === false) {
    const first = lessonSections[0] ?? sections[0] ?? null
    return {
      kind: 'failed_quiz',
      completedSectionIds,
      lessonSectionCount: lessonSections.length,
      allLessonSectionsDone,
      resumeSectionId: first?.section_id ?? null,
      resumeSectionTitle: first?.section_title ?? null,
      resumeBeatIdx: null,
      resumeTotalBeats: null,
      quizAttemptCount,
      lastQuizPercentage,
      lastQuizPassed: false,
      failedWeakAreas,
    }
  }

  // Find active in-progress lesson section (prefer most recently updated incomplete section with saved activity)
  const activeLessonRows = lessonSections
    .map((sec) => {
      const row = progressBySection.get(sec.section_id)
      const beatInfo = extractSavedBeatInfo(row?.teaching_points)
      const active = row?.status === 'in_progress' || beatInfo.hasActivity
      return { sec, row, beatInfo, active }
    })
    .filter((entry) => entry.active && !completedSet.has(entry.sec.section_id))

  activeLessonRows.sort((a, b) => {
    const ta = a.row?.updated_at ? Date.parse(a.row.updated_at) : 0
    const tb = b.row?.updated_at ? Date.parse(b.row.updated_at) : 0
    return tb - ta
  })

  const hasAnyPriorProgress =
    completedSectionIds.length > 0 ||
    activeLessonRows.length > 0 ||
    moduleProgress?.status === 'in_progress'

  if (!hasAnyPriorProgress) {
    const first = lessonSections[0] ?? sections[0] ?? null
    return {
      kind: 'first_visit',
      completedSectionIds: [],
      lessonSectionCount: lessonSections.length,
      allLessonSectionsDone: false,
      resumeSectionId: first?.section_id ?? null,
      resumeSectionTitle: first?.section_title ?? null,
      resumeBeatIdx: null,
      resumeTotalBeats: null,
      quizAttemptCount: 0,
      lastQuizPercentage: null,
      lastQuizPassed: false,
      failedWeakAreas: [],
    }
  }

  if (activeLessonRows.length > 0) {
    const target = activeLessonRows[0]
    return {
      kind: 'in_progress',
      completedSectionIds,
      lessonSectionCount: lessonSections.length,
      allLessonSectionsDone,
      resumeSectionId: target.sec.section_id,
      resumeSectionTitle: target.sec.section_title,
      resumeBeatIdx: target.beatInfo.beatIdx,
      resumeTotalBeats: target.beatInfo.totalBeats,
      quizAttemptCount,
      lastQuizPercentage,
      lastQuizPassed: false,
      failedWeakAreas: [],
    }
  }

  // Some lesson sections are completed, pick the next uncompleted lesson section (or Knowledge Check if all lessons done)
  const nextIncomplete = lessonSections.find((s) => !completedSet.has(s.section_id)) ?? quizSection ?? lessonSections[0] ?? null
  return {
    kind: 'in_progress',
    completedSectionIds,
    lessonSectionCount: lessonSections.length,
    allLessonSectionsDone,
    resumeSectionId: nextIncomplete?.section_id ?? null,
    resumeSectionTitle: nextIncomplete?.section_title ?? null,
    resumeBeatIdx: null,
    resumeTotalBeats: null,
    quizAttemptCount,
    lastQuizPercentage,
    lastQuizPassed: false,
    failedWeakAreas: [],
  }
}
