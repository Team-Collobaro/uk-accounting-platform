import { NextRequest, NextResponse } from 'next/server'
import { getStudent, saveSession, updateSession, supabaseAdmin } from '@/lib/supabase-server'
import { requireRequestUser } from '@/lib/auth/request-user'
import { searchSimilar } from '@/lib/retrieval'
import { anthropicClient, tutorStream } from '@/lib/anthropic'
import { logUsage, calculateCost } from '@/lib/costTracker'
import type { ChatMessage } from '@/types'
import { canAccessModule, previousModuleId } from '@/lib/course-access'
import { MODULE_ID_PATTERN } from '@/lib/quiz-security'
import { getSectionLessonPlan } from '@/lib/lessonBeats'
import { getModuleSections, getSectionContent } from '@/lib/courseHtml'
import {
  buildClassroomTaskPrompt,
  createInitialClassroomState,
  evaluateStudentReply,
  parseSavedClassroomState,
  transitionClassroomState,
  type ClassroomState,
} from '@/lib/classroomEngine'
import explainers from '@/lib/explainers.json'
import sectionExplainers from '@/lib/section-explainers.json'
import type { StoredExplainer } from '@/lib/explainer'

// Module intros ("m23") and lesson sections ("m23/s02")
const videoStores = [explainers, sectionExplainers] as unknown as Record<string, StoredExplainer>[]
const videoNarration = (id: string) => videoStores.find((s) => s[id])?.[id]?.scenes.map((s) => s.narration).join(' ') ?? null

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRequestUser(req)
    if (auth instanceof NextResponse) return auth
    const { user } = auth

    const body = await req.json() as {
      message: string
      moduleId: string
      sessionId?: string
      moduleTitle?: string
      partNumber?: number
      partTitle?: string
      currentSection?: { sectionId: string; sectionTitle: string; sectionOrder: number }
      completedSections?: string[]
      explainerIds?: string[]
      /** Optional hint to reset a completed section for a fresh walkthrough */
      resetSection?: boolean
      /** Optional missed quiz topics to focus on during weak-area review */
      weakTopicsFocus?: string[]
    }

    const {
      message,
      moduleId,
      sessionId,
      moduleTitle,
      partNumber,
      partTitle,
      currentSection,
      completedSections,
      explainerIds,
      resetSection,
      weakTopicsFocus,
    } = body

    if (!message || !MODULE_ID_PATTERN.test(moduleId ?? '') || message.length > 8_000) {
      return NextResponse.json({ error: 'message and moduleId are required' }, { status: 400 })
    }
    const sectionId = currentSection?.sectionId ?? ''
    const sectionTitle = currentSection?.sectionTitle ?? moduleTitle ?? moduleId
    const plan = sectionId ? getSectionLessonPlan(moduleId, sectionId) : { beats: [], annotatedHtml: '' }
    const beats = plan.beats

    // 1. Run independent access, student, section progress, and session queries in parallel (1 roundtrip instead of 4)
    const [hasAccess, student, secProgressRes, clientSessionRes] = await Promise.all([
      canAccessModule(user.id, moduleId),
      getStudent(user.id),
      sectionId && !resetSection
        ? supabaseAdmin
            .from('section_progress')
            .select('teaching_points')
            .eq('student_id', user.id)
            .eq('module_id', moduleId)
            .eq('section_id', sectionId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      sessionId
        ? supabaseAdmin
            .from('tutor_sessions')
            .select('messages')
            .eq('id', sessionId)
            .eq('student_id', user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ])

    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Complete the previous module assessment first', prerequisite: previousModuleId(moduleId) },
        { status: 403 }
      )
    }

    const studentFirstName = (student.name || 'Student').split(/\s+/)[0] || 'Student'

    const mod = {
      id: moduleId,
      title: moduleTitle ?? moduleId,
      partNumber: partNumber ?? 1,
      partTitle: partTitle ?? '',
      content: '',
      order: 0,
    }

    const afterExplainer = message === '__EXPLAINER_DONE__'
    const isAutoStart = message === '__AUTO_START__' || afterExplainer
    const isSilenceCheckin = message === '__SILENCE_CHECKIN__'
    const isResumeRecap = message === '__RESUME_RECAP__'
    const isWeakReview = message === '__WEAK_REVIEW__'
    const isSystemTrigger = isAutoStart || isSilenceCheckin || isResumeRecap || isWeakReview

    const presented = (Array.isArray(explainerIds) && explainerIds.length ? explainerIds : [moduleId])
      .filter((id): id is string => typeof id === 'string' && (id === moduleId || id.startsWith(`${moduleId}/`)))
      .slice(0, 3)
    const explainerRecap = afterExplainer
      ? (presented.map(videoNarration).filter(Boolean).join(' ') || null)
      : null

    // 2. Restore server-owned ClassroomState from section_progress
    let classroomState: ClassroomState = createInitialClassroomState(beats.length)
    if (sectionId && !resetSection && secProgressRes?.data?.teaching_points) {
      const parsed = parseSavedClassroomState(secProgressRes.data.teaching_points, beats.length)
      if (parsed) {
        if (parsed.phase === 'COMPLETE' && isAutoStart) {
          classroomState = createInitialClassroomState(beats.length)
        } else {
          classroomState = parsed
        }
      }
    }

    // 3. Resolve tutor_sessions row & history (reuses parallel fetch when sessionId was provided)
    let currentSessionId = sessionId || classroomState.sessionId || undefined
    let history: ChatMessage[] = []

    if (sessionId && clientSessionRes?.data?.messages && Array.isArray(clientSessionRes.data.messages)) {
      history = (clientSessionRes.data.messages as ChatMessage[]).slice(-20)
    } else if (sessionId) {
      currentSessionId = undefined
    } else if (currentSessionId) {
      const { data: sessionData } = await supabaseAdmin
        .from('tutor_sessions')
        .select('messages')
        .eq('id', currentSessionId)
        .eq('student_id', user.id)
        .maybeSingle()

      if (sessionData?.messages && Array.isArray(sessionData.messages)) {
        history = (sessionData.messages as ChatMessage[]).slice(-20)
      } else {
        currentSessionId = undefined
      }
    }

    if (!currentSessionId) {
      const session = await saveSession({
        studentId: user.id,
        moduleId,
        messages: [],
        totalTokens: 0,
        totalCostUsd: 0,
      })
      currentSessionId = session.id
    }

    // 4. Evaluate student reply with Structured Answer Judge (before generating Alex's spoken response)
    const lastTutorMessage = [...history].reverse().find((m) => m.role === 'assistant')?.content ?? ''
    const beatBeforeTurn = beats.length > 0 ? beats[Math.min(classroomState.beatIdx, beats.length - 1)] : null

    let judgeInputTokens = 0
    let judgeOutputTokens = 0
    let evaluation = null

    if (!isSystemTrigger && beats.length > 0) {
      evaluation = await evaluateStudentReply({
        client: anthropicClient,
        studentMessage: message,
        lastTutorMessage,
        activeBeat: classroomState.phase === 'WRAP_RECALL' ? null : beatBeforeTurn,
        allBeats: beats,
        phase: classroomState.phase,
      })
      judgeInputTokens = evaluation.inputTokens ?? 0
      judgeOutputTokens = evaluation.outputTokens ?? 0
    }

    // 5. Run deterministic classroom state transition (server owns phase, beat mastery & hard answer gate)
    const transition = transitionClassroomState({
      state: classroomState,
      beats,
      message,
      evaluation,
    })

    const persistedState: ClassroomState = {
      ...transition.nextState,
      sessionId: currentSessionId,
    }

    const sectionLabel = currentSection ? `${currentSection.sectionId} — ${currentSection.sectionTitle}` : mod.title
    const classroomTaskPrompt = beats.length > 0
      ? buildClassroomTaskPrompt({
          studentFirstName,
          sectionLabel,
          transition,
          allBeats: beats,
          explainerRecap,
          weakTopicsFocus: Array.isArray(weakTopicsFocus)
            ? weakTopicsFocus.filter((w): w is string => typeof w === 'string' && w.trim().length > 0).slice(0, 6)
            : null,
        })
      : null

    // 6. Build grounded broader section context (HTML source of truth + FTS fallback)
    let ragContext = sectionId ? getSectionContent(moduleId, sectionId) : ''

    if (!ragContext) {
      const sections = getModuleSections(moduleId)
      if (sections.length > 0) ragContext = getSectionContent(moduleId, sections[0].section_id)
    }

    // On student tangent questions, augment broader context with Postgres FTS chunks within this module
    if (evaluation?.intent === 'question') {
      try {
        const searchChunks = await searchSimilar(message, moduleId, 2)
        if (searchChunks.length > 0) {
          const extra = searchChunks.map((c: { content: string }) => c.content).join('\n\n---\n\n')
          ragContext = ragContext ? `${ragContext}\n\n---\n\n${extra}` : extra
        }
      } catch { /* DB unavailable */ }
    }

    // Fire classroom state persistence concurrently so it never blocks time-to-first-token
    const persistStatePromise = sectionId
      ? Promise.resolve(
          supabaseAdmin
            .from('section_progress')
            .upsert(
              {
                student_id: user.id,
                module_id: moduleId,
                section_id: sectionId,
                section_title: sectionTitle,
                status: transition.sectionComplete ? 'completed' : 'in_progress',
                ...(transition.sectionComplete ? { completed_at: new Date().toISOString() } : {}),
                teaching_point_idx: persistedState.beatIdx,
                teaching_points: persistedState,
              },
              { onConflict: 'student_id,module_id,section_id' }
            )
        ).catch((persistErr) => {
          console.error('Failed to persist classroom state:', persistErr)
        })
      : Promise.resolve()

    // 7. Stream SSE response back to client (emit classroomState FIRST so whiteboard highlights immediately!)
    const encoder = new TextEncoder()
    let streamInputTokens = 0
    let streamOutputTokens = 0
    let fullResponse = ''

    const stream = new ReadableStream({
      async start(controller) {
        try {
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                classroomState: persistedState,
                directive: transition.directive,
                activeBeatIdx: transition.activeBeat?.index ?? null,
                sectionComplete: transition.sectionComplete,
              })}\n\n`
            )
          )

          for await (const chunk of tutorStream({
            student,
            module: mod,
            history,
            message,
            ragContext,
            currentSection,
            completedSections,
            teachingPointIdx: persistedState.beatIdx,
            teachingPointTitle: transition.activeBeat?.title ?? null,
            teachingPointContent: transition.activeBeat?.content ?? null,
            totalTeachingPoints: beats.length,
            allTeachingPoints: beats.map((b) => b.title),
            struggleCount: persistedState.struggleCount,
            explainerRecap,
            classroomTaskPrompt,
            activeBeatContent: transition.activeBeat?.content ?? null,
            activeBeatTitle: transition.activeBeat?.title ?? null,
          })) {
            if (typeof chunk === 'string') {
              fullResponse += chunk
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token: chunk })}\n\n`))
            } else if (chunk.done) {
              streamInputTokens = chunk.inputTokens
              streamOutputTokens = chunk.outputTokens
            }
          }

          const totalInputTokens = judgeInputTokens + streamInputTokens
          const totalOutputTokens = judgeOutputTokens + streamOutputTokens

          // Persist updated session — do not store internal synthetic trigger strings as user chat bubbles
          const assistantMsg: ChatMessage = {
            role: 'assistant',
            content: fullResponse,
            timestamp: new Date().toISOString(),
            tokenCount: streamOutputTokens,
          }
          const updatedMessages = isSystemTrigger
            ? [...history, assistantMsg]
            : [...history, { role: 'user' as const, content: message, timestamp: new Date().toISOString() }, assistantMsg]
          const totalTokens = totalInputTokens + totalOutputTokens
          const cost = calculateCost(totalInputTokens, totalOutputTokens)

          await Promise.all([
            persistStatePromise,
            updateSession(currentSessionId!, updatedMessages, totalTokens, cost),
            logUsage(user.id, currentSessionId!, totalInputTokens, totalOutputTokens),
          ])

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                done: true,
                sessionId: currentSessionId,
                classroomState: persistedState,
                sectionComplete: transition.sectionComplete,
              })}\n\n`
            )
          )
          controller.close()
        } catch (err) {
          console.error('/api/chat stream error:', err)
          const status = (err as { status?: number })?.status
          const text = err instanceof Error ? err.message : ''
          const code = /credit balance/i.test(text) || status === 401 || status === 403 ? 'unavailable'
            : status === 429 || status === 529 ? 'busy'
            : 'failed'
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: code })}\n\n`))
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch (err) {
    console.error('/api/chat error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
