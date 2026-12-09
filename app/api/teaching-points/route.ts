import { NextRequest, NextResponse } from 'next/server'
import { getSectionLessonPlan } from '@/lib/lessonBeats'
import { parseSavedClassroomState } from '@/lib/classroomEngine'
import { createServerSupabaseClient, supabaseAdmin } from '@/lib/supabase-server'
import { canAccessModule, previousModuleId } from '@/lib/course-access'
import { MODULE_ID_PATTERN } from '@/lib/quiz-security'
import type { ChatMessage } from '@/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const moduleId = req.nextUrl.searchParams.get('moduleId')
  const sectionId = req.nextUrl.searchParams.get('sectionId')
  if (!moduleId || !MODULE_ID_PATTERN.test(moduleId) || !sectionId) {
    return NextResponse.json({ error: 'Valid moduleId and sectionId required' }, { status: 400 })
  }

  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!await canAccessModule(user.id, moduleId)) {
      return NextResponse.json(
        { error: 'Complete the previous module assessment first', prerequisite: previousModuleId(moduleId) },
        { status: 403 }
      )
    }

    const plan = getSectionLessonPlan(moduleId, sectionId)

    // Restore persisted classroom state + active conversation if student is resuming this section
    let savedState = null
    let savedSession: { id: string; messages: Array<{ role: 'user' | 'assistant'; content: string }> } | null = null

    try {
      const { data: secRow } = await supabaseAdmin
        .from('section_progress')
        .select('teaching_points, status')
        .eq('student_id', user.id)
        .eq('module_id', moduleId)
        .eq('section_id', sectionId)
        .maybeSingle()

      if (secRow?.teaching_points) {
        const parsed = parseSavedClassroomState(secRow.teaching_points, plan.beats.length)
        if (parsed && parsed.phase !== 'COMPLETE') {
          savedState = parsed
          if (parsed.sessionId) {
            const { data: sessionRow } = await supabaseAdmin
              .from('tutor_sessions')
              .select('id, messages')
              .eq('id', parsed.sessionId)
              .eq('student_id', user.id)
              .maybeSingle()

            if (sessionRow?.messages && Array.isArray(sessionRow.messages) && sessionRow.messages.length > 0) {
              const msgs = (sessionRow.messages as ChatMessage[])
                .slice(-24)
                .map((m) => ({ role: m.role, content: m.content }))
              savedSession = { id: sessionRow.id as string, messages: msgs }
            }
          }
        }
      }
    } catch {
      // If section_progress cannot be queried, start fresh gracefully
    }

    return NextResponse.json({
      beats: plan.beats.map(({ id, index, title, kind, keyFacts }) => ({
        id,
        index,
        title,
        kind,
        keyFacts,
      })),
      points: plan.beats.map((b) => b.title),
      pointContents: plan.beats.map((b) => b.content),
      savedState,
      savedSession,
    })
  } catch (err) {
    console.error('teaching-points route error:', err)
    return NextResponse.json({ beats: [], points: [], pointContents: [], savedState: null, savedSession: null })
  }
}
