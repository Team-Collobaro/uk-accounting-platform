import { NextRequest, NextResponse } from 'next/server'
import { createServerSupabaseClient, getStudent, supabaseAdmin } from '@/lib/supabase-server'
import { isEligible, generateCertificate } from '@/lib/certificate'
import { COURSE_BY_ID, isValidCourseId, type CourseId } from '@/lib/courses'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await req.json().catch(() => ({})) as { courseId?: string }
    const courseId: CourseId = isValidCourseId(body.courseId) ? body.courseId : 'uk-accounting'
    const course = COURSE_BY_ID[courseId]

    const student = await getStudent(user.id)

    // Eligibility is derived from server-owned module progress and the course's final quiz.
    const eligible = await isEligible(user.id, courseId)
    if (!eligible) {
      const courseSet = new Set(course.moduleIds)
      const completedInCourse = student.completedModules.filter((id) => courseSet.has(id)).length
      return NextResponse.json(
        {
          error: `All ${course.moduleIds.length} modules in ${course.shortTitle} and the final module quiz (70% or above) are required`,
          courseId,
          completed: completedInCourse,
          required: course.moduleIds.length,
        },
        { status: 403 }
      )
    }

    // Check for existing certificate for THIS course
    const { data: existing } = await supabaseAdmin
      .from('certificates')
      .select('*')
      .eq('student_id', user.id)
      .eq('course_title', course.certificateTitle)
      .order('completion_date', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (existing) {
      if (!existing.is_valid) {
        return NextResponse.json({ error: 'The existing certificate has been revoked' }, { status: 403 })
      }
      return NextResponse.json({ certificate: existing, alreadyIssued: true })
    }

    // Calculate final score (average of quiz results in this course)
    const { data: quizResults } = await supabaseAdmin
      .from('quiz_results')
      .select('module_id, percentage')
      .eq('student_id', user.id)

    const courseModuleSet = new Set(course.moduleIds)
    const courseRows = (quizResults ?? []).filter((r: { module_id: string }) => courseModuleSet.has(r.module_id))
    const scores = courseRows.map((r: { percentage: number }) => Number(r.percentage))
    const finalScore = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : student.avgQuizScore

    const certificate = await generateCertificate(student, finalScore, courseId)

    return NextResponse.json({ certificate, alreadyIssued: false })
  } catch (err) {
    console.error('/api/certificate error:', err)
    return NextResponse.json({ error: 'Failed to generate certificate' }, { status: 500 })
  }
}

export async function GET(_req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: certificates } = await supabaseAdmin
      .from('certificates')
      .select('*')
      .eq('student_id', user.id)
      .eq('is_valid', true)
      .order('completion_date', { ascending: true })

    return NextResponse.json({ certificates: certificates ?? [] })
  } catch (err) {
    console.error('/api/certificate GET error:', err)
    return NextResponse.json({ error: 'Failed to fetch certificates' }, { status: 500 })
  }
}
