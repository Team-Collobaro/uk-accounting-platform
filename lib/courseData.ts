import {
  COURSE_1_PARTS,
  ALL_MODULE_TITLES,
} from './courses'

export {
  COURSES,
  COURSE_BY_ID,
  COURSE_1_PARTS,
  COURSE_2_PARTS,
  COURSE_3_PARTS,
  COURSE_1_MODULE_IDS,
  COURSE_2_MODULE_IDS,
  COURSE_3_MODULE_IDS,
  ALL_GRADED_MODULE_IDS,
  TOTAL_PLATFORM_MODULES,
  COURSE_1_TOTAL_MODULES,
  COURSE_2_TOTAL_MODULES,
  COURSE_3_TOTAL_MODULES,
  ALL_MODULE_TITLES,
  isValidCourseId,
  isValidModuleId,
  getCourseForModule,
  getPartForModule,
  getModuleTitle,
  getModuleCode,
  getModuleBadgeLabel,
  getModuleDisplayNumber,
  getPreviousModuleId,
  getNextModuleId,
  getPrerequisiteCourseChain,
  isCourseCompleted,
  isCourseUnlocked,
  getCourseProgress,
  getNextRecommendedModuleOverall,
  canOpenModuleFromCompletedSet,
  getCourseForCertificateTitle,
  type CourseId,
  type CoursePartDefinition,
  type CourseDefinition,
  type CourseProgressSummary,
} from './courses'

// Course 1 Parts (with Appendices Part 13 preserved for backwards compatibility)
export const PARTS = [
  ...COURSE_1_PARTS.map(({ number, title, modules, color }) => ({ number, title, modules, color })),
  { number: 13, title: 'Appendices', modules: ['appA', 'appB', 'appC', 'appD'], color: '#9B6FD0' },
]

export const MODULE_TITLES: Record<string, string> = ALL_MODULE_TITLES
