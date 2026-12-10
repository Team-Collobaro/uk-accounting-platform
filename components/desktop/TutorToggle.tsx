'use client'

import { PanelRightClose, PanelRightOpen } from 'lucide-react'

/**
 * Show/hide control for the desktop AI tutor panel. A real button with an accessible name, the
 * expanded state, and the id of the panel it controls. It does nothing but report the click.
 */
export default function TutorToggle({ open, controlsId, onToggle }: { open: boolean; controlsId: string; onToggle: () => void }) {
  const Icon = open ? PanelRightClose : PanelRightOpen
  return (
    <button
      type="button"
      id="tutor-toggle"
      className="dlw-tutor-toggle"
      aria-expanded={open}
      aria-controls={controlsId}
      title={open ? 'Hide the AI tutor panel' : 'Show the AI tutor panel'}
      onClick={onToggle}
    >
      <Icon size={15} aria-hidden="true" />
      <span>AI Tutor</span>
    </button>
  )
}
