import Anthropic from '@anthropic-ai/sdk'
import { CLAUDE_MODEL, NO_THINKING, responseText } from './claude'
import type { LessonBeat } from './lessonBeats'

export type ClassroomPhase = 'INTRO' | 'TEACH' | 'CHECK_ANSWER' | 'WRAP_RECALL' | 'COMPLETE'

export interface ClassroomState {
  version: 1
  phase: ClassroomPhase
  beatIdx: number
  totalBeats: number
  waitingForAnswer: boolean
  struggleCount: number
  masteredBeatIds: string[]
  nudgeCount: number
  sessionId?: string | null
}

export type StudentIntent =
  | 'answer'
  | 'question'
  | 'repeat'
  | 'skip_attempt'
  | 'ready'
  | 'confused'
  | 'hint_request'

export interface AnswerEvaluation {
  intent: StudentIntent
  understood: boolean
  attempted: boolean
  whatStudentDid: string
  missingConcept: string | null
  inputTokens?: number
  outputTokens?: number
}

export type TutorDirectiveKind =
  | 'open_class'
  | 'teach_beat'
  | 'praise_and_next_beat'
  | 'praise_and_wrap_recall'
  | 'hint_and_retry'
  | 'reexplain_analogy'
  | 'worked_walkthrough'
  | 'answer_student_question'
  | 'nudge_to_try'
  | 'repeat_slowly'
  | 'give_hint'
  | 'silence_checkin'
  | 'resume_checkin'
  | 'weak_area_review'
  | 'complete_section'

export interface ClassroomTransition {
  directive: TutorDirectiveKind
  nextState: ClassroomState
  /** The beat being confirmed/answered (if transitioning from one beat to the next) */
  justMasteredBeat: LessonBeat | null
  /** The beat Alex should now highlight and teach / hold focus on */
  activeBeat: LessonBeat | null
  evaluation: AnswerEvaluation | null
  sectionComplete: boolean
}

export function createInitialClassroomState(totalBeats: number): ClassroomState {
  return {
    version: 1,
    phase: 'INTRO',
    beatIdx: 0,
    totalBeats: Math.max(0, totalBeats),
    waitingForAnswer: false,
    struggleCount: 0,
    masteredBeatIds: [],
    nudgeCount: 0,
  }
}

/** Safely normalises persisted JSONB state from `section_progress.teaching_points`. */
export function parseSavedClassroomState(raw: unknown, totalBeats: number): ClassroomState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  if (obj.version !== 1) return null

  const validPhases: ClassroomPhase[] = ['INTRO', 'TEACH', 'CHECK_ANSWER', 'WRAP_RECALL', 'COMPLETE']
  const phase = validPhases.includes(obj.phase as ClassroomPhase)
    ? (obj.phase as ClassroomPhase)
    : 'INTRO'
  const safeTotal = Math.max(0, totalBeats)
  const rawIdx = typeof obj.beatIdx === 'number' && Number.isFinite(obj.beatIdx) ? Math.floor(obj.beatIdx) : 0
  const beatIdx = safeTotal > 0 ? Math.min(Math.max(0, rawIdx), safeTotal - 1) : 0
  const masteredBeatIds = Array.isArray(obj.masteredBeatIds)
    ? obj.masteredBeatIds.filter((id): id is string => typeof id === 'string')
    : []

  return {
    version: 1,
    phase,
    beatIdx,
    totalBeats: safeTotal,
    waitingForAnswer: Boolean(obj.waitingForAnswer),
    struggleCount: typeof obj.struggleCount === 'number' && obj.struggleCount >= 0 ? Math.floor(obj.struggleCount) : 0,
    masteredBeatIds,
    nudgeCount: typeof obj.nudgeCount === 'number' && obj.nudgeCount >= 0 ? Math.floor(obj.nudgeCount) : 0,
    sessionId: typeof obj.sessionId === 'string' && obj.sessionId.trim() ? obj.sessionId : null,
  }
}

