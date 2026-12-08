import * as cheerio from 'cheerio'
import * as fs from 'fs'
import * as path from 'path'
import { parseModuleSections } from './courseParser'
import { getCourseForModule, getPartForModule, type CourseId } from './courses'
import { getRawModule } from './courseCatalogData'

const HTML_FILES: Record<CourseId, string> = {
  'uk-accounting': 'UK_Master_Course 1-1 (1).html',
  'uk-virtual-cfo': 'UK_Advanced_VirtualCFO.html',
  'uk-tax-investigations': 'UK_Advanced_TaxInvestigations.html',
}

// Singleton cache per course HTML file
const _caches: Partial<Record<CourseId, cheerio.CheerioAPI>> = {}

function getCheerioForCourse(courseId: CourseId): cheerio.CheerioAPI | null {
  if (_caches[courseId]) return _caches[courseId]!
  const htmlPath = path.resolve(process.cwd(), HTML_FILES[courseId])
  if (!fs.existsSync(htmlPath)) return null
  const html = fs.readFileSync(htmlPath, 'utf-8')
  _caches[courseId] = cheerio.load(html)
  return _caches[courseId]!
}

function getCheerioForModule(moduleId: string): cheerio.CheerioAPI | null {
  const course = getCourseForModule(moduleId)
  const courseId: CourseId = course?.id ?? 'uk-accounting'
  return getCheerioForCourse(courseId)
}

/** Convert moduleId + sectionId (e.g. "a3a" + "s01" → "3a.1", "m05" + "s02" → "5.2") */
function toDotNotationId(moduleId: string, sectionId: string): string {
  const modPrefix = moduleId.replace(/^[a-z]+/i, '').replace(/^0+/, '')
  const secIdx = parseInt(sectionId.replace(/\D/g, ''), 10)
  if (!modPrefix || Number.isNaN(secIdx)) return ''
  return `${modPrefix}.${secIdx}`
}

export interface ModuleMeta {
  module_title: string
  part_number: number
  part_title: string
  course_id: CourseId
  course_title: string
}

export function getModuleMeta(moduleId: string): ModuleMeta | null {
  const course = getCourseForModule(moduleId)
  const part = getPartForModule(moduleId)
  const raw = getRawModule(moduleId)

  const $ = getCheerioForModule(moduleId)
  const moduleEl = $ ? $(`#${moduleId}`) : null
  const htmlTitle = moduleEl?.length
    ? moduleEl.find('h1, h2, h3').first().text().trim()
    : ''

  const title = raw?.title || htmlTitle || moduleId.toUpperCase()
  if (!raw && !moduleEl?.length) return null

  return {
    module_title: title,
    part_number: part?.number ?? 1,
    part_title: part?.title ?? 'Part 1',
    course_id: course?.id ?? 'uk-accounting',
    course_title: course?.title ?? 'UK Bookkeeping, Accounting & Taxation',
  }
}

export interface SectionMeta {
  section_id: string
  section_title: string
  section_order: number
}

export function getModuleSections(moduleId: string): SectionMeta[] {
  const $ = getCheerioForModule(moduleId)
  const moduleEl = $ ? $(`#${moduleId}`) : null
  if ($ && moduleEl?.length) {
    const parsed = parseModuleSections($, moduleEl)
    if (parsed.length > 0) {
      return parsed.map((s) => ({
        section_id: s.sectionId,
        section_title: s.sectionTitle,
        section_order: s.sectionOrder,
      }))
    }
  }

  const raw = getRawModule(moduleId)
  if (raw?.sections?.length) {
    return raw.sections
      .filter((s) => s.title?.trim().toLowerCase() !== 'knowledge check')
      .map((s, idx) => ({
        section_id: s.id,
        section_title: s.title,
        section_order: idx + 1,
      }))
  }

  return []
}

export function getSectionContent(moduleId: string, sectionId: string): string {
  const dotNotationId = toDotNotationId(moduleId, sectionId)

  // 1. Try Cheerio parse from HTML
  const $ = getCheerioForModule(moduleId)
  const moduleEl = $ ? $(`#${moduleId}`) : null
  if ($ && moduleEl?.length) {
    const parsed = parseModuleSections($, moduleEl)
    const section = parsed.find(
      (s) => s.sectionId.toLowerCase() === sectionId.toLowerCase()
        || (dotNotationId && s.sectionId.toLowerCase() === dotNotationId.toLowerCase())
    )
    if (section?.content && section.content.trim().length > 10) return section.content
  }

  // 2. Fallback to unified catalog JSON (courseDataRaw + virtualCfoDataRaw)
  const rawModule = getRawModule(moduleId)
  if (rawModule?.sections) {
    const rawSec = rawModule.sections.find(
      (s) => s.id === sectionId
        || (dotNotationId && s.title?.toLowerCase().startsWith(dotNotationId.toLowerCase()))
        || s.title?.includes(sectionId)
    )
    if (rawSec?.contentHtml) {
      const text = rawSec.contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      if (text) return text
    }
  }

  return ''
}

export interface TeachingPoint {
  title: string
  content: string
}

