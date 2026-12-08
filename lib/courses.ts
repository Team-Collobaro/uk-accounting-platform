export type CourseId = 'uk-accounting' | 'uk-virtual-cfo' | 'uk-tax-investigations'

export interface CoursePartDefinition {
  /** Unique key across all courses for UI accordions */
  key: string
  /** Numeric order within its course (1-based) */
  number: number
  /** Short badge prefix, e.g. "Part 1", "Foundation", "Track A" */
  badge: string
  title: string
  subtitle?: string
  modules: string[]
  color: string
}

export interface CourseDefinition {
  id: CourseId
  order: number
  code: string
  badge: string
  title: string
  shortTitle: string
  subtitle: string
  description: string
  hours: number
  mcqLabel: string
  accentColor: string
  prerequisiteCourseId: CourseId | null
  certificateTitle: string
  certificateSubtitle: string
  certificateDescription: string
  parts: CoursePartDefinition[]
  moduleIds: string[]
  firstModuleId: string
  finalModuleId: string
}

function mods(from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => `m${String(i + from).padStart(2, '0')}`)
}

export const COURSE_1_PARTS: CoursePartDefinition[] = [
  { key: 'uk-accounting:1',  number: 1,  badge: 'Part 1',  title: 'Foundations',              modules: mods(1, 7),   color: '#4ECDC4' },
  { key: 'uk-accounting:2',  number: 2,  badge: 'Part 2',  title: 'Cloud Software Platforms', modules: mods(8, 12),  color: '#9B6FD0' },
  { key: 'uk-accounting:3',  number: 3,  badge: 'Part 3',  title: 'VAT',                      modules: mods(13, 20), color: '#E8B84B' },
  { key: 'uk-accounting:4',  number: 4,  badge: 'Part 4',  title: 'Payroll PAYE & CIS',       modules: mods(21, 26), color: '#52D98B' },
  { key: 'uk-accounting:5',  number: 5,  badge: 'Part 5',  title: 'Year-End Accounts',        modules: mods(27, 34), color: '#E87B6F' },
  { key: 'uk-accounting:6',  number: 6,  badge: 'Part 6',  title: 'Corporation Tax',          modules: mods(35, 40), color: '#6FA8E8' },
  { key: 'uk-accounting:7',  number: 7,  badge: 'Part 7',  title: 'Self Assessment',          modules: mods(41, 48), color: '#E87BB8' },
  { key: 'uk-accounting:8',  number: 8,  badge: 'Part 8',  title: 'Incorporation',            modules: mods(49, 57), color: '#4ECDC4' },
  { key: 'uk-accounting:9',  number: 9,  badge: 'Part 9',  title: 'Cessation',                modules: mods(58, 66), color: '#52D98B' },
  { key: 'uk-accounting:10', number: 10, badge: 'Part 10', title: 'Structure Changes',        modules: mods(67, 74), color: '#E8B84B' },
  { key: 'uk-accounting:11', number: 11, badge: 'Part 11', title: 'Specialist Tax',           modules: mods(75, 82), color: '#9B6FD0' },
  { key: 'uk-accounting:12', number: 12, badge: 'Part 12', title: 'Practice & Ethics',        modules: mods(83, 87), color: '#4ECDC4' },
]

export const COURSE_2_PARTS: CoursePartDefinition[] = [
  {
    key: 'uk-virtual-cfo:1',
    number: 1,
    badge: 'Foundation',
    title: 'The Future-Proof Accountant',
    subtitle: '8 modules · ~15 hours · The mindset and meta-skills that underpin all advisory work',
    modules: ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'],
    color: '#E89B4B',
  },
  {
    key: 'uk-virtual-cfo:2',
    number: 2,
    badge: 'Track A',
    title: 'Virtual CFO / Fractional FD',
    subtitle: '21 modules · ~40 hours · The technical and commercial craft of part-time finance leadership',
    modules: [
      'a1', 'a2', 'a3a', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10',
      'a11', 'a12', 'a13', 'a14', 'a15', 'a16', 'a17', 'a18', 'a19', 'a20',
    ],
    color: '#D97757',
  },
]

