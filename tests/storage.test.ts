import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { migrateDatabase } from '../src/shared/migrations'
import { createSeededDatabase } from '../src/shared/sampleData'
import { loadDatabase, restoreBackup, saveDatabase } from '../src/shared/storage'
import { parseCampaignExport } from '../src/shared/validation'
import { CAMPAIGN_EXPORT_FORMAT } from '../src/shared/types'

const dirs: string[] = []

function tempRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btlog-'))
  dirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of dirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('migrations and atomic save', () => {
  it('migrates schema 0 data to the current version', () => {
    const migrated = migrateDatabase({
      masterUnits: [{ id: 'u1', name: 'Old', type: 'mech', tonnage: 20, cost: 1, bv: 1 }],
      campaigns: []
    })
    expect(migrated.schemaVersion).toBe(2)
    expect(migrated.masterUnits).toHaveLength(1)
  })

  it('writes atomically and keeps a rolling backup of previous real data', () => {
    const root = tempRoot()
    const first = createSeededDatabase()
    expect(saveDatabase(root, first, { skipBackup: true }).ok).toBe(true)
    const dataFile = path.join(root, 'database.json')
    expect(fs.existsSync(dataFile)).toBe(true)
    expect(fs.readdirSync(root).some((name) => name.endsWith('.tmp'))).toBe(false)

    const second = { ...first, campaigns: [{ id: 'c1', name: 'Alpha', forces: [], supplies: [], manualLocations: [], locationAttachments: {} }] }
    expect(saveDatabase(root, second).ok).toBe(true)
    const backups = fs.readdirSync(path.join(root, 'backups')).filter((n) => n.endsWith('.json'))
    expect(backups.length).toBeGreaterThan(0)

    const loaded = loadDatabase(root)
    expect(loaded.ok).toBe(true)
    if (loaded.ok) expect(loaded.data.campaigns[0].name).toBe('Alpha')
  })

  it('refuses to overwrite real data with an empty database', () => {
    const root = tempRoot()
    const seeded = createSeededDatabase()
    saveDatabase(root, seeded, { skipBackup: true })
    const result = saveDatabase(root, {
      schemaVersion: 2,
      seeded: false,
      masterUnits: [],
      campaigns: [],
      settings: { ...seeded.settings }
    })
    expect(result.ok).toBe(false)
    const loaded = loadDatabase(root)
    expect(loaded.ok && loaded.data.masterUnits.length).toBeGreaterThan(0)
  })

  it('returns a recovery result when the primary file is corrupt, then restores a backup', () => {
    const root = tempRoot()
    const seeded = createSeededDatabase()
    saveDatabase(root, seeded, { skipBackup: true })
    saveDatabase(root, { ...seeded, campaigns: [{ id: 'c1', name: 'Keep', forces: [], supplies: [], manualLocations: [], locationAttachments: {} }] })
    fs.writeFileSync(path.join(root, 'database.json'), '{not json', 'utf8')
    const failed = loadDatabase(root)
    expect(failed.ok).toBe(false)
    const restored = restoreBackup(root)
    expect(restored.ok).toBe(true)
  })
})

describe('import validation', () => {
  it('accepts a documented campaign export', () => {
    const parsed = parseCampaignExport(
      JSON.stringify({
        format: CAMPAIGN_EXPORT_FORMAT,
        formatVersion: 1,
        exportedAt: '2027-01-01T00:00:00.000Z',
        campaign: {
          id: 'c1',
          name: 'Imported',
          forces: [],
          supplies: [],
          manualLocations: [],
          locationAttachments: {}
        },
        attachments: {}
      })
    )
    expect(parsed.campaign.name).toBe('Imported')
  })

  it('rejects invalid JSON and the wrong format with clear errors', () => {
    expect(() => parseCampaignExport('nope')).toThrow(/not valid JSON/)
    expect(() => parseCampaignExport(JSON.stringify({ format: 'other', formatVersion: 1, campaign: {} }))).toThrow(
      /not a Battletech Logistics campaign export/
    )
  })
})
