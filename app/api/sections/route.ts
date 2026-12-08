import { NextRequest, NextResponse } from 'next/server'
import { getRawModule } from '@/lib/courseCatalogData'
import explainers from '@/lib/explainers.json'
import sectionExplainers from '@/lib/section-explainers.json'
import type { StoredExplainer } from '@/lib/explainer'
import { createServerSupabaseClient } from '@/lib/supabase-server'
import { checkModuleAccess } from '@/lib/course-access'
import { MODULE_ID_PATTERN } from '@/lib/quiz-security'
import { getCourseForModule, getPartForModule } from '@/lib/courses'

const sectionVideos = sectionExplainers as unknown as Record<string, StoredExplainer>

export async function GET(req: NextRequest) {
  const moduleId = req.nextUrl.searchParams.get('moduleId')
  if (!moduleId || !MODULE_ID_PATTERN.test(moduleId)) {
    return NextResponse.json({ error: 'Valid moduleId required' }, { status: 400 })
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
    const course = getCourseForModule(moduleId)
    const part = getPartForModule(moduleId)

    if (!rawModule || !rawModule.sections || rawModule.sections.length === 0) {
      return NextResponse.json({
        courseId: course?.id ?? 'uk-accounting',
        courseTitle: course?.title ?? 'UK Bookkeeping, Accounting & Taxation',
        partBadge: part?.badge ?? 'Part 1',
        partNumber: part?.number ?? 1,
        partTitle: part?.title ?? '',
        module_title: 'Unknown Module',
        meta: '',
        learningObjHtml: '',
        sections: [{ section_id: '1.1', section_title: 'Overview', section_order: 1 }],
      })
    }

    const sections = rawModule.sections.map((s, idx) => ({
      section_id: s.id,
      section_title: s.title,
      section_order: idx + 1,
      aiPractice: s.aiPractice || null,
      explainer: sectionVideos[`${moduleId}/${s.id}`]?.scenes ?? null,
    }))

    return NextResponse.json({
      courseId: course?.id ?? rawModule.courseId ?? 'uk-accounting',
      courseTitle: course?.title ?? 'UK Bookkeeping, Accounting & Taxation',
      partBadge: part?.badge ?? 'Part 1',
      partNumber: part?.number ?? 1,
      partTitle: part?.title ?? '',
      module_title: rawModule.title,
      meta: rawModule.meta || '',
      learningObjHtml: rawModule.learningObjHtml || '',
      hookHtml: rawModule.hookHtml || '',
      hookText: rawModule.hookText || '',
      animHtml: rawModule.animHtml || '',
      animPrefix: rawModule.animPrefix || null,
      animScenes: rawModule.animScenes || null,
      explainer: (explainers as unknown as Record<string, StoredExplainer>)[moduleId]?.scenes ?? null,
      sections,
    })
  } catch (err) {
    console.error('sections route error:', err)
    return NextResponse.json({ sections: [] }, { status: 500 })
  }
}