export const COURSE_3_PARTS: CoursePartDefinition[] = [
  {
    key: 'uk-tax-investigations:1',
    number: 1,
    badge: 'Track B',
    title: 'Tax Investigations & Disputes',
    subtitle: '20 modules · ~40 hours · HMRC enquiries, COP8/COP9, disclosures, penalties, ADR, tribunals & settlement',
    modules: [
      'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10',
      'b11', 'b12', 'b13', 'b14', 'b15', 'b16', 'b17', 'b18', 'b19', 'b20',
    ],
    color: '#2dd4bf',
  },
]

export const COURSE_1_MODULE_IDS = COURSE_1_PARTS.flatMap((part) => part.modules)
export const COURSE_2_MODULE_IDS = COURSE_2_PARTS.flatMap((part) => part.modules)
export const COURSE_3_MODULE_IDS = COURSE_3_PARTS.flatMap((part) => part.modules)

export const COURSES: CourseDefinition[] = [
  {
    id: 'uk-accounting',
    order: 1,
    code: 'Course 1 · Core Qualification',
    badge: 'ACCA / ACA Grade',
    title: 'UK Bookkeeping, Accounting & Taxation',
    shortTitle: 'UK Accounting & Tax',
    subtitle: 'A 150-hour, ACCA/ACA-grade master course covering every UK business scenario — from incorporation through cessation, with full FRS 102/105 disclosure reasoning.',
    description: 'Master UK compliance end-to-end across bookkeeping, cloud software, VAT, payroll, statutory accounts, Corporation Tax, Self Assessment, structuring, and ethics.',
    hours: 150,
    mcqLabel: '870+',
    accentColor: '#d4a537',
    prerequisiteCourseId: null,
    certificateTitle: 'UK Bookkeeping, Accounting & Taxation',
    certificateSubtitle: '150-Hour Professional Development Programme',
    certificateDescription: 'Has successfully completed all 87 modules and passed the final comprehensive examination, demonstrating proficiency in UK accounting principles, taxation rules, and compliance standards.',
    parts: COURSE_1_PARTS,
    moduleIds: COURSE_1_MODULE_IDS,
    firstModuleId: 'm01',
    finalModuleId: 'm87',
  },
  {
    id: 'uk-virtual-cfo',
    order: 2,
    code: 'Course 2 · Advanced Advisory Track',
    badge: 'Track A · Virtual CFO / Fractional FD',
    title: 'Advanced UK Accountancy — Track A · Virtual CFO / Fractional FD',
    shortTitle: 'Virtual CFO & Fractional FD',
    subtitle: 'An advanced 55-hour advisory course for accountants ready to move beyond compliance into high-value Virtual CFO and Fractional Finance Director engagements.',
    description: 'Build the advisory mindset, 3-statement financial models, 13-week rolling cashflows, board packs, fundraising decks, pricing & valuation frameworks, and a productised VCFO service line.',
    hours: 55,
    mcqLabel: '162',
    accentColor: '#D97757',
    prerequisiteCourseId: 'uk-accounting',
    certificateTitle: 'Advanced UK Accountancy — Track A · Virtual CFO / Fractional FD',
    certificateSubtitle: '55-Hour Advanced Advisory CPD-Equivalent Programme',
    certificateDescription: 'Has successfully completed all 29 modules across the Future-Proof Accountant Foundation and Virtual CFO / Fractional FD track, demonstrating advanced proficiency in strategic financial leadership, modelling, cashflow forecasting, valuation, and board advisory.',
    parts: COURSE_2_PARTS,
    moduleIds: COURSE_2_MODULE_IDS,
    firstModuleId: 'f1',
    finalModuleId: 'a20',
  },
  {
    id: 'uk-tax-investigations',
    order: 3,
    code: 'Course 3 · Specialist Track',
    badge: 'Track B · Tax Investigations & Disputes',
    title: 'Advanced UK Accountancy — Track B · Tax Investigations & Disputes',
    shortTitle: 'Tax Investigations & Disputes',
    subtitle: 'A 40-hour specialist course on handling HMRC enquiries, Schedule 36 notices, COP8/COP9, disclosures, penalties, ADR, and Tax Tribunals with confidence.',
    description: 'Master HMRC compliance checks, aspect and full enquiries, Schedule 36 powers, COP8 & COP9/CDF, voluntary disclosures, FA 2007 Schedule 24 penalty mitigation, discovery assessments, First-tier & Upper Tribunal procedure, settlement negotiation, and building a tax investigations practice.',
    hours: 40,
    mcqLabel: '114',
    accentColor: '#2dd4bf',
    prerequisiteCourseId: 'uk-virtual-cfo',
    certificateTitle: 'Advanced UK Accountancy — Track B · Tax Investigations & Disputes',
    certificateSubtitle: '40-Hour Specialist CPD-Equivalent Programme',
    certificateDescription: 'Has successfully completed all 20 modules of the Tax Investigations & Disputes specialist track, demonstrating advanced proficiency in HMRC enquiry defence, Schedule 36 powers, COP8 & COP9 disclosures, penalty mitigation, ADR, and Tax Tribunal advocacy.',
    parts: COURSE_3_PARTS,
    moduleIds: COURSE_3_MODULE_IDS,
    firstModuleId: 'b1',
    finalModuleId: 'b20',
  },
]

