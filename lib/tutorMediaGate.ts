/**
 * Decides when the AI tutor may touch the microphone or speakers. The tutor panel stays mounted while it
 * is hidden (so its conversation survives), which means late work from before it was hidden (a restart
 * timer, a recognition callback, the end of a streamed reply) can still fire. Every such path goes
 * through this gate, so a hidden panel never starts recognition, schedules a restart or submits a transcript.
 */
export interface TutorMediaGate {
  readonly suspended: boolean
  /**
   * Media generation for asynchronous work (a streamed reply, a recognition session). Capture it when the
   * work begins. Hiding the panel moves to a new generation and showing it again never goes back, so work
   * begun before a close stays invalid after the panel reopens.
   */
  token(): number
  /** True only while visible and still in the generation the work began in. */
  isCurrent(token: number): boolean
  /** Hiding cancels any pending restart; showing again activates nothing by itself. */
  setSuspended(value: boolean): void
  /** False while hidden: recognition must not start. */
  canActivateMedia(): boolean
  /** A streamed reply finished. True only when it may speak and request automatic listening afterwards. */
  replyFinished(token: number): boolean
  /**
   * A streamed reply has finished. Speaks it and requests automatic listening only if the reply still belongs
   * to the current generation; otherwise the text stays and the tutor just goes idle.
   */
  finishReply(token: number, handlers: { speak: (done: () => void) => void; idle: () => void; requestListening: () => void }): void
  /** Replaces any pending restart. The start callback is skipped if the panel was hidden meanwhile. */
  scheduleRestart(delayMs: number, start: () => void): void
  cancelRestart(): void
  /** Recognition produced text. Ignored unless it belongs to the current generation. */
  recognitionResult(token: number, apply: () => void): void
  /** Recognition ended. A transcript is submitted only if current and not discarded. */
  recognitionEnded(
    token: number,
    outcome: { transcript: string; discard: boolean },
    handlers: { submit: (transcript: string) => void; idle: () => void },
  ): void
}

export function createTutorMediaGate(timers: {
  set: (fn: () => void, ms: number) => unknown
  clear: (id: unknown) => void
} = { set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id as ReturnType<typeof setTimeout>) }): TutorMediaGate {
  let suspended = false
  let pending: unknown = null
  let epoch = 0
  let generation = 0

  const cancelRestart = () => {
    epoch++
    if (pending !== null) { timers.clear(pending); pending = null }
  }

  return {
    get suspended() { return suspended },
    setSuspended(value) {
      if (value && !suspended) generation++
      suspended = value
      if (value) cancelRestart()
    },
    token: () => generation,
    isCurrent: token => !suspended && token === generation,
    canActivateMedia: () => !suspended,
    replyFinished: token => !suspended && token === generation,
    finishReply(token, { speak, idle, requestListening }) {
      if (!(!suspended && token === generation)) { idle(); return }
      speak(() => {
        idle()
        if (!suspended && token === generation) requestListening()
      })
    },
    scheduleRestart(delayMs, start) {
      cancelRestart()
      if (suspended) return
      const mine = epoch
      pending = timers.set(() => {
        pending = null
        if (suspended || mine !== epoch) return
        start()
      }, delayMs)
    },
    cancelRestart,
    recognitionResult(token, apply) {
      if (!suspended && token === generation) apply()
    },
    recognitionEnded(token, { transcript, discard }, { submit, idle }) {
      if (discard || suspended || token !== generation) return
      if (transcript) submit(transcript)
      else idle()
    },
  }
}
