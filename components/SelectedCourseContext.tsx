'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { CourseId } from '@/lib/courses'

interface SelectedCourseContextValue {
  selectedCourseId: CourseId
  setSelectedCourseId: (courseId: CourseId) => void
}

const SelectedCourseContext = createContext<SelectedCourseContextValue>({
  selectedCourseId: 'uk-accounting',
  setSelectedCourseId: () => {},
})

export function SelectedCourseProvider({
  selectedCourseId,
  setSelectedCourseId,
  children,
}: SelectedCourseContextValue & { children: ReactNode }) {
  return (
    <SelectedCourseContext.Provider value={{ selectedCourseId, setSelectedCourseId }}>
      {children}
    </SelectedCourseContext.Provider>
  )
}

export function useSelectedCourse(): SelectedCourseContextValue {
  return useContext(SelectedCourseContext)
}
