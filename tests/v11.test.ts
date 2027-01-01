import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { migrateAmmoBreakdown } from '../src/shared/ammo'
import { renameLocationReferences } from '../src/shared/locations'
import { migrateDatabase } from '../src/shared/migrations'
import { clampAutoSaveInterval, DEFAULT_SETTINGS, normalizeSettings } from '../src/shared/settings'
import { loadDatabase, loadSettings, saveSettings } from '../src/shared/storage'
import {
  DEFAULT_ARMOR_DESCRIPTION,
  DEFAULT_RATIONS_DESCRIPTION,
  DEFAULT_RAW_MATERIALS_DESCRIPTION,
  ensureCampaignSupplies
} from '../src/shared/supplies'
import type { Campaign } from '../src/shared/types'

const dirs: string[] = []
function tempRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btlog11-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function v1Database() {
  return {
    schemaVersion: 1,
    seeded: true,
    masterUnits: [{ id: 'u1', name: 'Atlas', type: 'mech', tonnage: 100, cost: 1, bv: 1, numberOfUnits: 1, pdfAttachments: [], ammoBreakdown: {} }],
    campaigns: [
      {
        id: 'c1',
        name: 'Old Campaign',
        manualLocations: ['Field Depot'],
        locationAttachments: { 'Field Depot': [{ id: 'a1', filename: 'map.pdf', storedName: 'map.pdf' }] },
        supplies: [
          {
            id: 's-ammo',
            category: 'extraAmmo',
            name: 'Spare bins',
            description: 'legacy',
            tonnage: 3,
            location: 'Field Depot',
            ammoBreakdown: { AC20: 2, MysteryShell: 1 }
          },
          {
            id: 's-keep',
            category: 'incidental',
            name: 'Keepsake',
            description: 'do not drop',
            tonnage: 0.1,
            location: 'Unknown'
          }
        ],
        forces: [
          {
            id: 'f1',
            name: 'Alpha',
            pdfAttachments: [],
            units: [
              {
                id: 'cu1',
                type: 'mech',
                name: 'Atlas',
                tonnage: 100,
                cost: 1,
                bv: 1,
                numberOfUnits: 1,
                storageLocation: 'Field Depot',
                pdfAttachments: [],
                ammoBreakdown: {}
              }
            ]
          }
        ]
      }
    ]
  }
}

describe('1.0.0 migration', () => {
  it('migrates schema 1 data, keeps user records, and adds default supply sections', () => {
    const migrated = migrateDatabase(v1Database())
    expect(migrated.schemaVersion).toBe(3)
    expect(migrated.masterUnits[0].name).toBe('Atlas')
    const campaign = migrated.campaigns[0]
    expect(campaign.forces[0].units[0].storageLocation).toBe('Field Depot')
    expect(campaign.supplies.some((s) => s.name === 'Keepsake')).toBe(true)
    expect(campaign.supplies.some((s) => s.description === DEFAULT_RATIONS_DESCRIPTION)).toBe(true)
    expect(campaign.supplies.some((s) => s.description === DEFAULT_ARMOR_DESCRIPTION)).toBe(true)
    expect(campaign.supplies.some((s) => s.description === DEFAULT_RAW_MATERIALS_DESCRIPTION)).toBe(true)
    const ammo = campaign.supplies.find((s) => s.id === 's-ammo')!
    expect(ammo.ammoBreakdown?.['AC/20']).toBe(2)
    expect(ammo.ammoBreakdown?.MysteryShell).toBe(1)
    expect(ammo.tonnage).toBe(3)
  })

  it('backs up schema 1 data before writing the migrated database', () => {
    const root = tempRoot()
    fs.mkdirSync(path.join(root, 'backups'), { recursive: true })
    fs.writeFileSync(path.join(root, 'database.json'), JSON.stringify(v1Database(), null, 2))
    const loaded = loadDatabase(root)
    expect(loaded.ok).toBe(true)
    const backups = fs.readdirSync(path.join(root, 'backups')).filter((name) => name.endsWith('.json'))
    expect(backups.length).toBeGreaterThan(0)
    const backup = JSON.parse(fs.readFileSync(path.join(root, 'backups', backups[0]), 'utf8'))
    expect(backup.schemaVersion).toBe(1)
    expect(backup.campaigns[0].name).toBe('Old Campaign')
    const current = JSON.parse(fs.readFileSync(path.join(root, 'database.json'), 'utf8'))
    expect(current.schemaVersion).toBe(3)
    expect(current.campaigns[0].forces[0].units).toHaveLength(1)
  })
})

describe('location rename cascade', () => {
  it('updates units, supplies, attachments, and the manual location list', () => {
    const campaign = v1Database().campaigns[0] as unknown as Campaign
    const next = renameLocationReferences(campaign, 'Field Depot', 'North Depot')
    expect(next.manualLocations).toEqual(['North Depot'])
    expect(next.forces[0].units[0].storageLocation).toBe('North Depot')
    expect(next.supplies[0].location).toBe('North Depot')
    expect(next.locationAttachments['North Depot'][0].filename).toBe('map.pdf')
    expect(next.locationAttachments['Field Depot']).toBeUndefined()
  })
})

describe('default supplies and ammo migration', () => {
  it('adds the standard sections without removing existing supplies', () => {
    const campaign = ensureCampaignSupplies({
      id: 'c',
      name: 'N',
      forces: [],
      supplies: [{ id: 'x', category: 'incidental', name: 'Flag', description: 'keep', tonnage: 0, location: 'Unknown' }],
      manualLocations: [],
      locationAttachments: {}
    })
    expect(campaign.supplies.some((s) => s.name === 'Flag')).toBe(true)
    expect(campaign.supplies.filter((s) => s.category === 'rations')).toHaveLength(1)
  })

  it('maps legacy ammo names and keeps unknown types', () => {
    expect(migrateAmmoBreakdown({ AC20: 2, LRM: 1, Weird: 4 })).toEqual({ 'AC/20': 2, LRM: 1, Weird: 4 })
  })
})

describe('settings persistence and autosave interval', () => {
  it('clamps the autosave interval to 1-60 minutes', () => {
    expect(clampAutoSaveInterval(0)).toBe(1)
    expect(clampAutoSaveInterval(90)).toBe(60)
    expect(clampAutoSaveInterval(5)).toBe(5)
  })

  it('persists settings in the app-data folder', () => {
    const root = tempRoot()
    saveSettings(root, { ...DEFAULT_SETTINGS, autoSaveIntervalMinutes: 7, masterListVisible: false, collapsedPanels: {} })
    const loaded = loadSettings(root)
    expect(loaded.autoSaveIntervalMinutes).toBe(7)
    expect(loaded.masterListVisible).toBe(false)
    expect(normalizeSettings({}).masterListVisible).toBe(true)
    expect(normalizeSettings({}).autoDownloadUpdates).toBe(true)
  })
})