export const COURSE_BY_ID: Record<CourseId, CourseDefinition> = {
  'uk-accounting': COURSES[0],
  'uk-virtual-cfo': COURSES[1],
  'uk-tax-investigations': COURSES[2],
}

export const ALL_GRADED_MODULE_IDS: string[] = COURSES.flatMap((c) => c.moduleIds)
export const TOTAL_PLATFORM_MODULES = ALL_GRADED_MODULE_IDS.length // 87 + 29 + 20 = 136
export const COURSE_1_TOTAL_MODULES = COURSE_1_MODULE_IDS.length   // 87
export const COURSE_2_TOTAL_MODULES = COURSE_2_MODULE_IDS.length   // 29
export const COURSE_3_TOTAL_MODULES = COURSE_3_MODULE_IDS.length   // 20

export const ALL_MODULE_TITLES: Record<string, string> = {
  // Course 1 — UK Bookkeeping, Accounting & Taxation
  m01: 'UK Compliance Landscape',       m02: 'UK Business Structures',
  m03: 'Double-Entry Bookkeeping',      m04: 'Chart of Accounts',
  m05: 'Bookkeeping Cycle',             m06: 'Source Documents',
  m07: 'Cash vs Accruals Basis',        m08: 'Dext',
  m09: 'Xero',                          m10: 'QuickBooks Online',
  m11: 'Sage Business Cloud',           m12: 'FreeAgent',
  m13: 'VAT Fundamentals',              m14: 'VAT Schemes',
  m15: 'VAT on Goods',                  m16: 'VAT on Services',
  m17: 'VAT on Land & Property',        m18: 'Partial Exemption',
  m19: 'VAT Errors & Penalties',        m20: 'Making Tax Digital (VAT)',
  m21: 'PAYE Fundamentals',             m22: 'Statutory Payments',
  m23: 'Auto-Enrolment Pensions',       m24: 'Benefits in Kind & P11D',
  m25: 'Year-End Payroll',              m26: 'CIS',
  m27: 'Year-End Process',              m28: 'Adjusting Journals',
  m29: 'FRS 105 Micro-Entity',          m30: 'FRS 102 Section 1A',
  m31: 'FRS 102 Full',                  m32: 'Disclosure Reasoning',
  m33: 'iXBRL Tagging',                 m34: 'Companies House Filing',
  m35: 'Corporation Tax Fundamentals',  m36: 'Adjusting to Taxable Profit',
  m37: 'Capital Allowances',            m38: 'R&D Tax Relief',
  m39: 'Loss & Group Relief',           m40: 'CT600 Walkthrough',
  m41: 'SA100 Main Return',             m42: 'SA103 Self-Employment',
  m43: 'SA105 Property Income',         m44: 'SA108 Capital Gains',
  m45: 'SA104 Partnership Income',      m46: 'SA109 Residence & Domicile',
  m47: 'Tax Calculation & PoA',         m48: 'SA Reliefs',
  m49: 'Choosing a Structure',          m50: 'Sole Trader Setup',
  m51: 'Partnership Setup',             m52: 'Ltd Company Setup',
  m53: 'LLP Setup',                     m54: 'Charity Registration',
  m55: 'Sole Trader → Ltd',             m56: 'Partnership → LLP / Ltd',
  m57: 'First-Year Filings',            m58: 'Sole Trader Cessation',
  m59: 'Partnership Cessation',         m60: 'Ltd Strike-Off (DS01)',
  m61: "Members' Voluntary Liquidation", m62: "Creditors' Voluntary Liquidation",
  m63: 'Compulsory Liquidation',        m64: 'Administration & CVA',
  m65: 'Final Accounts on Cessation',   m66: 'Capital Distributions & BADR',
  m67: 'Ltd → Sole Trader',             m68: 'Sole Trader → Partnership',
  m69: 'Partnership → Ltd',             m70: 'Group Restructuring',
  m71: 'Ltd → Charity / CIO',           m72: 'Asset Sale vs Share Sale',
  m73: 'Demergers',                     m74: 'Reconstructions',
  m75: 'IR35 / Off-Payroll',            m76: 'Inheritance Tax',
  m77: 'Stamp Duty Land Tax',           m78: 'CGT Reliefs',
  m79: 'Trusts',                        m80: 'Non-Domiciled Status',
  m81: 'HMRC Enquiries',                m82: 'Penalty Regimes',
  m83: 'AML & MLR 2017',                m84: 'Professional Ethics',
  m85: 'Engagement Letters',            m86: 'GDPR for Accountants',
  m87: 'Professional Indemnity Insurance',
  appA: 'Appendix A: Tax Rates & Allowances',
  appB: 'Appendix B: Compliance Calendar',
  appC: 'Appendix C: Glossary',
  appD: 'Appendix D: Final Assessment',

  // Course 2 — Advanced UK Accountancy: Track A · Virtual CFO / Fractional FD
  f1:  'The Shifting Accountant Role',
  f2:  'AI-Augmented Practice',
  f3:  'The Advisory Mindset',
  f4:  'Discovery Questioning',
  f5:  'Communication for Non-Finance',
  f6:  'Personal Brand & Specialism',
  f7:  'Career Pathway',
  f8:  'Ethics in the AI Age',
  a1:  'The Virtual CFO Role',
  a2:  'Strategic Financial Planning',
  a3a: 'Financial Modelling Foundations & Templates',
  a3:  '3-Statement Modelling',
  a4:  'Scenario & Sensitivity Analysis',
  a5:  '13-Week Rolling Cashflow',
  a6:  'Budgeting & Variance Analysis',
  a7:  'KPI Design by Sector',
  a8:  'Management Accounts Commentary',
  a9:  'Board Pack Design',
  a10: 'Investor Decks & Fundraising',
  a11: 'Capital Structure Optimisation',
  a12: 'Working Capital',
  a13: 'Pricing Strategy',
  a14: 'Cost Reduction Frameworks',
  a15: 'Capital Allocation',
  a16: 'Exit Preparation',
  a17: 'Business Valuation',
  a18: 'Risk & Internal Controls',
  a19: 'ESG & Sustainability Reporting',
  a20: 'Building the VCFO Service Line',

  // Course 3 — Advanced UK Accountancy: Track B · Tax Investigations & Disputes
  b1:  "HMRC's Investigation Framework",
  b2:  'Why HMRC Opens an Enquiry',
  b3:  'The Enquiry Letter — Anatomy & Response',
  b4:  'Aspect vs Full Enquiries',
  b5:  'Schedule 36 Information Notices',
  b6:  'Cross-Tax Enquiries',
  b7:  'COP8 — Serious Tax Avoidance',
  b8:  'COP9 — Suspected Fraud & the Contractual Disclosure Facility',
  b9:  'Voluntary Disclosure Pathways',
  b10: 'Penalty Mitigation Strategy (FA 2007 Schedule 24)',
  b11: 'Discovery Assessments',
  b12: 'Time Limits Across the Taxes',
  b13: 'Alternative Dispute Resolution (ADR)',
  b14: 'Tax Tribunal Procedure — First-tier Tribunal (Tax Chamber)',
  b15: 'The Upper Tribunal & Beyond',
  b16: 'Witness Statements & Evidence',
  b17: 'Settlement Negotiation',
  b18: 'Insurance & Fee Protection',
  b19: 'Specialist Enquiry Types',
  b20: 'Building a Tax Investigations Service Line',
}

