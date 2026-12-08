import { supabaseAdmin } from '@/lib/supabase-server'
import {
  getCourseForModule,
  getPrerequisiteCourseChain,
  getPreviousModuleId,
  isValidModuleId,
  type CourseId,
} from '@/lib/courses'

export function moduleNumber(moduleId: string): number | null {
  if (!/^m(?:0[1-9]|[1-7][0-9]|8[0-7])$/.test(moduleId)) return null
  return Number(moduleId.slice(1))
}

export function previousModuleId(moduleId: string): string | null {
  return getPreviousModuleId(moduleId)
}

export interface ModuleAccessResult {
  allowed: boolean
  prerequisite: string | null
  courseLocked: boolean
  requiredCourseId?: CourseId
  requiredCourseTitle?: string
  nextRequiredModule?: string
}

export async function checkModuleAccess(studentId: string, moduleId: string): Promise<ModuleAccessResult> {
  if (!isValidModuleId(moduleId)) {
    return { allowed: false, prerequisite: null, courseLocked: false }
  }
  if (moduleId === 'm01') {
    return { allowed: true, prerequisite: null, courseLocked: false }
  }

  const course = getCourseForModule(moduleId)
  if (!course) {
    return { allowed: false, prerequisite: null, courseLocked: false }
  }

  const prereqChain = getPrerequisiteCourseChain(course.id)
  if (prereqChain.length > 0) {
    const indexInCourse = course.moduleIds.indexOf(moduleId)
    const prevInCourse = indexInCourse > 0 ? course.moduleIds[indexInCourse - 1] : null

    const { data, error } = await supabaseAdmin
      .from('module_progress')
      .select('module_id')
      .eq('student_id', studentId)
      .eq('status', 'completed')

    if (error) throw error
    const completed = new Set((data ?? []).map((row: { module_id: string }) => row.module_id))

    for (const prereqCourse of prereqChain) {
      const firstMissingInPrereq = prereqCourse.moduleIds.find((id) => !completed.has(id))
      if (firstMissingInPrereq) {
        return {
          allowed: false,
          prerequisite: prereqCourse.finalModuleId,
          courseLocked: true,
          requiredCourseId: prereqCourse.id,
          requiredCourseTitle: prereqCourse.title,
          nextRequiredModule: firstMissingInPrereq,
        }
      }
    }

    if (prevInCourse && !completed.has(prevInCourse)) {
      return {
        allowed: false,
        prerequisite: prevInCourse,
        courseLocked: false,
      }
    }

    return { allowed: true, prerequisite: prevInCourse, courseLocked: false }
  }

  const prerequisite = previousModuleId(moduleId)
  if (!prerequisite) {
    return { allowed: moduleId === 'm01', prerequisite: null, courseLocked: false }
  }

  const { data, error } = await supabaseAdmin
    .from('module_progress')
    .select('module_id')
    .eq('student_id', studentId)
    .eq('module_id', prerequisite)
    .eq('status', 'completed')
    .maybeSingle()

  if (error) throw error
  return {
    allowed: Boolean(data),
    prerequisite,
    courseLocked: false,
  }
}

export async function canAccessModule(studentId: string, moduleId: string): Promise<boolean> {
  const result = await checkModuleAccess(studentId, moduleId)
  return result.allowed
}
