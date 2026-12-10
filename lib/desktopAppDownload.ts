export type DesktopOsFamily = 'windows' | 'apple'
export type DesktopPlatformKey = 'windows-x64' | 'macos-arm64' | 'macos-x64'
export type DetectedDesktopOs = 'windows' | 'apple-silicon' | 'apple-intel' | 'apple' | 'unknown'

export interface DesktopInstallerBuild {
  readonly id: DesktopPlatformKey
  readonly osFamily: DesktopOsFamily
  readonly name: string
  readonly shortLabel: string
  readonly chipLabel: string
  readonly badge?: string
  readonly version: string
  readonly architecture: string
  readonly installerType: string
  readonly fileName: string
  readonly url: string
  readonly sizeBytes: number
  readonly sizeLabel: string
  readonly sha256: string
  readonly requirements: string
  readonly installSteps: readonly string[]
}

export interface DesktopReleaseVersion {
  readonly version: string
  readonly releaseDate: string
  readonly status: 'latest' | 'previous'
  readonly summary: string
  readonly highlights: readonly string[]
  readonly builds: readonly DesktopPlatformKey[]
}

export const DESKTOP_APP_VERSION = '0.2.0'
export const DESKTOP_RELEASE_DATE = '10 Dec 2026'

export const DESKTOP_INCLUDED_FEATURES = [
  {
    title: 'All 3 UKATI Qualification Courses',
    detail: 'Course 1 (UK Accounting & Tax — 87 modules), Course 2 (Virtual CFO — 29 modules), and Course 3 (Tax Investigations — 20 modules) with progressive unlock.',
  },
  {
    title: 'Real-Classroom AI Tutor & Fast Voice',
    detail: 'Interactive beat-by-beat teaching, live whiteboard sync, faster parallel replies, and background-warmed Kokoro voice synthesis.',
  },
  {
    title: 'Welcome Back & Weak-Area Clinic',
    detail: 'Cross-restart section resume, spoken recap, Learn Again reset, quiet Reference mode, and shuffled Knowledge Check retakes.',
  },
  {
    title: 'Native OS Exam Lockdown Mode',
    detail: 'OS-level kiosk lockdown on Windows & macOS, screen-capture protection, and WebKit multi-monitor compatibility.',
  },
  {
    title: 'Native macOS Speech & Desktop Controls',
    detail: 'Built-in Apple SFSpeechRecognizer dictation on macOS, collapsible AI Tutor panel, and dedicated student desktop workspace.',
  },
] as const

const WINDOWS_X64_BUILD: DesktopInstallerBuild = {
  id: 'windows-x64',
  osFamily: 'windows',
  name: 'Windows (64-bit)',
  shortLabel: 'Windows 64-bit (.exe)',
  chipLabel: 'x64 Setup Installer',
  badge: 'Windows 10 & 11',
  version: DESKTOP_APP_VERSION,
  architecture: 'x64 (64-bit)',
  installerType: 'NSIS Installer (.exe)',
  fileName: `UKATI_${DESKTOP_APP_VERSION}_x64-setup.exe`,
  url: `/downloads/UKATI_${DESKTOP_APP_VERSION}_x64-setup.exe`,
  sizeBytes: 1991222,
  sizeLabel: '1.9 MB',
  sha256: 'b6b8db42afe68f6b3dd17952cb9da34532209bcf9ca7a80666d253526f6f7981',
  requirements: 'Windows 10 (1809+) or Windows 11 (64-bit) · Microsoft Edge WebView2',
  installSteps: [
    `Download UKATI_${DESKTOP_APP_VERSION}_x64-setup.exe and double-click the installer.`,
    'If Windows SmartScreen appears for a new release, click "More info" and then "Run anyway".',
    'Follow the setup wizard to install UKATI Desktop and launch it from the Start Menu or Desktop shortcut.',
    'Sign in with your UKATI student account to access all 3 courses, your AI tutor, and Exam Lockdown Mode.',
  ],
}

const MACOS_ARM64_BUILD: DesktopInstallerBuild = {
  id: 'macos-arm64',
  osFamily: 'apple',
  name: 'Apple macOS — Apple Silicon',
  shortLabel: 'macOS Apple Silicon (.dmg)',
  chipLabel: 'M1 / M2 / M3 / M4',
  badge: 'Recommended for 2020+ Macs',
  version: DESKTOP_APP_VERSION,
  architecture: 'arm64 (Apple Silicon)',
  installerType: 'Disk Image (.dmg)',
  fileName: `UKATI_${DESKTOP_APP_VERSION}_aarch64.dmg`,
  url: `/downloads/UKATI_${DESKTOP_APP_VERSION}_aarch64.dmg`,
  sizeBytes: 3926221,
  sizeLabel: '3.7 MB',
  sha256: '852003578d9529a4685d1cd4bd9dc0f05f12d6ee3b7f1c407df7fc214d3152da',
  requirements: 'macOS 11 Big Sur or later · Apple M1, M2, M3, or M4 chip',
  installSteps: [
    `Download UKATI_${DESKTOP_APP_VERSION}_aarch64.dmg and double-click it to open the disk image.`,
    'Drag UKATI.app onto the Applications folder shortcut inside the disk image (do not launch directly from inside the DMG), then eject the disk image.',
    'Because this release is not yet notarized by Apple, if macOS displays "UKATI.app is damaged and can\'t be opened" on first launch, open Terminal and run the command below once to clear the browser quarantine flag.',
    'Open UKATI from Applications and allow Microphone, Speech Recognition, and Camera permissions when prompted.',
  ],
}

