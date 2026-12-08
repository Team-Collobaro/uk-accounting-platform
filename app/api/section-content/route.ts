import { NextRequest, NextResponse } from 'next/server'
import { getRawModule } from '@/lib/courseCatalogData'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { checkModuleAccess } from '@/lib/course-access'
import { MODULE_ID_PATTERN } from '@/lib/quiz-security'

export async function GET(req: NextRequest) {
  const moduleId = req.nextUrl.searchParams.get('moduleId')
  const sectionId = req.nextUrl.searchParams.get('sectionId')

  if (!moduleId || !MODULE_ID_PATTERN.test(moduleId) || !sectionId) {
    return NextResponse.json({ error: 'moduleId and sectionId required' }, { status: 400 })
  }

  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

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

    const rawModule = getRawModule(moduleId)
    if (!rawModule) return NextResponse.json({ content: '' })

    const section = rawModule.sections?.find((s) => s.id === sectionId)
    return NextResponse.json({ content: section?.contentHtml || '' })
  } catch (err) {
    console.error('section-content route error:', err)
    return NextResponse.json({ content: '' }, { status: 500 })
  }
}
