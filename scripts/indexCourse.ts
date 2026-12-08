import * as path from 'path'
import * as crypto from 'crypto'
import * as dotenv from 'dotenv'
import * as fs from 'fs'
import * as cheerio from 'cheerio'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CheerioEl = any

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

import { chunkModuleBySections } from '../lib/courseParser'
import { supabaseAdmin } from '../lib/supabase-server'
import { COURSE_BY_ID, getPartForModule, type CourseId } from '../lib/courses'

const COURSE_HTML_FILES: Array<{ courseId: CourseId; file: string }> = [
  { courseId: 'uk-accounting', file: 'UK_Master_Course 1-1 (1).html' },
  { courseId: 'uk-virtual-cfo', file: 'UK_Advanced_VirtualCFO.html' },
  { courseId: 'uk-tax-investigations', file: 'UK_Advanced_TaxInvestigations.html' },
]

function makeUUID(key: string): string {
  const h = crypto.createHash('sha256').update(key).digest('hex')
  return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-${((parseInt(h[16],16)&3)|8).toString(16)}${h.slice(17,20)}-${h.slice(20,32)}`
}

async function main() {
  const start = Date.now()
  console.log('Indexing UK Accounting, Virtual CFO & Tax Investigations Courses by section…')

  const allChunks: {
    id: string
    module_id: string
    module_title: string
    part_number: number
    section_id: string
    section_title: string
    section_order: number
    content: string
    token_count: number
  }[] = []

  for (const { courseId, file } of COURSE_HTML_FILES) {
    const htmlPath = path.resolve(process.cwd(), file)
    if (!fs.existsSync(htmlPath)) {
      console.warn(`Skipping ${courseId}: ${file} not found`)
      continue
    }

    const html = fs.readFileSync(htmlPath, 'utf-8')
    const $ = cheerio.load(html)
    const course = COURSE_BY_ID[courseId]
    console.log(`\n── ${course.title} (${course.moduleIds.length} modules) ──`)

    for (let idx = 0; idx < course.moduleIds.length; idx++) {
      const id = course.moduleIds[idx]
      const el = $(`#${id}`)
      if (!el.length) {
        console.warn(`  Missing #${id} in ${file}`)
        continue
      }

      const part = getPartForModule(id)
      const partNumber = part?.number ?? 1
      const title = el.find('h1, h2, h3').first().text().trim() || id.toUpperCase()
      const mod = { id, title, partNumber, partTitle: part?.title ?? '', content: '', order: idx + 1 }

      const chunks = chunkModuleBySections($, el as cheerio.Cheerio<CheerioEl>, mod, 600)

      for (const chunk of chunks) {
        allChunks.push({
          id: makeUUID(chunk.id),
          module_id: chunk.moduleId,
          module_title: chunk.moduleTitle,
          part_number: chunk.partNumber,
          section_id: chunk.sectionId,
          section_title: chunk.sectionTitle,
          section_order: chunk.sectionOrder,
          content: chunk.content,
          token_count: chunk.tokenCount,
        })
      }

      console.log(`  ${id.toUpperCase().padEnd(4)} — ${chunks.length} section chunks`)
    }
  }

  console.log(`\nTotal chunks: ${allChunks.length}`)

  // Fetch existing IDs
  const { data: existing } = await supabaseAdmin.from('course_chunks').select('id')
  const existingIds = new Set((existing ?? []).map((r: { id: string }) => r.id))
  const newChunks = allChunks.filter((c) => !existingIds.has(c.id))

  if (newChunks.length === 0) {
    console.log('All chunks already indexed.')
    return
  }

  console.log(`Storing ${newChunks.length} new chunks…`)
  const batchSize = 50
  for (let i = 0; i < newChunks.length; i += batchSize) {
    const { error } = await supabaseAdmin
      .from('course_chunks')
      .upsert(newChunks.slice(i, i + batchSize), { onConflict: 'id' })
    if (error) { console.error('Upsert error:', error.message); throw error }
    process.stdout.write(`  batch ${Math.floor(i/batchSize)+1}/${Math.ceil(newChunks.length/batchSize)}\r`)
  }

  console.log(`\nDone in ${((Date.now()-start)/1000).toFixed(1)}s`)
}

main().catch((err) => { console.error(err); process.exit(1) })
