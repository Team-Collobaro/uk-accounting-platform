import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DESKTOP_APP_VERSION,
  desktopAppDownload,
  detectDesktopPlatform,
  formatBytes,
  getRecommendedBuild,
} from './desktopAppDownload'

describe('desktopAppDownload metadata', () => {
  it('exposes consistent versioned Windows and Apple macOS builds with verified files on disk', () => {
    expect(desktopAppDownload.version).toBe(DESKTOP_APP_VERSION)
    expect(desktopAppDownload.allBuilds).toHaveLength(3)

    const ids = desktopAppDownload.allBuilds.map((b) => b.id)
    expect(ids).toEqual(['windows-x64', 'macos-arm64', 'macos-x64'])

    const downloadsDir = path.resolve(process.cwd(), 'public', 'downloads')
    for (const build of desktopAppDownload.allBuilds) {
      expect(build.version).toBe(DESKTOP_APP_VERSION)
      expect(build.fileName).toContain(DESKTOP_APP_VERSION)
      expect(build.url).toBe(`/downloads/${build.fileName}`)
      expect(build.installSteps.length).toBeGreaterThanOrEqual(3)
      expect(build.sizeBytes).toBeGreaterThan(100_000)
      expect(build.sha256).toMatch(/^[a-f0-9]{64}$/)

      const filePath = path.join(downloadsDir, build.fileName)
      expect(fs.existsSync(filePath)).toBe(true)
      const bytes = fs.readFileSync(filePath)
      expect(bytes.length).toBe(build.sizeBytes)
      const actualSha = createHash('sha256').update(bytes).digest('hex')
      expect(actualSha).toBe(build.sha256)
    }
  })

  it('tracks version-wise history with latest version first', () => {
    expect(desktopAppDownload.versions.length).toBeGreaterThanOrEqual(2)
    expect(desktopAppDownload.versions[0].version).toBe(DESKTOP_APP_VERSION)
    expect(desktopAppDownload.versions[0].status).toBe('latest')
    expect(desktopAppDownload.versions[0].builds).toContain('windows-x64')
    expect(desktopAppDownload.versions[0].builds).toContain('macos-arm64')
    expect(desktopAppDownload.versions[0].builds).toContain('macos-x64')
  })
})

describe('detectDesktopPlatform', () => {
  it('detects Windows desktops', () => {
    expect(
      detectDesktopPlatform({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        platform: 'Win32',
      }),
    ).toBe('windows')
  })

  it('detects Apple Silicon and Intel macOS when architecture hints exist', () => {
    expect(
      detectDesktopPlatform({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'macOS',
        architecture: 'arm',
      }),
    ).toBe('apple-silicon')

    expect(
      detectDesktopPlatform({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'macOS',
        architecture: 'x86',
      }),
    ).toBe('apple-intel')
  })

  it('falls back to generic apple on macOS without high-entropy architecture', () => {
    expect(
      detectDesktopPlatform({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
        platform: 'MacIntel',
      }),
    ).toBe('apple')
  })

  it('returns unknown for mobile devices and unsupported platforms', () => {
    expect(
      detectDesktopPlatform({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        platform: 'iPhone',
      }),
    ).toBe('unknown')

    expect(
      detectDesktopPlatform({
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)',
        platform: 'Linux armv8l',
      }),
    ).toBe('unknown')
  })
})

describe('getRecommendedBuild & formatBytes', () => {
  it('maps detected OS to the right installer build', () => {
    expect(getRecommendedBuild('windows')?.id).toBe('windows-x64')
    expect(getRecommendedBuild('apple-silicon')?.id).toBe('macos-arm64')
    expect(getRecommendedBuild('apple')?.id).toBe('macos-arm64')
    expect(getRecommendedBuild('apple-intel')?.id).toBe('macos-x64')
    expect(getRecommendedBuild('unknown')).toBeNull()
  })

  it('formats byte sizes cleanly', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(4_100_000)).toBe('3.9 MB')
  })
})
