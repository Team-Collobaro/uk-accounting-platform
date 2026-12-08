import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import * as cheerio from 'cheerio'

const MODULE_IDS = [
  'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10',
  'b11', 'b12', 'b13', 'b14', 'b15', 'b16', 'b17', 'b18', 'b19', 'b20',
]

function inferCuePreset(fnSource, sceneIndex, totalScenes) {
  const src = String(fnSource || '')
  if (src.includes('1046.50')) return 'triumph'
  if (src.includes('sawtooth')) return 'danger'
  if (src.includes('playSweep')) return 'fall'
  if (src.includes('392.00, 440.00')) return 'discover'
  if (src.includes('playArpeggio') || src.includes('playArp')) return 'rise'
  if (src.includes('playTone')) return 'open'
  if (sceneIndex === 0) return 'open'
  if (sceneIndex === totalScenes - 1) return 'triumph'
  return 'discover'
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
}

function extractAnimScenes(moduleId, scriptCode) {
  if (!scriptCode || !scriptCode.trim()) return null

  let captured = null

  const animFactory = {
    create(prefix, scenes) {
      captured = {
        prefix,
        scenes: scenes.map((s, idx) => ({
          sel: String(s.sel || `.scene-${idx + 1}`),
          name: decodeHtmlEntities(s.name || `SCENE ${idx + 1}`),
          time: decodeHtmlEntities(s.time || ''),
          dur: Number(s.dur) || 12000,
          accent: String(s.accent || '#2dd4bf'),
          bg: String(s.bg || '#0a1414'),
          narration: decodeHtmlEntities(s.narration || ''),
          cue: typeof s.cue === 'string' ? s.cue : inferCuePreset(s.cue?.toString(), idx, scenes.length),
        })),
      }
    },
  }

  if (scriptCode.includes('AnimFactory.create')) {
    const sandbox = {
      AnimFactory: animFactory,
      window: { AnimFactory: animFactory },
    }
    vm.runInNewContext(scriptCode, sandbox, { timeout: 1000 })
    return captured
  }

  const match = scriptCode.match(/var\s+scenes\s*=\s*(\[[\s\S]*?\n\s*\]);/)
  if (!match) {
    throw new Error(`Could not extract scenes array for module ${moduleId}`)
  }

  const sandbox = {
    playTone: () => {},
    playSweep: () => {},
    playArpeggio: () => {},
    playArp: () => {},
    setTimeout: () => {},
  }
  const rawScenes = vm.runInNewContext(`(${match[1]})`, sandbox, { timeout: 1000 })
  return {
    prefix: moduleId,
    scenes: rawScenes.map((s, idx) => ({
      sel: String(s.sel || `.scene-${idx + 1}`),
      name: decodeHtmlEntities(s.name || `SCENE ${idx + 1}`),
      time: decodeHtmlEntities(s.time || ''),
      dur: Number(s.dur) || 12000,
      accent: String(s.accent || '#2dd4bf'),
      bg: String(s.bg || '#0a1414'),
      narration: decodeHtmlEntities(s.narration || ''),
      cue: typeof s.cue === 'string' ? s.cue : inferCuePreset(s.cue?.toString(), idx, rawScenes.length),
    })),
  }
}

function cleanText(text) {
  return String(text || '').replace(/\s+/g, ' ').trim()
}

