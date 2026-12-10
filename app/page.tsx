import type { Metadata } from 'next'
import LandingPage from '@/components/landing/LandingPage'
import DesktopWelcome from '@/components/desktop/DesktopWelcome'
import PlatformGate from '@/components/PlatformGate'

export const metadata: Metadata = {
  title: 'UKATI | UK Accounting & Taxation Courses with an AI Tutor',
  description:
    'Train for a career in UK accounting and tax. 87 guided modules across 12 parts, a personal AI tutor, proctored exams and verifiable certificates from UKATI.',
}

// Marks <html> before first paint so the desktop client never shows the
// marketing page. Mirrors isTauri() in lib/platform.ts. Kept inline: Tauri does
// not apply its CSP to devUrl pages and hashes inline scripts in bundled HTML,
// and a public/*.js file would be redirected by middleware.ts (not a public path).
const clientKindScript = `
(function() {
  try {
    if ('__TAURI_INTERNALS__' in window || '__TAURI__' in window) {
      document.documentElement.setAttribute('data-client', 'desktop');
    }
  } catch (_) {}
})();
`

export default function Home() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: clientKindScript }} />
      <PlatformGate desktop={<DesktopWelcome />} browser={<LandingPage />} />
    </>
  )
}
