import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient, getStudent, getModuleProgress, supabaseAdmin } from '@/lib/supabase-server'
import { getStudentCost } from '@/lib/costTracker'
import {
  ALL_GRADED_MODULE_IDS,
  COURSES,
  getCourseProgress,
  getNextRecommendedModuleOverall,
  type CourseId,
  type CourseProgressSummary,
} from '@/lib/courses'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const [student, moduleProgress, costReport] = await Promise.all([
      getStudent(user.id),
      getModuleProgress(user.id),
      getStudentCost(user.id),
    ])

    const { data: quizResults } = await supabaseAdmin
      .from('quiz_results')
      .select('*')
      .eq('student_id', user.id)
      .order('completed_at', { ascending: false })

    const { data: certificates } = await supabaseAdmin
      .from('certificates')
      .select('*')
      .eq('student_id', user.id)
      .eq('is_valid', true)

    const completedSet = new Set(
      moduleProgress
        .filter((progress) => progress.status === 'completed')
        .map((progress) => progress.moduleId)
    )

    // Preserve canonical curriculum ordering for completedModules
    const completedModules = ALL_GRADED_MODULE_IDS.filter((id) => completedSet.has(id))
    const nextRecommendedModule = getNextRecommendedModuleOverall(completedSet)

    const courseSummaries = COURSES.map((course) => getCourseProgress(course.id, completedSet))
    const courseProgress: Record<CourseId, CourseProgressSummary> = {
      'uk-accounting': courseSummaries[0],
      'uk-virtual-cfo': courseSummaries[1],
      'uk-tax-investigations': courseSummaries[2],
    }

    const activeCourseId: CourseId = courseProgress['uk-tax-investigations'].isUnlocked
      ? 'uk-tax-investigations'
      : courseProgress['uk-virtual-cfo'].isUnlocked
      ? 'uk-virtual-cfo'
      : 'uk-accounting'
    const overallPercentage = courseProgress[activeCourseId].percentage

    return NextResponse.json({
      completedModules,
      moduleProgress,
      quizResults: quizResults ?? [],
      certificates: certificates ?? [],
      totalCost: costReport.totalCostUsd,
      nextRecommendedModule,
      activeCourseId,
      overallPercentage,
      courses: courseSummaries,
      courseProgress,
      weakTopics: student.weakTopics,
      avgQuizScore: student.avgQuizScore,
    })
  } catch (err) {
    console.error('/api/progress error:', err)
    return NextResponse.json({ error: 'Failed to load progress' }, { status: 500 })
  }
}

export async function POST(_req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Module completion is an assessment result, not a client-controlled state.
    // Section completion belongs to /api/notes; passed quizzes update modules internally.
    return NextResponse.json(
      { error: 'Module completion can only be recorded by a passed quiz' },
      { status: 403 }
    )
  } catch (err) {
    console.error('/api/progress POST error:', err)
    return NextResponse.json({ error: 'Failed to save progress' }, { status: 500 })
  }
}
