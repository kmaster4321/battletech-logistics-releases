import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import { defaultExtraAmmoBreakdown, migrateExtraAmmoRows } from '../src/shared/ammo'
import { createEmptySupply } from '../src/shared/defaults'
import { applyMasterUnitsImport, importResultSummary, previewMasterUnitsImport } from '../src/shared/masterUnitsFile'
import { migrateDatabase } from '../src/shared/migrations'
import { parseQuotesFile, pickLaunchQuote } from '../src/shared/quotes'
import { ensureQuotesFile, loadLaunchQuote, restoreDefaultQuotes } from '../src/shared/quotesFile'
import { createSampleMasterUnits } from '../src/shared/sampleData'
import { isUneditedShippedSample, removeUneditedShippedSamples } from '../src/shared/sampleMatch'
import { colorSchemeOptions } from '../src/shared/themes'
import { formatUnitTonnage } from '../src/shared/weightClass'
import type { MasterUnit } from '../src/shared/types'

const dirs: string[] = []
function tempRoot(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'btlog12-'))
  dirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('quotes file', () => {
  it('seeds quotes.txt and ignores blanks and comments', () => {
    const root = tempRoot()
    const file = ensureQuotesFile(root)
    expect(fs.existsSync(file)).toBe(true)
    expect(parseQuotesFile('# note\n\nKeep this\n')).toEqual(['Keep this'])
    fs.writeFileSync(file, '# only comments\n\n', 'utf8')
    expect(loadLaunchQuote(root, () => 0)).toBe(pickLaunchQuote(() => 0))
  })

  it('backs up the quotes file before restoring defaults', () => {
    const root = tempRoot()
    ensureQuotesFile(root)
    fs.writeFileSync(path.join(root, 'quotes.txt'), 'Custom quote\n', 'utf8')
    restoreDefaultQuotes(root)
    expect(fs.readdirSync(root).some((name) => name.startsWith('quotes-backup-'))).toBe(true)
    expect(fs.readFileSync(path.join(root, 'quotes.txt'), 'utf8')).toContain('Atlas')
  })
})

describe('extra ammo rows', () => {
  it('defaults new extra ammo to AC, LRM, and SRM rows', () => {
    expect(createEmptySupply('extraAmmo').ammoBreakdown).toEqual(defaultExtraAmmoBreakdown())
  })

  it('keeps non-zero and custom rows and drops empty old known rows', () => {
    const migrated = migrateExtraAmmoRows({ 'AC/5': 2, 'AC/2': 0, 'House Blend': 0, 'AC/20': 1 })
    expect(migrated['AC/5']).toBe(2)
    expect(migrated['AC/20']).toBe(1)
    expect(migrated['House Blend']).toBe(0)
    expect(migrated['AC/2']).toBeUndefined()
  })

  it('keeps custom ammo on one supply only', () => {
    const first = createEmptySupply('extraAmmo')
    const second = createEmptySupply('extraAmmo')
    first.ammoBreakdown = { ...(first.ammoBreakdown || {}), 'Lance Special': 1 }
    expect(second.ammoBreakdown?.['Lance Special']).toBeUndefined()
  })
})

describe('weight class labels', () => {
  it('adds a class only when the unit has one', () => {
    expect(formatUnitTonnage('mech', 20)).toBe('20 (Light)')
    expect(formatUnitTonnage('mech', 37)).toBe('37')
    expect(formatUnitTonnage('fighter', 45)).toBe('45 (Light)')
    expect(formatUnitTonnage('fighter', 75)).toBe('75 (Heavy)')
    expect(formatUnitTonnage('tank', 70)).toBe('70 (Heavy)')
    expect(formatUnitTonnage('infantry', 3)).toBe('3')
    expect(formatUnitTonnage('dropship', 1900)).toBe('1900')
  })
})

