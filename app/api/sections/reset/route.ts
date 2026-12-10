import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'
import { requireRequestUser } from '@/lib/auth/request-user'
import { checkModuleAccess } from '@/lib/course-access'
import { MODULE_ID_PATTERN } from '@/lib/quiz-security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Resets a student's interactive classroom section walkthrough (`section_progress`)
 * for a single module so they can re-learn the module cleanly from Section 1.
 *
 * IMPORTANT: Never modifies `module_progress`, `quiz_results`, `students.completed_modules`,
 * or `certificates`, so revising an already-passed module keeps all earned progress safe.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireRequestUser(req)
    if (auth instanceof NextResponse) return auth
    const { user } = auth

    const body = await req.json().catch(() => ({})) as { moduleId?: string }
    const moduleId = body.moduleId ?? ''
    if (!MODULE_ID_PATTERN.test(moduleId)) {
      return NextResponse.json({ error: 'Valid moduleId required' }, { status: 400 })
    }

    const access = await checkModuleAccess(user.id, moduleId)
    if (!access.allowed) {
      return NextResponse.json(
        { error: 'Module is locked', prerequisite: access.prerequisite },
        { status: 403 }
      )
    }

    const { error } = await supabaseAdmin
      .from('section_progress')
      .delete()
      .eq('student_id', user.id)
      .eq('module_id', moduleId)

    if (error) throw error

    return NextResponse.json({ ok: true, moduleId })
  } catch (err) {
    console.error('/api/sections/reset error:', err)
    return NextResponse.json({ error: 'Failed to reset module walkthrough' }, { status: 500 })
  }
}
