import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createTutorMediaGate } from './tutorMediaGate'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('tutor media gate while the panel is hidden', () => {
  it('close during streaming, then the reply finishes: no automatic listening is requested', () => {
    const gate = createTutorMediaGate()
    const token = gate.token()
    gate.setSuspended(true)                  // panel closed mid-stream
    expect(gate.replyFinished(token)).toBe(false) // the reply completes afterwards
    expect(gate.canActivateMedia()).toBe(false)
  })

  it('a reply that finishes while the panel is visible still requests automatic listening', () => {
    const gate = createTutorMediaGate()
    expect(gate.replyFinished(gate.token())).toBe(true)
    expect(gate.canActivateMedia()).toBe(true)
  })

  it('close while a restart timer is pending: the microphone never restarts', () => {
    const gate = createTutorMediaGate()
    const start = vi.fn()
    gate.scheduleRestart(600, start)
    vi.advanceTimersByTime(300)
    gate.setSuspended(true)
    vi.advanceTimersByTime(2000)
    expect(start).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a restart scheduled while hidden is dropped', () => {
    const gate = createTutorMediaGate()
    gate.setSuspended(true)
    const start = vi.fn()
    gate.scheduleRestart(600, start)
    vi.advanceTimersByTime(2000)
    expect(start).not.toHaveBeenCalled()
  })

  it('late recognition result and end after close submit nothing and touch no state', () => {
    const gate = createTutorMediaGate()
    const token = gate.token()
    gate.setSuspended(true)
    const apply = vi.fn(), submit = vi.fn(), idle = vi.fn()
    gate.recognitionResult(token, apply)
    gate.recognitionEnded(token, { transcript: 'what is VAT', discard: false }, { submit, idle })
    expect(apply).not.toHaveBeenCalled()
    expect(submit).not.toHaveBeenCalled()
    expect(idle).not.toHaveBeenCalled()
  })

  it('reopening activates nothing by itself: no timer, no restart, no submission', () => {
    const gate = createTutorMediaGate()
    const start = vi.fn()
    gate.scheduleRestart(600, start)
    gate.setSuspended(true)
    gate.setSuspended(false)
    vi.advanceTimersByTime(5000)
    expect(start).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    expect(gate.canActivateMedia()).toBe(true) // a deliberate tap can start listening again
  })

  it('a stale restart cannot fire after hide then show', () => {
    const gate = createTutorMediaGate()
    const start = vi.fn()
    gate.scheduleRestart(600, start)
    gate.setSuspended(true)
    gate.setSuspended(false)
    vi.advanceTimersByTime(1000)
    expect(start).not.toHaveBeenCalled()
  })

  it('close -> reopen before late recognition ends: the stale transcript is never submitted (no discard supplied)', () => {
    const gate = createTutorMediaGate()
    const recToken = gate.token()            // recognition began while visible
    gate.setSuspended(true)                  // closed while recognition was in flight
    gate.setSuspended(false)                 // reopened before recognition.onend arrives
    expect(gate.canActivateMedia()).toBe(true)
    const submit = vi.fn(), idle = vi.fn()
    gate.recognitionEnded(recToken, { transcript: 'stale speech from before close', discard: false }, { submit, idle })
    expect(submit).not.toHaveBeenCalled()
    expect(idle).not.toHaveBeenCalled()
  })
})

