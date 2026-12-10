// Runs the free, open-source Kokoro voice model inside the student's own browser.
// No server, no per-character cost. Falls back silently (the page uses the browser voice) if anything fails.
let tts = null
let activeDevice = null
let ready = null
let chain = Promise.resolve()

// WebKit / macOS WKWebView's WebGPU worker buffer mapping throws
// `OperationError: map async was not successful` in ONNX Runtime's JSEP backend.
// Use the fast, compact q8 WASM SIMD build on WebKit instead.
function canUseWebGpu() {
  const ua = self.navigator?.userAgent || ''
  const isWebKit = /AppleWebKit/i.test(ua) && !/Chrome|Chromium|Edg|OPR/i.test(ua)
  if (isWebKit) return false
  return Boolean(self.navigator?.gpu)
}

async function loadModel(KokoroTTS, device) {
  return KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
    dtype: device === 'webgpu' ? 'fp32' : 'q8',
    device,
    progress_callback: (p) => postMessage({ type: 'progress', progress: p }),
  })
}

async function warmupModel() {
  try {
    // Eliminate the 1-2s first-inference ONNX/WASM JIT stall before the student's first tutor turn
    await tts.generate('Hi.', { voice: 'bm_george', speed: 1 })
  } catch {
    // Warmup is best-effort only
  }
}

async function load() {
  const { KokoroTTS } = await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm')
  let gpu = false
  if (canUseWebGpu()) {
    try { gpu = !!(await self.navigator.gpu.requestAdapter()) } catch { gpu = false }
  }
  if (gpu) {
    try {
      tts = await loadModel(KokoroTTS, 'webgpu')
      activeDevice = 'webgpu'
      await warmupModel()
      return activeDevice
    } catch {
      // Fall back to WASM if WebGPU session creation fails
    }
  }
  tts = await loadModel(KokoroTTS, 'wasm')
  activeDevice = 'wasm'
  await warmupModel()
  return activeDevice
}

async function handle(m) {
  if (m.type === 'init') {
    try {
      ready = ready || load()
      postMessage({ type: 'ready', device: await ready })
    } catch (err) {
      postMessage({ type: 'error', message: String(err) })
    }
    return
  }
  if (m.type === 'speak') {
    try {
      await ready
      const t0 = performance.now()
      let audio
      try {
        audio = await tts.generate(m.text, { voice: m.voice, speed: m.speed || 1 })
      } catch (genErr) {
        // If WebGPU fails mid-inference (e.g. device lost / mapAsync failure), fall back to WASM once
        if (activeDevice === 'webgpu') {
          const { KokoroTTS } = await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm')
          tts = await loadModel(KokoroTTS, 'wasm')
          activeDevice = 'wasm'
          audio = await tts.generate(m.text, { voice: m.voice, speed: m.speed || 1 })
        } else {
          throw genErr
        }
      }
      const blob = typeof audio.toBlob === 'function' ? audio.toBlob() : new Blob([audio.toWav()], { type: 'audio/wav' })
      postMessage({ type: 'audio', id: m.id, blob, seconds: audio.audio.length / audio.sampling_rate, ms: performance.now() - t0 })
    } catch (err) {
      postMessage({ type: 'audio', id: m.id, error: String(err) })
    }
  }
}

// One job at a time: the model cannot run two generations at once.
onmessage = (e) => { chain = chain.then(() => handle(e.data)) }