const VALID_MODULE_ID_SET = new Set(ALL_GRADED_MODULE_IDS)

export function isValidCourseId(value: string | null | undefined): value is CourseId {
  return value === 'uk-accounting' || value === 'uk-virtual-cfo' || value === 'uk-tax-investigations'
}

export function isValidModuleId(moduleId: string | null | undefined): boolean {
  return Boolean(moduleId && VALID_MODULE_ID_SET.has(moduleId))
}

export function getCourseForModule(moduleId: string): CourseDefinition | null {
  for (const course of COURSES) {
    if (course.moduleIds.includes(moduleId)) return course
  }
  return null
}

export function getPartForModule(moduleId: string): CoursePartDefinition | null {
  for (const course of COURSES) {
    const part = course.parts.find((p) => p.modules.includes(moduleId))
    if (part) return part
  }
  return null
}

export function getModuleTitle(moduleId: string): string {
  return ALL_MODULE_TITLES[moduleId] ?? getModuleCode(moduleId)
}

/** Display code: M01, M87, F1, A1, A3a, A20 */
export function getModuleCode(moduleId: string): string {
  if (!moduleId) return ''
  if (/^m\d+$/i.test(moduleId)) return moduleId.toUpperCase()
  if (/^a3a$/i.test(moduleId)) return 'A3a'
  return moduleId[0].toUpperCase() + moduleId.slice(1)
}