function main() {
  const htmlPath = path.resolve(process.cwd(), 'UK_Advanced_TaxInvestigations.html')
  const html = fs.readFileSync(htmlPath, 'utf-8')
  const $ = cheerio.load(html)

  const modules = []
  let totalQuestions = 0
  let totalSections = 0

  for (const id of MODULE_IDS) {
    const $sec = $(`section#${id}`)
    if (!$sec.length) {
      throw new Error(`Missing <section id="${id}"> in UK_Advanced_TaxInvestigations.html`)
    }

    const title = cleanText($sec.find('h1.module-title').first().text())
    const meta = cleanText($sec.find('.module-meta').first().text())
    const $hook = $sec.find('.module-hook').first()
    const hookHtml = $hook.length ? ($hook.html() || '').trim() : ''
    const hookText = $hook.length ? cleanText($hook.text()) : ''
    const $lo = $sec.find('.learning-obj').first()
    const learningObjHtml = $lo.length ? $.html($lo) : ''

    const $anim = $sec.find('.module-anim').first()
    const animHtml = $anim.length ? $.html($anim) : ''
    const scriptCode = $sec.find('script').first().html() || ''
    const animData = animHtml ? extractAnimScenes(id, scriptCode) : null

    if (animHtml && (!animData || !animData.scenes?.length)) {
      throw new Error(`Failed to extract animScenes for module ${id}`)
    }

    const skipClasses = new Set([
      'module-meta',
      'module-title',
      'module-hook',
      'module-anim',
      'storyboard',
      'learning-obj',
      'quiz-block',
    ])

    const sections = []
    let currentSection = null
    let preHeadingHtml = []

    const pushCurrent = () => {
      if (currentSection) {
        sections.push({
          id: `s${String(sections.length + 1).padStart(2, '0')}`,
          title: currentSection.title,
          contentHtml: currentSection.parts.join('\n').trim(),
        })
      }
    }

    $sec.children().each((_idx, el) => {
      const tag = (el.tagName || '').toLowerCase()
      if (tag === 'script' || tag === 'style') return

      const classList = ($(el).attr('class') || '').split(/\s+/).filter(Boolean)
      if (classList.some((c) => skipClasses.has(c))) return

      if (tag === 'h2') {
        pushCurrent()
        const h2Title = cleanText($(el).text())
        const parts = preHeadingHtml.length > 0 ? [...preHeadingHtml] : []
        preHeadingHtml = []
        currentSection = { title: h2Title, parts }
        return
      }

      const outerHtml = $.html(el)
      if (!outerHtml || !outerHtml.trim()) return

      if (currentSection) {
        currentSection.parts.push(outerHtml)
      } else {
        preHeadingHtml.push(outerHtml)
      }
    })
    pushCurrent()

    if (preHeadingHtml.length > 0) {
      sections.unshift({
        id: 's00',
        title: 'Overview',
        contentHtml: preHeadingHtml.join('\n').trim(),
      })
      sections.forEach((s, i) => {
        s.id = `s${String(i + 1).padStart(2, '0')}`
      })
    }

    const quiz = []
    $sec.find('.quiz-block .quiz-q').each((qIdx, qEl) => {
      const $q = $(qEl)
      const num = cleanText($q.find('.q-num').first().text()) || `Q${qIdx + 1}`
      const question = cleanText($q.find('.q-text').first().text())
      const options = []
      let correctIndex = -1

      $q.find('.opts .opt').each((optIdx, optEl) => {
        const $opt = $(optEl)
        const isCorrect = $opt.attr('data-correct') === 'true'
        if (isCorrect && correctIndex === -1) correctIndex = optIdx
        const optText = cleanText($opt.text())
        if (optText.length > 500) {
          throw new Error(`Option too long (${optText.length} chars) in ${id} ${num} opt ${optIdx}`)
        }
        options.push({
          text: optText,
          correct: isCorrect,
        })
      })

      const feedback = cleanText($q.find('.feedback').first().text())
      if (!question || options.length < 2 || correctIndex < 0) {
        throw new Error(`Invalid quiz question in ${id} ${num}: options=${options.length}, correctIndex=${correctIndex}`)
      }

      quiz.push({
        num,
        question,
        options,
        correctIndex,
        feedback,
      })
    })

    if (quiz.length === 0) {
      throw new Error(`No quiz questions found for module ${id}`)
    }

    sections.push({
      id: `s${String(sections.length + 1).padStart(2, '0')}`,
      title: 'Knowledge Check',
      contentHtml: '',
    })

    totalQuestions += quiz.length
    totalSections += sections.length

    modules.push({
      id,
      courseId: 'uk-tax-investigations',
      title,
      meta,
      learningObjHtml,
      hookHtml,
      hookText,
      animHtml,
      animPrefix: animData?.prefix || null,
      animScenes: animData?.scenes || null,
      sections,
      quiz,
    })
  }

  const outPath = path.resolve(process.cwd(), 'lib', 'taxInvestigationsDataRaw.json')
  fs.writeFileSync(outPath, JSON.stringify(modules, null, 2), 'utf-8')

  console.log(`Extracted ${modules.length} Tax Investigations modules → ${outPath}`)
  console.log(`Total sections (incl. Knowledge Check): ${totalSections}`)
  console.log(`Total curated MCQ questions: ${totalQuestions}`)
  console.log(`Modules with animScenes: ${modules.filter(m => m.animScenes?.length).length}/${modules.length}`)
  for (const m of modules) {
    console.log(`  ${m.id.padEnd(4)} | ${String(m.sections.length).padStart(2)} sections | ${String(m.quiz.length).padStart(2)} MCQs | ${m.animScenes?.length || 0} scenes | ${m.title.slice(0, 55)}`)
  }
}

main()
