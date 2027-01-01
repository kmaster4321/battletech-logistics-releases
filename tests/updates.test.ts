import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/shared/settings'
import { formatReleaseNotes, isNewerVersion } from '../src/shared/updates'

describe('update helpers', () => {
  it('compares versions and defaults automatic downloads on', () => {
    expect(isNewerVersion('1.1.1', '1.1.0')).toBe(true)
    expect(isNewerVersion('1.1.0', '1.1.0')).toBe(false)
    expect(isNewerVersion('1.0.9', '1.1.0')).toBe(false)
    expect(DEFAULT_SETTINGS.autoDownloadUpdates).toBe(true)
    expect(normalizeSettings({}).autoDownloadUpdates).toBe(true)
    expect(normalizeSettings({ autoDownloadUpdates: false }).autoDownloadUpdates).toBe(false)
  })

  it('formats release notes from text, html, and changelog entries', () => {
    expect(formatReleaseNotes('Fixes ammo display')).toBe('Fixes ammo display')
    expect(formatReleaseNotes('<p>Search by type</p>')).toBe('Search by type')
    expect(formatReleaseNotes([{ note: 'Self updates' }, { note: '<b>Portable notice</b>' }])).toBe('Self updates\n\nPortable notice')
  })
})