const RICH_BLOCK_CLASS_RE =
  /callout|example|warn|tip|danger|info|legal|journal|formula|scenario|case-study|script-block|playbook|model-sheet|commandments|audit-list|board-pack|cash-waterfall|dashboard-mock|hmrc-letter|doc-mock|timeline/

// Extract ordered teaching points from a section — each point maps to a specific
// content block in the HTML (paragraph, list, table, callout, sub-heading block).
// These are the EXACT items Alex must teach, in order, from the course file.
export function getSectionTeachingPoints(moduleId: string, sectionId: string): TeachingPoint[] {
  const dotNotationId = toDotNotationId(moduleId, sectionId)
  const $ = getCheerioForModule(moduleId)
  const moduleEl = $ ? $(`#${moduleId}`) : null

  if ($ && moduleEl?.length) {
    const sections = parseModuleSections($, moduleEl)
    const section = sections.find(
      (s) => s.sectionId.toLowerCase() === sectionId.toLowerCase()
        || (dotNotationId && s.sectionId.toLowerCase() === dotNotationId.toLowerCase())
    )

    if (section) {
      const points: TeachingPoint[] = []
      let inSection = false
      let sectionLevel = 0
      let currentSubTitle = ''
      let currentParts: string[] = []

      const flush = (title: string, parts: string[]) => {
        const text = parts.join(' ').replace(/\s+/g, ' ').trim()
        if (text.length > 30) points.push({ title: title || 'Key concept', content: text })
      }

      const sectionIdLower = sectionId.toLowerCase()
      const dotLower = dotNotationId.toLowerCase()

      moduleEl.find('h2, h3, h4, p, ul, ol, table, div').each((_i, el) => {
        const tag = ((el as unknown as { tagName?: string }).tagName ?? '').toLowerCase()
        const text = $(el).text().replace(/\s+/g, ' ').trim()
        const textLower = text.toLowerCase()

        // Skip nested elements inside quiz-block or module-anim
        if ($(el).closest('.quiz-block, .module-anim, details.storyboard').length > 0) return

        // Detect section start
        if (
          (tag === 'h2' || tag === 'h3') &&
          (textLower.startsWith(sectionIdLower) || (dotLower && textLower.startsWith(dotLower)))
        ) {
          inSection = true
          sectionLevel = tag === 'h2' ? 2 : 3
          currentSubTitle = text.replace(/^\d+[a-z]?\.\d+(?:\.\d+)?\s*/i, '').trim()
          currentParts = []
          return
        }

        // Detect section end (next same-or-higher heading)
        if (inSection && (tag === 'h2' || tag === 'h3')) {
          const level = tag === 'h2' ? 2 : 3
          if (level <= sectionLevel) {
            flush(currentSubTitle, currentParts)
            inSection = false
            return
          }
          flush(currentSubTitle, currentParts)
          currentSubTitle = text.replace(/^\d+[a-z]?\.\d+(?:\.\d+)?\s*/i, '').trim()
          currentParts = []
          return
        }

        if (!inSection) return

        if (tag === 'h4') {
          flush(currentSubTitle, currentParts)
          currentSubTitle = text.replace(/^\d+[a-z]?\.\d+(?:\.\d+)?\s*/i, '').trim()
          currentParts = []
          return
        }

        if (tag === 'table') {
          const rows: string[] = []
          $(el).find('tr').each((_ri, row) => {
            const cells = $(row).find('th, td').map((_ci, cell) => $(cell).text().trim()).get()
            if (cells.some((c) => c.length > 0)) rows.push(cells.join(' | '))
          })
          if (rows.length > 0) currentParts.push('TABLE: ' + rows.join(' /// '))
          return
        }

        if (tag === 'ul' || tag === 'ol') {
          const items = $(el).find('li').map((_li, item) => '• ' + $(item).text().trim()).get()
          if (items.length > 0) currentParts.push(items.join(' '))
          return
        }

        if (tag === 'div') {
          const cls = $(el).attr('class') ?? ''
          if (RICH_BLOCK_CLASS_RE.test(cls)) {
            const divText = $(el).text().replace(/\s+/g, ' ').trim()
            if (divText.length > 20) currentParts.push(divText)
          }
          return
        }

        if (tag === 'p' && text.length > 20) {
          currentParts.push(text)
        }
      })

      if (inSection) flush(currentSubTitle, currentParts)

      if (points.length === 0 && section.content.length > 20) {
        points.push({ title: section.sectionTitle, content: section.content })
      }

      if (points.length > 0) return points
    }
  }

  // Fallback: extract directly from raw catalog section HTML
  const rawModule = getRawModule(moduleId)
  const rawSec = rawModule?.sections?.find(
    (s) => s.id === sectionId || (dotNotationId && s.title?.toLowerCase().startsWith(dotNotationId.toLowerCase()))
  )
  if (rawSec?.contentHtml) {
    const content = rawSec.contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
    if (content.length > 20) {
      return [{ title: rawSec.title || 'Key concept', content }]
    }
  }

  return []
}

// Legacy: returns just titles for backward compatibility
export function getSectionSubTopics(moduleId: string, sectionId: string): string[] {
  const pts = getSectionTeachingPoints(moduleId, sectionId)
  if (pts.length > 0) return pts.map((p) => p.title)
  return []
}