const MACOS_X64_BUILD: DesktopInstallerBuild = {
  id: 'macos-x64',
  osFamily: 'apple',
  name: 'Apple macOS — Intel',
  shortLabel: 'macOS Intel (.dmg)',
  chipLabel: 'Intel x86_64 Mac',
  badge: 'Intel Macs',
  version: DESKTOP_APP_VERSION,
  architecture: 'x86_64 (Intel)',
  installerType: 'Disk Image (.dmg)',
  fileName: `UKATI_${DESKTOP_APP_VERSION}_x64.dmg`,
  url: `/downloads/UKATI_${DESKTOP_APP_VERSION}_x64.dmg`,
  sizeBytes: 4198407,
  sizeLabel: '4.0 MB',
  sha256: '8a54a3417d9dbb366d6c9da8bac7c0b3ba2dbb1be48335179004cbf2f558998a',
  requirements: 'macOS 11 Big Sur or later · Intel-based Mac (x86_64)',
  installSteps: [
    `Download UKATI_${DESKTOP_APP_VERSION}_x64.dmg and double-click it to open the disk image.`,
    'Drag UKATI.app onto the Applications folder shortcut inside the disk image, then eject the disk image.',
    'If macOS displays a Gatekeeper warning on first launch, open Terminal and run xattr -cr /Applications/UKATI.app once.',
    'Open UKATI from Applications and allow Microphone, Speech Recognition, and Camera permissions when prompted.',
  ],
}

export const desktopAppDownload = {
  version: DESKTOP_APP_VERSION,
  releaseDate: DESKTOP_RELEASE_DATE,
  windows: {
    x64: WINDOWS_X64_BUILD,
  },
  apple: {
    appleSilicon: MACOS_ARM64_BUILD,
    intel: MACOS_X64_BUILD,
  },
  allBuilds: [WINDOWS_X64_BUILD, MACOS_ARM64_BUILD, MACOS_X64_BUILD] as readonly DesktopInstallerBuild[],
  includedFeatures: DESKTOP_INCLUDED_FEATURES,
  versions: [
    {
      version: DESKTOP_APP_VERSION,
      releaseDate: DESKTOP_RELEASE_DATE,
      status: 'latest',
      summary: 'Full 3-course curriculum, Real-Classroom AI Tutor, Welcome Back / Learn Again flow, faster voice & responses, native OS Exam Lockdown, and macOS native speech.',
      highlights: [
        'Added Course 2 (Virtual CFO & Fractional FD) and Course 3 (Tax Investigations & Disputes) with synced sidebar and progressive module blur/unlock.',
        'Upgraded AI Tutor to the Real-Classroom Orchestrator with whiteboard sync, parallel latency optimization, and background Kokoro voice warmup.',
        'Added Welcome Back / Learn Again module return flow: cross-restart resume, spoken recap, Reference mode, Weak-Area Clinic, and shuffled quiz retakes.',
        'Added native OS Exam Lockdown Mode for Windows (keyboard hook + taskbar lock) and macOS (Kiosk Presentation + Space lock), plus WebKit multi-monitor crash fix.',
        'Added native Apple SFSpeechRecognizer bridge for reliable voice dictation on Apple Silicon and Intel Macs.',
      ],
      builds: ['windows-x64', 'macos-arm64', 'macos-x64'],
    },
    {
      version: '0.1.0',
      releaseDate: '10 Nov 2026',
      status: 'previous',
      summary: 'Initial UKATI Desktop release with Tauri v2 shell, student-only login gate, desktop dashboard, and collapsible AI Tutor workspace.',
      highlights: [
        'Native Tauri v2 desktop shell for Windows 64-bit, macOS Apple Silicon, and macOS Intel.',
        'Dedicated student desktop dashboard, top bar, collapsible AI Tutor drawer, and origin-locked WebView security.',
      ],
      builds: ['windows-x64', 'macos-arm64', 'macos-x64'],
    },
  ] as readonly DesktopReleaseVersion[],
} as const

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx += 1
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}

export function detectDesktopPlatform(input: {
  userAgent?: string
  platform?: string
  architecture?: string
}): DetectedDesktopOs {
  const ua = (input.userAgent || '').toLowerCase()
  const plat = (input.platform || '').toLowerCase()
  const arch = (input.architecture || '').toLowerCase()

  // Exclude mobile browsers (iPhone/iPad/Android) from desktop auto-recommendations
  if (/iphone|ipad|ipod|android/.test(ua)) {
    return 'unknown'
  }

  if (plat.includes('win') || ua.includes('windows')) {
    return 'windows'
  }

  if (plat.includes('mac') || ua.includes('macintosh') || ua.includes('mac os x')) {
    if (arch.includes('arm') || arch.includes('aarch64') || ua.includes('arm64')) {
      return 'apple-silicon'
    }
    if (arch.includes('x86') || arch.includes('x64') || arch.includes('intel')) {
      return 'apple-intel'
    }
    return 'apple'
  }

  return 'unknown'
}

export function getRecommendedBuild(detected: DetectedDesktopOs): DesktopInstallerBuild | null {
  switch (detected) {
    case 'windows':
      return desktopAppDownload.windows.x64
    case 'apple-silicon':
    case 'apple':
      return desktopAppDownload.apple.appleSilicon
    case 'apple-intel':
      return desktopAppDownload.apple.intel
    default:
      return null
  }
}
