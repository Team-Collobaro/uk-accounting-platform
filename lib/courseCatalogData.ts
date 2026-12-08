import courseData1 from './courseDataRaw.json'
import courseData2 from './virtualCfoDataRaw.json'
import courseData3 from './taxInvestigationsDataRaw.json'
import type { CourseId } from './courses'

export interface AnimSceneSpec {
  sel: string
  name: string
  time: string
  dur: number
  accent: string
  bg: string
  narration: string
  cue?: string
}

export interface RawCourseSection {
  id: string
  title: string
  contentHtml: string
  aiPractice?: unknown
}

export interface RawQuizOption {
  text?: string
  correct?: boolean
}

export interface RawQuizQuestion {
  num?: string
  question: string
  options: Array<RawQuizOption | string>
  correctIndex?: number
  feedback?: string
}

export interface RawCourseModule {
  id: string
  courseId?: CourseId
  title: string
  meta?: string
  learningObjHtml?: string
  hookHtml?: string
  hookText?: string
  animHtml?: string
  animPrefix?: string | null
  animScenes?: AnimSceneSpec[] | null
  sections: RawCourseSection[]
  quiz?: RawQuizQuestion[]
}

const ALL_MODULES: RawCourseModule[] = [
  ...(courseData1 as unknown as RawCourseModule[]).map((m) => ({
    ...m,
    courseId: 'uk-accounting' as CourseId,
  })),
  ...(courseData2 as unknown as RawCourseModule[]).map((m) => ({
    ...m,
    courseId: 'uk-virtual-cfo' as CourseId,
  })),
  ...(courseData3 as unknown as RawCourseModule[]).map((m) => ({
    ...m,
    courseId: 'uk-tax-investigations' as CourseId,
  })),
]

const MODULE_MAP = new Map<string, RawCourseModule>(
  ALL_MODULES.map((m) => [m.id, m])
)

export function getAllRawModules(): RawCourseModule[] {
  return ALL_MODULES
}

export function getRawModule(moduleId: string): RawCourseModule | undefined {
  return MODULE_MAP.get(moduleId)
}
