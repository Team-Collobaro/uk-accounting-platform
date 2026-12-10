import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-server'
import { requireRequestUser } from '@/lib/auth/request-user'
import { generateQuiz } from '@/lib/anthropic'
import { logUsage } from '@/lib/costTracker'
import {
  MODULE_ID_PATTERN,
  QUIZ_ATTEMPT_MINUTES,
  publicQuizQuestions,
  validateGeneratedQuiz,
} from '@/lib/quiz-security'
import { canAccessModule, previousModuleId } from '@/lib/course-access'
import { getRawModule } from '@/lib/courseCatalogData'
import type { QuizQuestion } from '@/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function cleanHtmlToText(html: string): string {
  return (html || '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireRequestUser(req)
    if (auth instanceof NextResponse) return auth
    const { user } = auth

    const body = await req.json() as {
      moduleId: string
      moduleTitle?: string
      partNumber?: number
      partTitle?: string
      count?: number
    }

    const { moduleId, moduleTitle, partNumber, partTitle } = body
    const requestedCount = Number.isInteger(body.count) ? Math.min(12, Math.max(1, body.count!)) : 5

    if (!MODULE_ID_PATTERN.test(moduleId ?? '')) {
      return NextResponse.json({ error: 'A valid moduleId is required' }, { status: 400 })
    }
    const [hasAccess, priorAttemptsRes] = await Promise.all([
      canAccessModule(user.id, moduleId),
      supabaseAdmin
        .from('quiz_results')
        .select('id', { count: 'exact', head: true })
        .eq('student_id', user.id)
        .eq('module_id', moduleId),
    ])

    if (!hasAccess) {
      return NextResponse.json(
        { error: 'Complete the previous module assessment first', prerequisite: previousModuleId(moduleId) },
        { status: 403 }
      )
    }

    const priorAttemptCount = priorAttemptsRes.count ?? 0
    const isRetake = priorAttemptCount > 0

    const rawModule = getRawModule(moduleId)
    let questions: QuizQuestion[] = []

    // 1. Primary: Use pre-authored curated questions from courseDataRaw.json if present
    // On retakes, shuffle both question order and A-D option order so students cannot memorize letter positions.
    if (rawModule?.quiz && Array.isArray(rawModule.quiz) && rawModule.quiz.length > 0) {
      const pool = isRetake ? shuffleArray(rawModule.quiz) : rawModule.quiz
      const takeCount = Math.min(requestedCount, pool.length)
      const curatedCandidates = pool.slice(0, takeCount).map((q: any, idx: number) => {
        const rawOptions = (q.options || []) as Array<{ text?: string; correct?: boolean } | string>
        const origCorrectIdx = q.correctIndex !== undefined && q.correctIndex >= 0
          ? q.correctIndex
          : rawOptions.findIndex((opt) => typeof opt === 'object' && opt?.correct === true)
        const safeOrigCorrectIdx = origCorrectIdx >= 0 && origCorrectIdx < rawOptions.length ? origCorrectIdx : 0

        const taggedOptions = rawOptions.map((opt, optIdx) => ({
          text: (typeof opt === 'string' ? opt : (opt.text || '')).trim(),
          isCorrect: optIdx === safeOrigCorrectIdx,
        }))
        const orderedOptions = isRetake ? shuffleArray(taggedOptions) : taggedOptions

        const formattedOptions = orderedOptions.map((opt, optIdx) => `${LETTERS[optIdx]}. ${opt.text}`)
        const finalCorrectIdx = Math.max(0, orderedOptions.findIndex((opt) => opt.isCorrect))
        const correctChoice = LETTERS[finalCorrectIdx]

        return {
          id: `q${idx + 1}`,
          question: q.question?.trim() || `Question ${idx + 1}`,
          options: formattedOptions,
          correct: correctChoice,
          explanation: q.feedback?.trim() || `The correct answer is ${formattedOptions[finalCorrectIdx]}.`,
          topic: q.topic?.trim() || rawModule.title || moduleTitle || moduleId,
        }
      })

      try {
        questions = validateGeneratedQuiz(curatedCandidates, takeCount)
      } catch (validationErr) {
        console.warn('Curated questions failed validation, falling back to AI/RAG:', validationErr)
        questions = []
      }
    }

    // 2. Secondary: If no curated questions, extract canonical learning content & generate via Claude
    if (questions.length === 0) {
      let ragContext = ''

      // Extract text from course sections in courseDataRaw.json
      if (rawModule?.sections && Array.isArray(rawModule.sections)) {
        const learningSections = rawModule.sections.filter(
          (s: any) => s.title?.trim().toLowerCase() !== 'knowledge check'
        )
        ragContext = learningSections
          .map((s: any) => {
            const plain = cleanHtmlToText(s.contentHtml || '')
            return `### ${s.title}\n${plain}`
          })
          .filter((t: string) => t.length > 25)
          .join('\n\n---\n\n')
      }

      // Fallback: Check Supabase course_chunks by module_id
      if (!ragContext.trim()) {
        try {
          const { data: dbChunks } = await supabaseAdmin
            .from('course_chunks')
            .select('content, section_title')
            .eq('module_id', moduleId)
            .order('section_order')
            .limit(10)

          if (dbChunks && dbChunks.length > 0) {
            ragContext = dbChunks
              .filter((c: any) => c.section_title?.trim().toLowerCase() !== 'knowledge check')
              .map((c: any) => c.content)
              .join('\n\n---\n\n')
          }
        } catch (dbErr) {
          console.warn('Database chunk retrieval failed:', dbErr)
        }
      }

      if (!ragContext.trim()) {
        return NextResponse.json({ error: 'No learning content is available for this module' }, { status: 404 })
      }

      const mod = {
        id: moduleId,
        title: moduleTitle ?? rawModule?.title ?? moduleId,
        partNumber: partNumber ?? 1,
        partTitle: partTitle ?? '',
        content: ragContext,
        order: 0,
      }

      try {
        const generated = await generateQuiz({ module: mod, ragContext, count: requestedCount })
        questions = validateGeneratedQuiz(generated, requestedCount)

        try {
          await logUsage(user.id, `quiz-${moduleId}-${Date.now()}`, 800, 500)
        } catch (logErr) {
          console.warn('Failed to log token usage:', logErr)
        }
      } catch (genErr) {
        console.error('AI quiz generation failed:', genErr)
        throw genErr
      }
    }

    const expiresAt = new Date(Date.now() + QUIZ_ATTEMPT_MINUTES * 60_000).toISOString()

    // Expire any existing active attempts for this module
    const { error: expireError } = await supabaseAdmin
      .from('quiz_attempts')
      .update({ status: 'expired' })
      .eq('student_id', user.id)
      .eq('module_id', moduleId)
      .eq('status', 'active')
    if (expireError) throw expireError

    // Insert the new attempt
    const { data: attempt, error: attemptError } = await supabaseAdmin
      .from('quiz_attempts')
      .insert({ student_id: user.id, module_id: moduleId, questions, expires_at: expiresAt })
      .select('id, expires_at')
      .single()
    if (attemptError) throw attemptError

    return NextResponse.json({
      attemptId: attempt.id,
      expiresAt: attempt.expires_at,
      attemptNumber: priorAttemptCount + 1,
      questions: publicQuizQuestions(questions),
    })
  } catch (err: unknown) {
    console.error('/api/quiz error:', err)
    return NextResponse.json({ error: 'Failed to prepare assessment questions' }, { status: 500 })
  }
}
