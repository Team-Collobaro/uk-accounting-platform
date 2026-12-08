'use client'

import React, { useEffect, useMemo } from 'react'
import DOMPurify from 'dompurify'
import { initAnimFactory } from '@/lib/animFactory'
import type { AnimSceneSpec } from '@/lib/courseCatalogData'

interface HtmlAnimExplainerProps {
  animHtml: string
  animPrefix: string
  animScenes: AnimSceneSpec[]
}

export default function HtmlAnimExplainer({
  animHtml,
  animPrefix,
  animScenes,
}: HtmlAnimExplainerProps) {
  const sanitizedHtml = useMemo(() => {
    if (typeof window === 'undefined') return ''
    return DOMPurify.sanitize(animHtml, {
      USE_PROFILES: { html: true, svg: true, svgFilters: true },
      ADD_TAGS: ['svg', 'g', 'text', 'tspan', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'path', 'defs', 'linearGradient', 'stop', 'marker'],
      ADD_ATTR: [
        'id', 'class', 'style', 'viewBox', 'xmlns', 'transform',
        'x', 'y', 'dx', 'dy', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height',
        'd', 'points', 'fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'stroke-linejoin',
        'opacity', 'fill-opacity', 'stroke-opacity',
        'text-anchor', 'dominant-baseline', 'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing',
        'offset', 'stop-color', 'stop-opacity', 'marker-end', 'marker-start',
      ],
    })
  }, [animHtml])

  useEffect(() => {
    if (!sanitizedHtml || !animPrefix || !animScenes?.length) return
    initAnimFactory()

    let cleanup: (() => void) | undefined
    const timer = window.setTimeout(() => {
      const factory = (window as unknown as {
        AnimFactory?: { create: (prefix: string, scenes: AnimSceneSpec[]) => (() => void) | void }
      }).AnimFactory
      if (factory) {
        const res = factory.create(animPrefix, animScenes)
        if (typeof res === 'function') cleanup = res
      }
    }, 30)

    return () => {
      window.clearTimeout(timer)
      cleanup?.()
    }
  }, [sanitizedHtml, animPrefix, animScenes])

  if (!sanitizedHtml) return null

  return (
    <div
      className="vcfo-anim-host section-content-html"
      style={{ padding: 0 }}
      dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
    />
  )
}
