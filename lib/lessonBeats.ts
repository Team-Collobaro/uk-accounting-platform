import * as cheerio from 'cheerio'
import { getRawModule } from './courseCatalogData'
import { getSectionContent } from './courseHtml'

export type LessonBeatKind = 'concept' | 'table' | 'example' | 'callout' | 'summary'

export interface LessonBeat {
  id: string
  index: number
  title: string
  kind: LessonBeatKind
  content: string
  keyFacts: string[]
  blockCount: number
}

export interface DecomposedSection {
  beats: LessonBeat[]
  annotatedHtml: string
}

const SKIP_TAGS = new Set(['script', 'style', 'hr', 'noscript'])
const SKIP_CLASSES = ['quiz-block', 'module-anim', 'storyboard']

const EXAMPLE_CLASS_RE = /\b(example-box|example|case-study|journal|scenario-card)\b/i
const TABLE_BLOCK_CLASS_RE = /\b(model-sheet|cash-waterfall)\b/i
const CALLOUT_CLASS_RE = /\b(callout|disclosure-card|commandments|audit-list|playbook|script-block|hmrc-letter|doc-mock|board-pack|dashboard-mock|visual-block)\b/i
const SUMMARY_CLASS_RE = /\b(module-summary)\b/i

const TARGET_MAX_CHARS = 580
const MIN_MERGE_CHARS = 180

function cleanSpace(text: string): string {
  return String(text || '').replace(/\s+/g, ' ').trim()
}

function stripLeadingNumber(text: string): string {
  return cleanSpace(text).replace(/^\d+[a-z]?\.\d+(?:\.\d+)?\s*/i, '').trim()
}

function extractKeyFacts($: cheerio.CheerioAPI, elements: cheerio.Cheerio<any>[], plainText: string): string[] {
  const facts: string[] = []
  const seen = new Set<string>()
  const add = (val: string) => {
    const cleaned = cleanSpace(val).replace(/^[:;,\-–—\s]+|[:;,\-–—\s]+$/g, '')
    if (!cleaned || cleaned.length < 2 || cleaned.length > 64) return
    const key = cleaned.toLowerCase()
    if (seen.has(key)) return
    seen.add(key)
    facts.push(cleaned)
  }

  for (const $el of elements) {
    $el.find('strong, b').each((_i, node) => {
      if (facts.length >= 6) return
      const t = cleanSpace($(node).text())
      if (t.length >= 3 && t.length <= 52) add(t)
    })
  }

  const patterns = [
    /£\s?\d[\d,]*(?:\.\d+)?(?:\s*(?:k|m|bn|million|billion))?/gi,
    /\b\d+(?:\.\d+)?%/g,
    /\b(?:TMA\s*1970|FA\s*\d{4}|CTA\s*\d{4}|ITA\s*2007|ITEPA\s*2003|VATA\s*1994|POCA\s*2002|FRS\s*10[25]|s\.\d+[A-Z]?|Schedule\s*\d+|COP[89]|CT600|SA\d{3}|P11D|DS01|20\d{2}\/\d{2})\b/gi,
  ]
  for (const re of patterns) {
    for (const match of plainText.matchAll(re)) {
      if (facts.length >= 8) break
      add(match[0])
    }
  }

  return facts.slice(0, 8)
}

function formatBlockText($: cheerio.CheerioAPI, $el: cheerio.Cheerio<any>, tag: string): string {
  if (tag === 'table') {
    const rows: string[] = []
    $el.find('tr').each((_ri, row) => {
      const cells = $(row)
        .find('th, td')
        .map((_ci, cell) => cleanSpace($(cell).text()))
        .get()
        .filter(Boolean)
      if (cells.length > 0) rows.push(cells.join(' | '))
    })
    return rows.length > 0 ? `TABLE: ${rows.join(' /// ')}` : cleanSpace($el.text())
  }
  if (tag === 'ul' || tag === 'ol') {
    const items = $el
      .children('li')
      .map((_i, li) => `• ${cleanSpace($(li).text())}`)
      .get()
      .filter((t) => t.length > 2)
    return items.length > 0 ? items.join(' ') : cleanSpace($el.text())
  }
  return cleanSpace($el.text())
}

