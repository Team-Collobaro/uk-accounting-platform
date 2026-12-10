// Free on-device tutor voice (Kokoro, Apache-2.0) running in a Web Worker in the student's browser.
// Until the model has downloaded, or if the device is too slow, callers get null and use the browser voice.

type Status = 'idle' | 'loading' | 'ready' | 'failed'

export const LOCAL_VOICE = 'bm_george' // British English, male. Others: bm_lewis, bf_emma, bf_isabella

let worker: Worker | null = null
let status: Status = 'idle'
let percent = 0
let nextId = 1
let slowStreak = 0
const pending = new Map<number, (url: string | null) => void>()
const listeners = new Set<() => void>()

function notify() { listeners.forEach((l) => l()) }

export function subscribeLocalTts(cb: () => void): () => void {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}

export function localTtsState(): { status: Status; percent: number } {
  return { status, percent }
}

/** Skip very weak devices and slow connections: they are better served by the browser voice. */
export function deviceCanTryLocalTts(): boolean {
  if (typeof window === 'undefined' || !window.Worker) return false
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const n = navigator as any
  if (n.connection?.saveData) return false
  if (['slow-2g', '2g', '3g'].includes(n.connection?.effectiveType)) return false
  const cores = n.hardwareConcurrency ?? 4
  const memory = n.deviceMemory ?? 8
  return !!n.gpu || (cores >= 4 && memory >= 4)
}

function fail() {
  status = 'failed'
  worker?.terminate()
  worker = null
  pending.forEach((resolve) => resolve(null))
  pending.clear()
  notify()
}

export function startLocalTts(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    // Pre-warm OS voices so fallback native British voices (e.g. macOS Daniel/Arthur) have 0ms lookup
    try { window.speechSynthesis.getVoices() } catch { /* ignore */ }
  }
  if (worker || status === 'failed' || !deviceCanTryLocalTts()) return
  try {
    worker = new Worker('/kokoro-worker.js', { type: 'module' })
  } catch { status = 'failed'; notify(); return }
  status = 'loading'
  notify()
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data
    if (m.type === 'progress') {
      const p = m.progress
      // Only the model file is big; the small config files finish first and would show a false 100%
      if (p && typeof p.progress === 'number' && String(p.file).endsWith('.onnx')) {
        percent = Math.max(percent, Math.min(99, Math.round(p.progress))); notify()
      }
    } else if (m.type === 'ready') {
      status = 'ready'; percent = 100; notify()
    } else if (m.type === 'error') {
      console.warn('Local voice unavailable:', m.message)
      fail()
    } else if (m.type === 'audio') {
      const resolve = pending.get(m.id)
      pending.delete(m.id)
      if (!resolve) return
      if (m.error || !m.blob) { resolve(null); return }
      // If CPU WASM cannot keep pace with real-time speech (two consecutive slow clips),
      // switch promptly to the instant on-device OS voice instead of delaying every sentence.
      const isTooSlow = m.ms / 1000 > Math.max(1.8, m.seconds * 1.4)
      slowStreak = isTooSlow ? slowStreak + 1 : 0
      if (slowStreak >= 2) { fail(); resolve(URL.createObjectURL(m.blob)); return }
      resolve(URL.createObjectURL(m.blob))
    }
  }
  worker.onerror = () => fail()
  worker.postMessage({ type: 'init' })
}

const LOCAL_SPEAK_TIMEOUT_MS = 4500

/** Returns an object URL for a WAV of `text`, or null when the local voice is not ready or times out. */
export function localSpeak(text: string): Promise<string | null> {
  if (status !== 'ready' || !worker) return Promise.resolve(null)
  const id = nextId++
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      if (!pending.has(id)) return
      pending.delete(id)
      slowStreak += 1
      if (slowStreak >= 2) fail()
      resolve(null)
    }, LOCAL_SPEAK_TIMEOUT_MS)
    pending.set(id, (url) => {
      clearTimeout(timer)
      resolve(url)
    })
    worker!.postMessage({ type: 'speak', id, text, voice: LOCAL_VOICE })
  })
}

/**
 * Browser fallback voice: an on-device British male voice when there is one. On-device voices start
 * the moment they say they do; network voices (e.g. Chrome's "Google UK English") report starting
 * up to a second before they can be heard.
 */
export function pickBrowserVoice(): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined
  const gb = window.speechSynthesis.getVoices().filter((v) => /^en[-_]GB$/i.test(v.lang))
  const male = /\b(george|ryan|daniel|arthur|oliver|thomas|male)\b/i
  const enhanced = /\b(enhanced|premium|neural|siri)\b/i
  return gb.find((v) => v.localService && enhanced.test(v.name) && male.test(v.name))
    ?? gb.find((v) => v.localService && male.test(v.name))
    ?? gb.find((v) => v.localService && enhanced.test(v.name))
    ?? gb.find((v) => v.localService)
    ?? gb.find((v) => male.test(v.name))
    ?? gb[0]
}

/** Calls `audible` once an utterance can actually be heard (not when the browser first reports it started). */
export function whenAudible(u: SpeechSynthesisUtterance, audible: () => void): void {
  let fired = false
  const fire = () => { if (!fired) { fired = true; audible() } }
  const onDevice = u.voice?.localService ?? true
  // The first word boundary is the most reliable sign ('sentence' arrives before any sound);
  // network voices may not send boundaries at all
  u.addEventListener('boundary', (e) => { if (e.name !== 'sentence') fire() })
  u.addEventListener('start', () => { if (onDevice) fire(); else setTimeout(fire, 900) })
}

/** Make money, percentages and acronyms read the way a UK teacher would say them. */
export function normaliseForSpeech(text: string): string {
  return text
    .replace(/£\s?([\d,]+(?:\.\d+)?)/g, (_m, n: string) => `${n.replace(/,/g, '')} pounds`)
    .replace(/(\d)\s?%/g, '$1 percent')
    .replace(/\bHMRC\b/g, 'H M R C')
    .replace(/\bCT600\b/g, 'C T six hundred')
    .replace(/\bVAT\b/g, 'vat')
}