const SKIP_ONLY_RE = /^(?:ok(?:ay)?|k|yes|yeah|yep|sure|continue|next|move on|skip|go on|go ahead|got it|understood|i understand|ready|i(?:'| a)?m ready|please continue|i understand\.?\s*i am ready,?\s*please continue\.?)[.!?\s]*$/i
const READY_OPEN_RE = /^(?:ok(?:ay)?|k|yes|yeah|yep|sure|continue|next|go on|go ahead|let'?s go|let'?s start|let'?s continue|start|begin|ready|i(?:'| a)?m ready(?:,?\s*(?:let'?s\s+(?:go|start|continue)|please continue))?|sounds good|got it)[.!?\s]*$/i
const REPEAT_RE = /^(?:repeat|repeat that|say that again|can you repeat|could you repeat|slower|slow down|more slowly|pardon|what did you say)/i
const HINT_RE = /^(?:(?:can|could)\s+(?:you\s+give me|i\s+have)\s+(?:a\s+)?|give me\s+(?:a\s+)?|need\s+(?:a\s+)?|a\s+)?(?:hint|clue)\b/i
const CONFUSED_RE = /\b(give up|too hard|too difficult|don'?t (get|understand|know)|do not (get|understand|know)|confus|i'?m lost|no idea|stuck|makes no sense|explain (?:that )?(?:simply|differently|again)|another way)\b/i

/**
 * Deterministic fast-path classifier for unambiguous classroom control messages
 * so obvious intents (silence nudges, hints, repeats, pure skip attempts) avoid extra LLM latency.
 */
export function classifyFastIntent(message: string, waitingForAnswer: boolean): AnswerEvaluation | null {
  const trimmed = message.trim()
  if (!trimmed) {
    return {
      intent: 'skip_attempt',
      understood: false,
      attempted: false,
      whatStudentDid: 'Sent an empty reply.',
      missingConcept: null,
    }
  }

  if (REPEAT_RE.test(trimmed)) {
    return {
      intent: 'repeat',
      understood: false,
      attempted: false,
      whatStudentDid: 'Asked to repeat or slow down.',
      missingConcept: null,
    }
  }

  if (HINT_RE.test(trimmed)) {
    return {
      intent: 'hint_request',
      understood: false,
      attempted: false,
      whatStudentDid: 'Asked for a hint.',
      missingConcept: null,
    }
  }

  if (waitingForAnswer && SKIP_ONLY_RE.test(trimmed)) {
    return {
      intent: 'skip_attempt',
      understood: false,
      attempted: false,
      whatStudentDid: `Replied "${trimmed}" without attempting the question.`,
      missingConcept: 'Attempt the question using the concept just covered.',
    }
  }

  if (!waitingForAnswer && READY_OPEN_RE.test(trimmed)) {
    return {
      intent: 'ready',
      understood: false,
      attempted: false,
      whatStudentDid: 'Indicated readiness to continue.',
      missingConcept: null,
    }
  }

  if (CONFUSED_RE.test(trimmed) && trimmed.length < 90 && !trimmed.includes('£') && !/\d/.test(trimmed)) {
    return {
      intent: 'confused',
      understood: false,
      attempted: false,
      whatStudentDid: 'Expressed confusion or asked for a simpler explanation.',
      missingConcept: null,
    }
  }

  return null
}

/**
 * Fast structured Judge using Claude Haiku 5.5 (max 180 tokens, strict JSON) that evaluates
 * whether the student actually answered the last tutor question and demonstrated understanding
 * strictly against the active LessonBeat.
 */
export async function evaluateStudentReply(params: {
  client: Anthropic
  studentMessage: string
  lastTutorMessage: string
  activeBeat: LessonBeat | null
  allBeats: LessonBeat[]
  phase: ClassroomPhase
}): Promise<AnswerEvaluation> {
  const { client, studentMessage, lastTutorMessage, activeBeat, allBeats, phase } = params

  const fast = classifyFastIntent(studentMessage, phase === 'CHECK_ANSWER' || phase === 'WRAP_RECALL')
  if (fast) return fast

  const referenceContent =
    phase === 'WRAP_RECALL'
      ? allBeats.map((b, i) => `${i + 1}. ${b.title}: ${b.keyFacts.join(', ') || b.content.slice(0, 160)}`).join('\n')
      : activeBeat
      ? `TOPIC: ${activeBeat.title}\nKEY FACTS: ${activeBeat.keyFacts.join('; ') || 'see content'}\nCONTENT: ${activeBeat.content.slice(0, 800)}`
      : ''

  const judgePrompt = `Strict UK accounting classroom judge. Evaluate ONLY the student's reply against LESSON and TUTOR.
LESSON:
${referenceContent}
TUTOR: ${lastTutorMessage.slice(0, 480)}
STUDENT: ${studentMessage.slice(0, 500)}
Return ONLY minified JSON:
{"intent":"answer"|"question"|"repeat"|"skip_attempt"|"ready"|"confused"|"hint_request","understood":boolean,"attempted":boolean,"whatStudentDid":"short phrase","missingConcept":"missing fact or null"}
Rules: genuine topic question -> intent="question",understood=false,attempted=false. "ok/next/skip" when asked a question -> intent="skip_attempt",understood=false,attempted=false. Correct core rule/number (even rough wording) -> intent="answer",attempted=true,understood=true. Wrong/incomplete answer -> intent="answer",attempted=true,understood=false.`

  try {
    const response = await client.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 120,
      ...NO_THINKING,
      messages: [{ role: 'user', content: judgePrompt }],
    })

    const raw = responseText(response, '{}').trim()
    const start = raw.indexOf('{')
    const end = raw.lastIndexOf('}')
    const cleaned = start !== -1 && end >= start ? raw.slice(start, end + 1) : '{}'
    const parsed = JSON.parse(cleaned) as Partial<AnswerEvaluation>

    const validIntents: StudentIntent[] = [
      'answer', 'question', 'repeat', 'skip_attempt', 'ready', 'confused', 'hint_request',
    ]
    const intent: StudentIntent = validIntents.includes(parsed.intent as StudentIntent)
      ? (parsed.intent as StudentIntent)
      : 'answer'

    return {
      intent,
      understood: Boolean(parsed.understood),
      attempted: Boolean(parsed.attempted),
      whatStudentDid: typeof parsed.whatStudentDid === 'string' && parsed.whatStudentDid.trim()
        ? parsed.whatStudentDid.trim().slice(0, 220)
        : 'Responded to the tutor.',
      missingConcept: typeof parsed.missingConcept === 'string' && parsed.missingConcept.trim()
        ? parsed.missingConcept.trim().slice(0, 220)
        : null,
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    }
  } catch {
    // Safe conservative fallback: treat as an attempted answer requiring gentle confirmation rather than skipping
    return {
      intent: 'answer',
      understood: false,
      attempted: true,
      whatStudentDid: 'Attempted to answer the question.',
      missingConcept: null,
    }
  }
}

/**
 * Pure, deterministic classroom state transition engine.
 * Owns phase advancement, beat mastery, hard answer gating, and struggle escalation
 * so the LLM never hallucinates premature progression.
 */
export function transitionClassroomState(params: {
  state: ClassroomState
  beats: LessonBeat[]
  message: string
  evaluation: AnswerEvaluation | null
}): ClassroomTransition {
  const { state, beats, message, evaluation } = params
  const totalBeats = beats.length
  const safeIdx = totalBeats > 0 ? Math.min(Math.max(0, state.beatIdx), totalBeats - 1) : 0
  const currentBeat = totalBeats > 0 ? beats[safeIdx] : null

  // 1. Opening turn (__AUTO_START__ or __EXPLAINER_DONE__)
  if (message === '__AUTO_START__' || message === '__EXPLAINER_DONE__') {
    if (totalBeats === 0) {
      return {
        directive: 'open_class',
        nextState: { ...state, phase: 'CHECK_ANSWER', beatIdx: 0, totalBeats: 0, waitingForAnswer: true },
        justMasteredBeat: null,
        activeBeat: null,
        evaluation: null,
        sectionComplete: false,
      }
    }

    // If resuming mid-section where some beats are already mastered, focus on current beat
    const nextState: ClassroomState = {
      ...state,
      phase: state.phase === 'WRAP_RECALL' ? 'WRAP_RECALL' : 'CHECK_ANSWER',
      beatIdx: safeIdx,
      totalBeats,
      waitingForAnswer: true,
      nudgeCount: 0,
    }
    return {
      directive: state.masteredBeatIds.length > 0 ? 'teach_beat' : 'open_class',
      nextState,
      justMasteredBeat: null,
      activeBeat: nextState.phase === 'WRAP_RECALL' ? null : currentBeat,
      evaluation: null,
      sectionComplete: false,
    }
  }

  // 2. Gentle classroom silence check-in (__SILENCE_CHECKIN__) — never advances state!
  if (message === '__SILENCE_CHECKIN__') {
    return {
      directive: 'silence_checkin',
      nextState: {
        ...state,
        beatIdx: safeIdx,
        totalBeats,
        waitingForAnswer: true,
        nudgeCount: state.nudgeCount + 1,
      },
      justMasteredBeat: null,
      activeBeat: state.phase === 'WRAP_RECALL' ? null : currentBeat,
      evaluation: null,
      sectionComplete: false,
    }
  }

  // 2b. Spoken welcome-back recap (__RESUME_RECAP__) — never advances state!
  if (message === '__RESUME_RECAP__') {
    return {
      directive: 'resume_checkin',
      nextState: {
        ...state,
        phase: state.phase === 'WRAP_RECALL' ? 'WRAP_RECALL' : 'CHECK_ANSWER',
        beatIdx: safeIdx,
        totalBeats,
        waitingForAnswer: true,
        nudgeCount: 0,
      },
      justMasteredBeat: null,
      activeBeat: state.phase === 'WRAP_RECALL' ? null : currentBeat,
      evaluation: null,
      sectionComplete: false,
    }
  }

  // 2c. Targeted weak-area revision clinic after failed Knowledge Check (__WEAK_REVIEW__)
  if (message === '__WEAK_REVIEW__') {
    const startIdx = totalBeats > 0 ? Math.min(safeIdx, totalBeats - 1) : 0
    const startBeat = totalBeats > 0 ? beats[startIdx] : null
    return {
      directive: 'weak_area_review',
      nextState: {
        ...state,
        phase: 'CHECK_ANSWER',
        beatIdx: startIdx,
        totalBeats,
        waitingForAnswer: true,
        struggleCount: 0,
        nudgeCount: 0,
      },
      justMasteredBeat: null,
      activeBeat: startBeat,
      evaluation: null,
      sectionComplete: false,
    }
  }

  // 3. No structured beats fallback
  if (totalBeats === 0 || !evaluation) {
    return {
      directive: 'teach_beat',
      nextState: { ...state, phase: 'CHECK_ANSWER', waitingForAnswer: true },
      justMasteredBeat: null,
      activeBeat: currentBeat,
      evaluation,
      sectionComplete: false,
    }
  }

  // 4. Shared non-advancing student intents (questions, repeat, hint, skip-attempt gate)
  if (evaluation.intent === 'question') {
    return {
      directive: 'answer_student_question',
      nextState: { ...state, beatIdx: safeIdx, totalBeats, waitingForAnswer: true, nudgeCount: 0 },
      justMasteredBeat: null,
      activeBeat: state.phase === 'WRAP_RECALL' ? null : currentBeat,
      evaluation,
      sectionComplete: false,
    }
  }

  if (evaluation.intent === 'repeat') {
    return {
      directive: 'repeat_slowly',
      nextState: { ...state, beatIdx: safeIdx, totalBeats, waitingForAnswer: true, nudgeCount: 0 },
      justMasteredBeat: null,
      activeBeat: state.phase === 'WRAP_RECALL' ? null : currentBeat,
      evaluation,
      sectionComplete: false,
    }
  }

  if (evaluation.intent === 'hint_request') {
    return {
      directive: 'give_hint',
      nextState: { ...state, beatIdx: safeIdx, totalBeats, waitingForAnswer: true, nudgeCount: 0 },
      justMasteredBeat: null,
      activeBeat: state.phase === 'WRAP_RECALL' ? null : currentBeat,
      evaluation,
      sectionComplete: false,
    }
  }

  if (evaluation.intent === 'skip_attempt' || (!evaluation.attempted && !evaluation.understood && evaluation.intent !== 'confused')) {
    // Hard Answer Gate: if waiting for an answer, hold the beat and warmly invite an attempt!
    if (state.waitingForAnswer && state.phase !== 'COMPLETE') {
      return {
        directive: 'nudge_to_try',
        nextState: { ...state, beatIdx: safeIdx, totalBeats, waitingForAnswer: true, nudgeCount: state.nudgeCount + 1 },
        justMasteredBeat: null,
        activeBeat: state.phase === 'WRAP_RECALL' ? null : currentBeat,
        evaluation,
        sectionComplete: false,
      }
    }
  }

  // 5. WRAP_RECALL phase (all beats already mastered — final closed-book synthesis check)
  if (state.phase === 'WRAP_RECALL' || state.phase === 'COMPLETE') {
    if (evaluation.understood || (evaluation.attempted && state.struggleCount >= 2)) {
      const nextState: ClassroomState = {
        ...state,
        phase: 'COMPLETE',
        beatIdx: totalBeats - 1,
        totalBeats,
        waitingForAnswer: false,
        struggleCount: 0,
        nudgeCount: 0,
      }
      return {
        directive: 'complete_section',
        nextState,
        justMasteredBeat: null,
        activeBeat: null,
        evaluation,
        sectionComplete: true,
      }
    }

    const nextStruggle = state.struggleCount + 1
    return {
      directive: nextStruggle >= 2 ? 'reexplain_analogy' : 'hint_and_retry',
      nextState: {
        ...state,
        phase: 'WRAP_RECALL',
        totalBeats,
        waitingForAnswer: true,
        struggleCount: nextStruggle,
        nudgeCount: 0,
      },
      justMasteredBeat: null,
      activeBeat: null,
      evaluation,
      sectionComplete: false,
    }
  }

  // 6. Active beat mastery check (CHECK_ANSWER / INTRO / TEACH)
  const shouldAdvanceBeat =
    evaluation.understood ||
    // Safety valve: if the student already received a worked walkthrough (>=3 misses) and made another genuine attempt, confirm & advance so they never get stuck forever
    (evaluation.attempted && state.struggleCount >= 3)

  if (shouldAdvanceBeat && currentBeat) {
    const masteredSet = new Set(state.masteredBeatIds)
    masteredSet.add(currentBeat.id)
    const masteredBeatIds = Array.from(masteredSet)

    const isLastBeat = safeIdx >= totalBeats - 1
    if (isLastBeat) {
      // Single-beat short sections complete smoothly after mastering that beat + synthesis recap;
      // multi-beat sections run a closed-book WRAP_RECALL synthesis check!
      if (totalBeats === 1) {
        return {
          directive: 'complete_section',
          nextState: {
            ...state,
            phase: 'COMPLETE',
            beatIdx: safeIdx,
            totalBeats,
            waitingForAnswer: false,
            struggleCount: 0,
            masteredBeatIds,
            nudgeCount: 0,
          },
          justMasteredBeat: currentBeat,
          activeBeat: currentBeat,
          evaluation,
          sectionComplete: true,
        }
      }

      return {
        directive: 'praise_and_wrap_recall',
        nextState: {
          ...state,
          phase: 'WRAP_RECALL',
          beatIdx: safeIdx,
          totalBeats,
          waitingForAnswer: true,
          struggleCount: 0,
          masteredBeatIds,
          nudgeCount: 0,
        },
        justMasteredBeat: currentBeat,
        activeBeat: null,
        evaluation,
        sectionComplete: false,
      }
    }

    const nextIdx = safeIdx + 1
    const nextBeat = beats[nextIdx]
    return {
      directive: 'praise_and_next_beat',
      nextState: {
        ...state,
        phase: 'CHECK_ANSWER',
        beatIdx: nextIdx,
        totalBeats,
        waitingForAnswer: true,
        struggleCount: 0,
        masteredBeatIds,
        nudgeCount: 0,
      },
      justMasteredBeat: currentBeat,
      activeBeat: nextBeat,
      evaluation,
      sectionComplete: false,
    }
  }

  // 7. Student missed or expressed confusion -> escalating scaffolding on the SAME beat
  const nextStruggle = state.struggleCount + 1
  const directive: TutorDirectiveKind =
    nextStruggle >= 3
      ? 'worked_walkthrough'
      : nextStruggle >= 2 || evaluation.intent === 'confused'
      ? 'reexplain_analogy'
      : 'hint_and_retry'

  return {
    directive,
    nextState: {
      ...state,
      phase: 'CHECK_ANSWER',
      beatIdx: safeIdx,
      totalBeats,
      waitingForAnswer: true,
      struggleCount: nextStruggle,
      nudgeCount: 0,
    },
    justMasteredBeat: null,
    activeBeat: currentBeat,
    evaluation,
    sectionComplete: false,
  }
}

/** Formats exact, laser-focused teacher instructions for Alex based on the server's chosen directive. */
export function buildClassroomTaskPrompt(params: {
  studentFirstName: string
  sectionLabel: string
  transition: ClassroomTransition
  allBeats: LessonBeat[]
  explainerRecap?: string | null
  weakTopicsFocus?: string[] | null
}): string {
  const { studentFirstName, sectionLabel, transition, allBeats, explainerRecap, weakTopicsFocus } = params
  const { directive, nextState, justMasteredBeat, activeBeat, evaluation } = transition
  const total = allBeats.length
  const stepLabel = activeBeat ? `Step ${activeBeat.index + 1} of ${total}: "${activeBeat.title}"` : sectionLabel
  const keyFactsLine = activeBeat?.keyFacts.length
    ? `Key facts you MUST include accurately: ${activeBeat.keyFacts.join(' | ')}.`
    : ''
  const beatOutline = allBeats.map((b, i) => `  ${i + 1}. ${b.title}`).join('\n')

  switch (directive) {
    case 'open_class':
      if (explainerRecap) {
        return `OPEN CLASS AFTER EXPLAINER VIDEO — you just presented the overview video to ${studentFirstName}.
Video narration recap: "${explainerRecap}"
NOW LEAD THE CLASS INTO ${stepLabel}:
1. In 1 short sentence, bridge from the video and tell ${studentFirstName} we have ${total} quick step${total === 1 ? '' : 's'} in this section (highlighted on the left).
2. Teach ONLY ${stepLabel} in 2 plain spoken sentences from ACTIVE BEAT CONTENT (with a tiny £ example if helpful). ${keyFactsLine}
3. End with ONE clear check question testing this beat, then STOP AND WAIT for ${studentFirstName}'s answer.
Maximum 4 short sentences. Do not ask two questions.`
      }
      return `OPEN CLASS — greet ${studentFirstName} warmly and take leadership of the classroom:
1. Greet ${studentFirstName} by first name and say in 1 sentence what we'll cover across ${total} short step${total === 1 ? '' : 's'} in "${sectionLabel}".
2. Point them to the highlighted block on the left ("Look at the highlighted section on your left") and teach ONLY ${stepLabel} in 2 crisp sentences from ACTIVE BEAT CONTENT. ${keyFactsLine}
3. Ask ONE concrete check question about this beat, then STOP AND WAIT for ${studentFirstName}'s answer.
Maximum 4 short sentences. Do not dump the whole section.`

    case 'teach_beat':
      return `TEACH ${stepLabel}:
1. Welcome ${studentFirstName} back to ${stepLabel} (highlighted on the left).
2. Teach ONLY this beat clearly in 2 plain spoken sentences from ACTIVE BEAT CONTENT (with a small £ example if helpful). ${keyFactsLine}
3. Ask ONE clear check question about this beat, then STOP AND WAIT for their answer.
Maximum 4 short sentences.`

    case 'praise_and_next_beat':
      return `STUDENT MASTERED "${justMasteredBeat?.title ?? 'previous topic'}" → ADVANCE TO ${stepLabel}:
- What the student got right: ${evaluation?.whatStudentDid ?? 'Answered correctly.'}
1. Confirm briefly ("Correct.", "Spot on.", or "Exactly.") and give ONE concise takeaway note: Add this note: "..."
2. Smoothly transition to ${stepLabel} (now highlighted on their left): teach ONLY this new beat in 2 plain spoken sentences from ACTIVE BEAT CONTENT. ${keyFactsLine}
3. End with ONE clear check question on ${stepLabel}, then STOP AND WAIT for ${studentFirstName}'s answer.
Maximum 5 short sentences.`

    case 'praise_and_wrap_recall':
      return `ALL ${total} STEPS MASTERED — FINAL CLOSED-BOOK RECALL CHECK:
- What the student got right on "${justMasteredBeat?.title ?? 'the final step'}": ${evaluation?.whatStudentDid ?? 'Answered correctly.'}
1. Confirm briefly and give ONE crisp takeaway note for the final step: Add this note: "..."
2. Tell ${studentFirstName} they've covered all ${total} points in this section, then ask ONE short closed-book recall question linking the key ideas across:
${beatOutline}
3. STOP AND WAIT for their answer. Maximum 3 short sentences.`

    case 'hint_and_retry':
      return `STUDENT MISSED THE QUESTION ON ${stepLabel} (1st miss):
- Judge note: ${evaluation?.whatStudentDid ?? 'Missed the core rule.'}${evaluation?.missingConcept ? ` Missing/wrong concept: ${evaluation.missingConcept}.` : ''}
1. State neutrally what they did — NEVER say "wrong" or "don't worry".
2. Give ONE targeted hint pointing toward the exact rule in ACTIVE BEAT CONTENT (do NOT give away the final answer).
3. Ask a smaller stepping-stone question so ${studentFirstName} can reach the answer themselves, then STOP AND WAIT.
Maximum 3 short sentences.`

    case 'reexplain_analogy':
      return `STUDENT IS STUCK OR CONFUSED ON ${stepLabel} (miss #${nextState.struggleCount}):
- Judge note: ${evaluation?.whatStudentDid ?? 'Still unsure.'}${evaluation?.missingConcept ? ` Gap: ${evaluation.missingConcept}.` : ''}
1. Open warmly ("That's a tricky one — let's slow down and look at it another way.").
2. Re-explain the core idea from ACTIVE BEAT CONTENT using a completely fresh, everyday UK business analogy (like a café or local shop) in 2 short sentences.
3. Ask ONE simpler check question on the same idea, then STOP AND WAIT.
Maximum 4 short sentences.`

    case 'worked_walkthrough':
      return `WORKED WALKTHROUGH ON ${stepLabel} (${nextState.struggleCount} consecutive misses):
1. Say calmly that this is a classic stumbling block. Stop quizzing on the old question.
2. Walk through the exact rule/calculation aloud step by step in 2–3 short sentences using ACTIVE BEAT CONTENT so they see the method clearly.
3. Ask ONE fresh, much easier confirmation question to verify they followed the steps, then STOP AND WAIT.
Maximum 4 short sentences.`

    case 'answer_student_question':
      return `STUDENT INTERRUPTED WITH A QUESTION DURING ${stepLabel}:
1. Drop the previous script and directly answer ${studentFirstName}'s exact question in 1–2 plain sentences using ONLY COURSE CONTENT (if not covered yet, say the course covers it later).
2. Then smoothly guide them back to the check question for ${stepLabel} so the class stays on track, and STOP AND WAIT.
Maximum 3 short sentences.`

    case 'nudge_to_try':
      return `HARD ANSWER GATE — ${studentFirstName} tried to skip past the question on ${stepLabel}:
1. Warmly hold the line like a caring real-world teacher — do NOT move to the next topic and do NOT reveal the answer.
2. Say something encouraging like "Hold on ${studentFirstName} — have a quick go at that one first, even a rough guess helps it stick!"
3. Briefly restate the check question in 1 short sentence (or offer a hint if they want one), then STOP AND WAIT.
Maximum 2–3 short sentences.`

    case 'repeat_slowly':
      return `REPEAT SLOWLY ON ${stepLabel}:
1. Repeat the single key rule from ACTIVE BEAT CONTENT in calm, broken phrases separated by "…" so ${studentFirstName} can write it down.
2. Re-ask the check question gently and say "Take your time."
Maximum 3 short sentences.`

    case 'give_hint':
      return `STUDENT ASKED FOR A HINT ON ${stepLabel}:
1. Give ONE clear, helpful hint grounded in ACTIVE BEAT CONTENT (point to the specific threshold, formula, or rule on the highlighted block on their left) WITHOUT giving away the final answer.
2. Ask them to have a go using that hint, then STOP AND WAIT.
Maximum 2–3 short sentences.`

    case 'silence_checkin':
      return `GENTLE CLASSROOM SILENCE CHECK-IN ON ${stepLabel}:
- ${studentFirstName} has been quiet for ~18 seconds while thinking about your question.
1. Check in warmly in 1–2 very short sentences: e.g. "Take your time, ${studentFirstName} — still working that one out, or would you like a small hint?"
2. Do NOT move on, do NOT lecture, and do NOT give away the answer. STOP AND WAIT.`

    case 'resume_checkin': {
      const doneTitles = allBeats
        .filter((b) => nextState.masteredBeatIds.includes(b.id))
        .map((b) => b.title)
      const recapBit = doneTitles.length > 0
        ? `They already mastered: ${doneTitles.slice(-3).join(', ')}.`
        : `They were partway through "${sectionLabel}".`
      return `WELCOME BACK RESUME RECAP ON ${stepLabel}:
- ${studentFirstName} just returned and chose to resume where they left off. ${recapBit}
1. Greet ${studentFirstName} warmly ("Welcome back, ${studentFirstName}!") and recap in 1 short sentence where we paused (pointing to ${stepLabel}, highlighted on the left).
2. Briefly refresh the core rule in 1 short sentence from ACTIVE BEAT CONTENT (${keyFactsLine || 'use key facts'}), then ask ONE clear check question to get rolling again.
3. STOP AND WAIT for their answer. Maximum 3 short sentences.`
    }

    case 'weak_area_review': {
      const focusLine = weakTopicsFocus && weakTopicsFocus.length > 0
        ? `Missed topics from their recent Knowledge Check: ${weakTopicsFocus.join('; ')}.`
        : `They recently missed the Knowledge Check (< 70%) on this module and want focused practice.`
      return `TARGETED REVISION CLINIC ON ${stepLabel}:
- ${focusLine}
1. Welcome ${studentFirstName} warmly with zero judgement — say we'll tighten up the exact tricky areas together before they retake the assessment.
2. Point to ${stepLabel} (highlighted on the left) and explain the core rule or trap clearly in 2 plain spoken sentences from ACTIVE BEAT CONTENT. ${keyFactsLine}
3. Ask ONE focused practice question testing that exact rule, then STOP AND WAIT for ${studentFirstName}'s answer.
Maximum 4 short sentences.`
    }

    case 'complete_section':
      return `SECTION COMPLETE — ${studentFirstName} MASTERED ALL ${total} STEPS OF "${sectionLabel}":
- What they got right: ${evaluation?.whatStudentDid ?? 'Demonstrated clear understanding.'}
1. Confirm briefly and tell ${studentFirstName} in 1 concrete sentence what they can now do confidently in UK practice.
2. Tell them you're moving on to the next section now.
Maximum 2–3 short sentences. Do NOT ask a new question.`
  }
}
