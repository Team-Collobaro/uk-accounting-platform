import type { Metadata } from 'next'
import DesktopDownloadPage from '@/components/download/DesktopDownloadPage'
import { desktopAppDownload } from '@/lib/desktopAppDownload'

export const metadata: Metadata = {
  title: `Download UKATI Desktop v${desktopAppDownload.version} | Windows & Apple macOS`,
  description:
    `Download the official UKATI Desktop application (v${desktopAppDownload.version}) for Windows 64-bit and Apple macOS (Apple Silicon & Intel). Includes all 3 UKATI courses, Real-Classroom AI Tutor, and native Exam Lockdown Mode.`,
}

export default function DownloadPage() {
  return <DesktopDownloadPage />
}