describe('close then reopen before the original reply completes', () => {
  const handlers = () => ({ speak: vi.fn((done: () => void) => done()), idle: vi.fn(), requestListening: vi.fn() })

  it('the old reply neither speaks nor requests listening, and nothing starts recognition', () => {
    const gate = createTutorMediaGate()
    const h = handlers(), start = vi.fn()
    const replyToken = gate.token()          // reply begins while visible
    gate.setSuspended(true)                  // closed mid-stream
    gate.setSuspended(false)                 // reopened before the reply completes
    gate.finishReply(replyToken, h)          // the original reply now completes
    vi.advanceTimersByTime(5000)
    expect(h.speak).not.toHaveBeenCalled()
    expect(h.requestListening).not.toHaveBeenCalled()
    expect(h.idle).toHaveBeenCalledTimes(1)  // text is kept, the tutor just goes idle
    expect(start).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a recognition session begun before the close cannot submit after the reopen, with no discard supplied', () => {
    const gate = createTutorMediaGate()
    const submit = vi.fn(), idle = vi.fn(), apply = vi.fn()
    const recToken = gate.token()
    gate.setSuspended(true)
    gate.setSuspended(false)
    gate.recognitionResult(recToken, apply)
    gate.recognitionEnded(recToken, { transcript: 'old question', discard: false }, { submit, idle })
    expect(apply).not.toHaveBeenCalled()
    expect(submit).not.toHaveBeenCalled()
  })

  it('a deliberate new interaction after the reopen activates media normally', () => {
    const gate = createTutorMediaGate()
    gate.setSuspended(true)
    gate.setSuspended(false)
    const fresh = gate.token()               // new reply or tap after reopening
    const h = handlers(), submit = vi.fn(), idle = vi.fn()
    gate.finishReply(fresh, h)
    expect(h.speak).toHaveBeenCalledTimes(1)
    expect(h.requestListening).toHaveBeenCalledTimes(1)
    gate.recognitionEnded(fresh, { transcript: 'new question', discard: false }, { submit, idle })
    expect(submit).toHaveBeenCalledWith('new question')
  })

  it('repeated close/reopen cycles never revalidate older work', () => {
    const gate = createTutorMediaGate()
    const old = gate.token(), h = handlers()
    for (let i = 0; i < 3; i++) { gate.setSuspended(true); gate.setSuspended(false) }
    gate.finishReply(old, h)
    expect(h.speak).not.toHaveBeenCalled()
  })

  it('a reply that completes while still hidden also stays silent', () => {
    const gate = createTutorMediaGate()
    const h = handlers(), token = gate.token()
    gate.setSuspended(true)
    gate.finishReply(token, h)
    expect(h.speak).not.toHaveBeenCalled()
    expect(h.requestListening).not.toHaveBeenCalled()
  })
})

describe('tutor media gate while visible (browser behaviour unchanged)', () => {
  it('restarts once after the delay and replaces an earlier pending restart', () => {
    const gate = createTutorMediaGate()
    const first = vi.fn(), second = vi.fn()
    gate.scheduleRestart(600, first)
    gate.scheduleRestart(600, second)
    vi.advanceTimersByTime(600)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })
  it('submits a transcript, goes idle on silence, and honours discard', () => {
    const gate = createTutorMediaGate()
    const submit = vi.fn(), idle = vi.fn()
    const t = gate.token()
    gate.recognitionEnded(t, { transcript: 'hello', discard: false }, { submit, idle })
    expect(submit).toHaveBeenCalledWith('hello')
    gate.recognitionEnded(t, { transcript: '', discard: false }, { submit, idle })
    expect(idle).toHaveBeenCalledTimes(1)
    gate.recognitionEnded(t, { transcript: 'x', discard: true }, { submit, idle })
    expect(submit).toHaveBeenCalledTimes(1)
    const apply = vi.fn(); gate.recognitionResult(t, apply); expect(apply).toHaveBeenCalled()
  })
})

// Static source guard: the component must route every media path through the gate.
describe('VoiceAssistantSidebar uses the gate (static source guard)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'VoiceAssistantSidebar.tsx'), 'utf8')
  it('guards start, restart scheduling, reply completion and recognition callbacks', () => {
    expect(src).toContain('gateRef.current.canActivateMedia()')
    expect(src).toContain('gateRef.current.scheduleRestart(')
    expect(src).toContain('gateRef.current.finishReply(mediaToken')
    expect(src).toContain('recognitionTokenRef.current')
    expect(src).toContain('gateRef.current.recognitionResult(')
    expect(src).toContain('gateRef.current.recognitionEnded(')
    expect(src).toContain('gateRef.current.setSuspended(suspended)')
  })
  it('does not schedule a bare restart timer or submit transcripts outside the gate', () => {
    expect(src).not.toMatch(/setTimeout\(\(\) => startListeningRef/)
    expect(src).not.toMatch(/if \(transcript\) \{\s*sendMessageRef/)
  })
})