/** Human-friendly badge label: "Module 1", "Foundation · F1", "Track A · A3a", "Track B · B1" */
export function getModuleBadgeLabel(moduleId: string): string {
  if (/^m\d+$/.test(moduleId)) {
    return `Module ${parseInt(moduleId.slice(1), 10)}`
  }
  if (/^f\d+$/.test(moduleId)) {
    return `Foundation · ${getModuleCode(moduleId)}`
  }
  if (/^a/.test(moduleId)) {
    return `Track A · ${getModuleCode(moduleId)}`
  }
  if (/^b\d+$/.test(moduleId)) {
    return `Track B · ${getModuleCode(moduleId)}`
  }
  return getModuleCode(moduleId)
}

/** Numeric or short display label for countdowns & headings */
export function getModuleDisplayNumber(moduleId: string): string {
  if (/^m\d+$/.test(moduleId)) {
    return String(parseInt(moduleId.slice(1), 10))
  }
  return getModuleCode(moduleId)
}

/** Returns the prerequisite module directly preceding `moduleId` within its own course. */
export function getPreviousModuleId(moduleId: string): string | null {
  const course = getCourseForModule(moduleId)
  if (!course) return null
  const idx = course.moduleIds.indexOf(moduleId)
  if (idx <= 0) return null
  return course.moduleIds[idx - 1]
}

