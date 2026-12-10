import { NextRequest, NextResponse } from 'next/server'
import { getSectionLessonPlan } from '@/lib/lessonBeats'
import { requireRequestUser } from '@/lib/auth/request-user'
import { checkModuleAccess } from '@/lib/course-access'
import { MODULE_ID_PATTERN } from '@/lib/quiz-security'

export async function GET(req: NextRequest) {
  const moduleId = req.nextUrl.searchParams.get('moduleId')
  const sectionId = req.nextUrl.searchParams.get('sectionId')

  if (!moduleId || !MODULE_ID_PATTERN.test(moduleId) || !sectionId) {
    return NextResponse.json({ error: 'moduleId and sectionId required' }, { status: 400 })
  }

  try {
    const auth = await requireRequestUser(req)
    if (auth instanceof NextResponse) return auth
    const { user } = auth

    const access = await checkModuleAccess(user.id, moduleId)
    if (!access.allowed) {
      return NextResponse.json(
        {
          error: access.courseLocked
            ? `Complete ${access.requiredCourseTitle} before unlocking this course`
            : 'Complete the previous module assessment first',
          prerequisite: access.prerequisite,
          courseLocked: access.courseLocked,
          requiredCourseId: access.requiredCourseId,
          requiredCourseTitle: access.requiredCourseTitle,
          nextRequiredModule: access.nextRequiredModule,
        },
        { status: 403 }
      )
    }

    const plan = getSectionLessonPlan(moduleId, sectionId)
    return NextResponse.json({
      content: plan.annotatedHtml,
      beatCount: plan.beats.length,
    })
  } catch (err) {
    console.error('section-content route error:', err)
    return NextResponse.json({ content: '' }, { status: 500 })
  }
}
