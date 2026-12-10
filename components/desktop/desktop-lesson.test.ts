import React from 'react'
import { describe, it, expect } from 'vitest'
import { renderToString } from 'react-dom/server'
import fs from 'node:fs'
import path from 'node:path'
import TutorToggle from './TutorToggle'
import VoiceAssistantSidebar from '../VoiceAssistantSidebar'

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', ...p), 'utf8')

describe('TutorToggle (SSR markup)', () => {
  const html = (open: boolean) => renderToString(React.createElement(TutorToggle, { open, controlsId: 'lesson-tutor', onToggle: () => {} }))
  it('is a real button that exposes expanded state and the panel it controls', () => {
    const open = html(true), closed = html(false)
    expect(open).toMatch(/^<button type="button"/)
    expect(open).toContain('aria-expanded="true"')
    expect(closed).toContain('aria-expanded="false"')
    expect(open).toContain('aria-controls="lesson-tutor"')
  })
  it('has a visible text name and decorative-only icon', () => {
    expect(html(false)).toContain('>AI Tutor<')
    expect(html(false)).toContain('aria-hidden="true"')
  })
})

describe('VoiceAssistantSidebar container props (SSR markup)', () => {
  const base = { moduleId: 'm13' }
  it('default markup is unchanged: no id, role or label on the root', () => {
    const html = renderToString(React.createElement(VoiceAssistantSidebar, base))
    expect(html).toContain('width:340px')
    expect(html.slice(0, 200)).not.toMatch(/ id=|role=|aria-label=/)
  })
  it('desktop container props land on the one root and keep its base styles', () => {
    const html = renderToString(React.createElement(VoiceAssistantSidebar, {
      ...base, containerProps: { id: 'lesson-tutor', role: 'complementary', 'aria-label': 'AI tutor' },
    }))
    expect(html.match(/id="lesson-tutor"/g)?.length).toBe(1)
    expect(html).toContain('role="complementary"')
    expect(html).toContain('width:340px')
  })
})

// Static source guards: they read source and run nothing.
describe('lesson page wiring (static source guard)', () => {
  const page = read('app', '(dashboard)', 'course', '[moduleId]', 'page.tsx')
  it('renders exactly one tutor, so collapsing cannot duplicate it', () => {
    expect(page.match(/<VoiceAssistantSidebar/g)?.length).toBe(1)
  })
  it('no longer scrolls the window directly, which moves nothing in the desktop shell', () => {
    expect(page).not.toMatch(/window\.scrollTo\(/)
    expect(page.match(/scrollLessonToTop\(\)/g)!.length).toBeGreaterThanOrEqual(3)
  })
  it('sets the tutor layout attributes only for desktop lessons that are not a Knowledge Check', () => {
    expect(page).toMatch(/data-tutor-layout=\{desktop && tutorPresent \?/)
    expect(page).toMatch(/data-tutor-open=\{desktop && tutorPresent \?/)
    expect(page).toMatch(/const tutorPresent = currentSection\?\.section_title !== 'Knowledge Check'/)
  })
  it('keeps the tutor mounted rather than conditionally rendering it', () => {
    expect(page).not.toMatch(/tutorPanel\.open\s*&&\s*<VoiceAssistantSidebar/)
  })
  it('suspends a hidden tutor on desktop only', () => {
    expect(page).toContain('suspended={desktop && !tutorPanel.open}')
  })
})

describe('desktop-lesson.css scoping (static source guard)', () => {
  const css = read('components', 'desktop', 'desktop-lesson.css').replace(/\/\*[\s\S]*?\*\//g, '')
  const selectors = css.split('}').map(b => b.split('{')[0].trim()).filter(s => s && !s.startsWith('@media'))
    .flatMap(s => s.split(',').map(x => x.trim()))
  it('scopes every rule under the desktop shell or the toggle\'s own class', () => {
    expect(selectors.length).toBeGreaterThan(15)
    const unscoped = selectors.filter(s => !s.startsWith('.student-shell--desktop') && !s.startsWith('.dlw-tutor-toggle'))
    expect(unscoped).toEqual([])
  })
  it('honours reduced motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none/)
  })
  it('hides a closed tutor from assistive technology and focus', () => {
    expect(css).toMatch(/data-tutor-open="false"\][^}]*visibility: hidden/)
  })
  it('uses no viewport media queries for layout', () => {
    expect(css).not.toMatch(/@media[^{]*(min|max)-width/)
  })
})