describe('sample removal migration', () => {
  it('removes unedited samples and keeps edited samples and campaign copies', () => {
    const samples = createSampleMasterUnits()
    const edited = { ...samples[0], name: 'My Wasp' }
    const untouched = samples[1]
    const migrated = migrateDatabase({
      schemaVersion: 2,
      seeded: true,
      masterUnits: [edited, untouched],
      campaigns: [{
        id: 'c1',
        name: 'Keep',
        forces: [{ id: 'f1', name: 'Lance', pdfAttachments: [], units: [{ ...samples[1], storageLocation: 'Unknown' }] }],
        supplies: [{ id: 's1', category: 'extraAmmo', name: 'Extra Ammo', description: '', tonnage: 2, location: 'Unknown', ammoBreakdown: { 'AC/5': 2, 'LRM-10': 0 } }],
        manualLocations: [],
        locationAttachments: {}
      }],
      settings: {}
    })
    expect(migrated.schemaVersion).toBe(3)
    expect(migrated.masterUnits.map((unit) => unit.name)).toEqual(['My Wasp'])
    expect(migrated.campaigns[0].forces[0].units).toHaveLength(1)
    expect(migrated.campaigns[0].supplies.find((supply) => supply.category === 'extraAmmo')?.ammoBreakdown?.['AC/5']).toBe(2)
    expect(isUneditedShippedSample(untouched)).toBe(true)
    expect(removeUneditedShippedSamples([edited, untouched])).toHaveLength(1)
  })
})

describe('master unit import', () => {
  const mech = {
    type: 'mech',
    name: 'Import Wasp',
    tonnage: 20,
    cost: 1,
    armorTonnage: 1,
    armorPointsTotal: 1,
    ammoTonnage: 0,
    ammoBreakdown: {},
    weaponry: '',
    numberOfUnits: 1,
    bv: 1,
    sourceBook: '',
    introduced: '',
    walkMp: 6,
    runMp: 9,
    jumpMp: 6,
    engine: '120'
  }

  it('skips exact existing names, keeps different case, trims whitespace, and skips in-file duplicates', () => {
    const existing = [
      { ...mech, id: 'keep', name: 'Other Mech' },
      { ...mech, id: 'atlas', name: 'Atlas' }
    ] as MasterUnit[]
    const preview = previewMasterUnitsImport(JSON.stringify({
      format: 'battletech-logistics-master-units',
      version: 1,
      units: [
        { ...mech, name: 'Atlas' },
        { ...mech, name: 'atlas' },
        { ...mech, name: '  Atlas  ' },
        { ...mech, name: 'New Wasp' },
        { ...mech, name: 'New Wasp' },
        { type: 'mech', name: '' }
      ]
    }), existing)
    expect(preview.invalid).toHaveLength(1)
    expect(preview.skipped.map((item) => item.name)).toEqual(['Atlas', 'Atlas', 'New Wasp'])
    expect(preview.toAdd.map((unit) => unit.name)).toEqual(['atlas', 'New Wasp'])
    const imported = applyMasterUnitsImport(existing, preview.toAdd)
    expect(imported.map((unit) => unit.name)).toEqual(['Other Mech', 'Atlas', 'atlas', 'New Wasp'])
    expect(imported.find((unit) => unit.id === 'atlas')?.name).toBe('Atlas')
  })

  it('reports a completed import in past tense', () => {
    expect(importResultSummary(302, 0)).toBe('Added 302, skipped 0 with existing names')
    expect(importResultSummary(0, 302)).toBe('Added 0, skipped 302 with existing names')
    const dialog = fs.readFileSync(path.join(__dirname, '../src/renderer/src/components/MasterUnitsImportDialog.tsx'), 'utf8')
    expect(dialog).toContain('importResultSummary(preview.toAdd.length, preview.skipped.length)')
  })
})

describe('theme list', () => {
  it('lists Default first and the clan schemes alphabetically', () => {
    expect(colorSchemeOptions().map((scheme) => scheme.label)).toEqual([
      'Default',
      'Diamond Shark',
      'Ghost Bear',
      'Jade Falcon',
      'Nova Cat',
      'Seafox',
      'Widowmaker',
      'Wolf'
    ])
  })
})