/** Returns the next module directly following `moduleId` within its own course. */
export function getNextModuleId(moduleId: string): string | null {
  const course = getCourseForModule(moduleId)
  if (!course) return null
  const idx = course.moduleIds.indexOf(moduleId)
  if (idx < 0 || idx >= course.moduleIds.length - 1) return null
  return course.moduleIds[idx + 1]
}

export function isCourseCompleted(courseId: CourseId, completedModules: Iterable<string>): boolean {
  const done = completedModules instanceof Set ? completedModules : new Set(completedModules)
  const course = COURSE_BY_ID[courseId]
  return course.moduleIds.every((id) => done.has(id))
}

export function getPrerequisiteCourseChain(courseId: CourseId): CourseDefinition[] {
  const chain: CourseDefinition[] = []
  const seen = new Set<CourseId>([courseId])
  let current = COURSE_BY_ID[courseId]
  while (current.prerequisiteCourseId && !seen.has(current.prerequisiteCourseId)) {
    const prereq = COURSE_BY_ID[current.prerequisiteCourseId]
    chain.unshift(prereq)
    seen.add(prereq.id)
    current = prereq
  }
  return chain
}

export function isCourseUnlocked(courseId: CourseId, completedModules: Iterable<string>): boolean {
  const done = completedModules instanceof Set ? completedModules : new Set(completedModules)
  return getPrerequisiteCourseChain(courseId).every((prereq) => isCourseCompleted(prereq.id, done))
}

export interface CourseProgressSummary {
  courseId: CourseId
  completedModules: string[]
  completedCount: number
  totalCount: number
  percentage: number
  isUnlocked: boolean
  isCompleted: boolean
  nextRecommendedModule: string
}

export function getCourseProgress(courseId: CourseId, completedModules: Iterable<string>): CourseProgressSummary {
  const done = completedModules instanceof Set ? completedModules : new Set(completedModules)
  const course = COURSE_BY_ID[courseId]
  const courseCompleted = course.moduleIds.filter((id) => done.has(id))
  const isCompleted = courseCompleted.length === course.moduleIds.length
  const isUnlocked = isCourseUnlocked(courseId, done)
  const nextRecommendedModule =
    course.moduleIds.find((id) => !done.has(id)) ?? course.finalModuleId

  return {
    courseId,
    completedModules: courseCompleted,
    completedCount: courseCompleted.length,
    totalCount: course.moduleIds.length,
    percentage: Math.round((courseCompleted.length / course.moduleIds.length) * 100),
    isUnlocked,
    isCompleted,
    nextRecommendedModule,
  }
}

export function getNextRecommendedModuleOverall(completedModules: Iterable<string>): string {
  const done = completedModules instanceof Set ? completedModules : new Set(completedModules)
  return ALL_GRADED_MODULE_IDS.find((id) => !done.has(id)) ?? 'b20'
}

export function canOpenModuleFromCompletedSet(moduleId: string, completedModules: Iterable<string>): boolean {
  if (!isValidModuleId(moduleId)) return false
  const done = completedModules instanceof Set ? completedModules : new Set(completedModules)
  const course = getCourseForModule(moduleId)
  if (!course) return false

  // Course-level prerequisite (e.g. Course 2 requires ALL 87 modules of Course 1)
  if (!isCourseUnlocked(course.id, done)) return false

  const indexInCourse = course.moduleIds.indexOf(moduleId)
  if (indexInCourse === 0) return true
  const prevInCourse = course.moduleIds[indexInCourse - 1]
  return done.has(prevInCourse)
}

export function getCourseForCertificateTitle(courseTitle: string | null | undefined): CourseDefinition {
  const normalized = (courseTitle ?? '').toLowerCase()
  if (normalized.includes('tax investigations') || normalized.includes('disputes') || normalized.includes('track b')) {
    return COURSE_BY_ID['uk-tax-investigations']
  }
  if (normalized.includes('virtual cfo') || normalized.includes('fractional fd') || normalized.includes('track a')) {
    return COURSE_BY_ID['uk-virtual-cfo']
  }
  return COURSE_BY_ID['uk-accounting']
}