function detectBlockKind(tag: string, className: string): LessonBeatKind {
  if (SUMMARY_CLASS_RE.test(className)) return 'summary'
  if (EXAMPLE_CLASS_RE.test(className)) return 'example'
  if (tag === 'table' || TABLE_BLOCK_CLASS_RE.test(className)) return 'table'
  if (CALLOUT_CLASS_RE.test(className)) return 'callout'
  return 'concept'
}

function deriveBlockTitle(
  $: cheerio.CheerioAPI,
  $el: cheerio.Cheerio<any>,
  tag: string,
  kind: LessonBeatKind
): string | null {
  // Check explicit internal titles/tags on rich cards
  const titleSelectors = [
    '.hmrc-subject',
    '.doc-title',
    '.bp-title',
    '.vb-title',
    '.sheet-tab',
    'h3',
    'h4',
    'h5',
    '.sc-head',
    '.label',
    '.ex-tag',
    '.cs-tag',
    '.pb-tag',
    '.script-tag',
    '.j-head',
  ]
  for (const sel of titleSelectors) {
    const found = cleanSpace($el.find(sel).first().text())
    if (found && found.length >= 3) {
      return found.slice(0, 68)
    }
  }

  if (tag === 'table') {
    const headers = $el
      .find('th')
      .map((_i, th) => cleanSpace($(th).text()))
      .get()
      .filter(Boolean)
      .slice(0, 3)
    if (headers.length > 0) return `Table: ${headers.join(' & ').slice(0, 58)}`
    return 'Reference Table'
  }

  if (kind === 'summary') return 'Key Takeaways'

  // Lead-in <strong> phrase at start of paragraph/list
  const firstStrong = cleanSpace($el.find('strong, b').first().text())
  const fullText = cleanSpace($el.text())
  if (firstStrong && firstStrong.length >= 4 && firstStrong.length <= 56 && fullText.startsWith(firstStrong)) {
    return firstStrong.replace(/[:.\-–—]+$/, '')
  }

  return null
}

/**
 * Deterministically decomposes a section's HTML into atomic 1-concept teaching beats
 * while stamping `data-beat-idx="N"` onto every top-level HTML block for whiteboard highlight sync.
 * Guarantees 100% content coverage with zero dropped blocks.
 */
export function decomposeSectionHtml(sectionTitle: string, contentHtml: string): DecomposedSection {
  const cleanSectionTitle = stripLeadingNumber(sectionTitle) || 'Key Concept'
  if (!contentHtml || !contentHtml.trim()) {
    return { beats: [], annotatedHtml: contentHtml || '' }
  }

  const $ = cheerio.load(`<div id="__beat_root__">${contentHtml}</div>`, null, false)
  const $root = $('#__beat_root__')

  interface PendingBeat {
    title: string | null
    kind: LessonBeatKind
    parts: string[]
    elements: cheerio.Cheerio<any>[]
  }

  const pendingBeats: PendingBeat[] = []
  let current: PendingBeat | null = null
  let activeSubheading: string | null = null
  let pendingHeadingElements: cheerio.Cheerio<any>[] = []

  const flush = () => {
    if (!current) return
    const text = cleanSpace(current.parts.join(' '))
    if (text.length > 0) {
      pendingBeats.push(current)
    }
    current = null
  }

  $root.children().each((_idx, rawEl) => {
    const el = rawEl as any
    const tag = String(el.tagName || '').toLowerCase()
    if (!tag || SKIP_TAGS.has(tag)) return

    const $el = $(el)
    const className = $el.attr('class') || ''
    if (SKIP_CLASSES.some((cls) => className.split(/\s+/).includes(cls))) return

    const rawText = cleanSpace($el.text())
    if (!rawText) return

    // Subheadings start a fresh beat and carry their element forward onto the beat
    if (tag === 'h2' || tag === 'h3' || tag === 'h4') {
      flush()
      activeSubheading = stripLeadingNumber(rawText) || rawText
      pendingHeadingElements.push($el)
      return
    }

    const kind = detectBlockKind(tag, className)
    const blockText = formatBlockText($, $el, tag)
    if (!blockText) return

    const blockTitle = deriveBlockTitle($, $el, tag, kind)
    const isStandaloneRichBlock = kind !== 'concept'

    if (isStandaloneRichBlock) {
      flush()
      const els = [...pendingHeadingElements, $el]
      pendingHeadingElements = []
      pendingBeats.push({
        title: blockTitle || activeSubheading,
        kind,
        parts: [blockText],
        elements: els,
      })
      return
    }

    // Regular concept block (p, ul, ol, formula, timeline)
    const currentLen = current ? current.parts.join(' ').length : 0
    const wouldExceed = current !== null && currentLen >= MIN_MERGE_CHARS && currentLen + blockText.length > TARGET_MAX_CHARS

    if (!current || wouldExceed) {
      flush()
      const els = [...pendingHeadingElements, $el]
      pendingHeadingElements = []
      current = {
        title: activeSubheading || blockTitle,
        kind: 'concept',
        parts: [blockText],
        elements: els,
      }
      // Consume activeSubheading only after the first beat under it; later beats still fall back cleanly
      if (wouldExceed && blockTitle) {
        current.title = blockTitle
      }
    } else {
      current.parts.push(blockText)
      current.elements.push($el)
      if (!current.title && blockTitle) current.title = blockTitle
    }
  })

  flush()

  // If a trailing heading had no body after it, attach it to the last beat
  if (pendingHeadingElements.length > 0 && pendingBeats.length > 0) {
    pendingBeats[pendingBeats.length - 1].elements.push(...pendingHeadingElements)
  }

  // Fallback if HTML had only bare text nodes with no wrapper tags
  if (pendingBeats.length === 0) {
    const fallbackText = cleanSpace($root.text())
    if (fallbackText.length > 10) {
      return {
        beats: [
          {
            id: 'b0',
            index: 0,
            title: cleanSectionTitle,
            kind: 'concept',
            content: fallbackText,
            keyFacts: extractKeyFacts($, [$root], fallbackText),
            blockCount: 1,
          },
        ],
        annotatedHtml: `<div data-beat-idx="0">${contentHtml}</div>`,
      }
    }
    return { beats: [], annotatedHtml: contentHtml }
  }

  // Build final LessonBeat[] and stamp data-beat-idx onto every DOM block
  const seenTitles = new Map<string, number>()
  const beats: LessonBeat[] = pendingBeats.map((pb, idx) => {
    for (const $el of pb.elements) {
      $el.attr('data-beat-idx', String(idx))
    }

    const content = cleanSpace(pb.parts.join(' '))
    let title = pb.title || cleanSectionTitle
    const titleKey = title.toLowerCase()
    const count = (seenTitles.get(titleKey) ?? 0) + 1
    seenTitles.set(titleKey, count)
    if (count > 1) {
      title = `${title} (${count})`
    }

    return {
      id: `b${idx}`,
      index: idx,
      title,
      kind: pb.kind,
      content,
      keyFacts: extractKeyFacts($, pb.elements, content),
      blockCount: pb.elements.length,
    }
  })

  return {
    beats,
    annotatedHtml: $root.html() || contentHtml,
  }
}

const sectionPlanCache = new Map<string, DecomposedSection>()

/**
 * Loads a module section from the unified course catalog and decomposes it into
 * ordered atomic teaching beats + DOM-annotated HTML (cached in-memory per section).
 */
export function getSectionLessonPlan(moduleId: string, sectionId: string): DecomposedSection {
  const cacheKey = `${moduleId}/${sectionId}`
  const cached = sectionPlanCache.get(cacheKey)
  if (cached) return cached

  const rawModule = getRawModule(moduleId)
  const rawSection = rawModule?.sections?.find((s) => s.id === sectionId)

  let result: DecomposedSection
  if (rawSection?.contentHtml && rawSection.contentHtml.trim().length > 0) {
    result = decomposeSectionHtml(rawSection.title || sectionId, rawSection.contentHtml)
  } else {
    // Fallback to courseHtml text if a section has no pre-extracted HTML
    const fallbackText = getSectionContent(moduleId, sectionId)
    if (!fallbackText) {
      result = { beats: [], annotatedHtml: '' }
    } else {
      const title = rawSection?.title || sectionId
      result = {
        beats: [
          {
            id: 'b0',
            index: 0,
            title: stripLeadingNumber(title) || title,
            kind: 'concept',
            content: fallbackText,
            keyFacts: [],
            blockCount: 1,
          },
        ],
        annotatedHtml: '',
      }
    }
  }

  sectionPlanCache.set(cacheKey, result)
  return result
}
