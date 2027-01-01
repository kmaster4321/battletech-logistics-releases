import { createId } from './ids'
import {
  MASTER_UNITS_FORMAT,
  MASTER_UNITS_FORMAT_VERSION,
  UNIT_TYPES,
  type MasterUnit,
  type UnitType
} from './types'

export interface MasterUnitImportIssue {
  index: number
  name: string
  errors: string[]
}

export interface MasterUnitImportPreview {
  ok: boolean
  fileError?: string
  valid: MasterUnit[]
  invalid: MasterUnitImportIssue[]
  countsByType: Record<string, number>
  skipped: Array<{ index: number; name: string; reason: 'existing-name' | 'duplicate-in-file' }>
  toAdd: MasterUnit[]
}

const COMMON_NUMBERS = [
  'tonnage',
  'cost',
  'armorTonnage',
  'armorPointsTotal',
  'ammoTonnage',
  'numberOfUnits',
  'bv'
] as const

const EXCLUSIVE: Record<UnitType, { numbers: string[]; strings: string[] }> = {
  mech: { numbers: ['walkMp', 'runMp', 'jumpMp'], strings: ['engine'] },
  fighter: { numbers: ['safeThrust', 'maxThrust'], strings: ['fighterType', 'engine'] },
  tank: { numbers: ['crewCount', 'cruiseMp', 'flankMp'], strings: ['motiveType'] },
  infantry: { numbers: ['walkMp', 'runMp', 'squadSize', 'totalTroopers'], strings: ['motiveType'] },
  battleArmor: { numbers: ['walkMp', 'runMp', 'squadSize', 'totalTroopers'], strings: ['motiveType'] },
  smallShip: { numbers: ['safeThrust', 'maxThrust'], strings: ['shape', 'engine'] },
  dropship: {
    numbers: [
      'mechCapacity',
      'fighterCapacity',
      'superHeavyVehicleCapacity',
      'heavyVehicleCapacity',
      'lightVehicleCapacity',
      'battleArmorCapacity',
      'infantryCapacity',
      'smallCraftCapacity',
      'cargoCapacity',
      'dropcollarUsage'
    ],
    strings: []
  },
  spaceShip: { numbers: ['dockingCollars', 'cargoCapacity', 'smallCraftCapacity', 'fighterCapacity'], strings: [] }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function importNameKey(name: string): string {
  return name.trim()
}

export function validateMasterUnit(raw: unknown, index: number): { unit?: MasterUnit; issue?: MasterUnitImportIssue } {
  const errors: string[] = []
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { issue: { index, name: `Row ${index + 1}`, errors: ['Unit must be an object.'] } }
  }
  const input = raw as Record<string, unknown>
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) errors.push('name must be a non-empty string.')
  const type = input.type
  if (typeof type !== 'string' || !UNIT_TYPES.includes(type as UnitType)) {
    errors.push(`type must be one of ${UNIT_TYPES.join(', ')}.`)
  }
  for (const field of COMMON_NUMBERS) {
    if (!isFiniteNumber(input[field])) errors.push(`${field} must be a finite number.`)
  }
  for (const field of ['weaponry', 'sourceBook', 'introduced'] as const) {
    if (typeof input[field] !== 'string') errors.push(`${field} must be a string.`)
  }
  if (!input.ammoBreakdown || typeof input.ammoBreakdown !== 'object' || Array.isArray(input.ammoBreakdown)) {
    errors.push('ammoBreakdown must be an object of ammo type names to tonnage numbers.')
  } else {
    for (const [ammoType, tons] of Object.entries(input.ammoBreakdown as Record<string, unknown>)) {
      if (!ammoType.trim() || !isFiniteNumber(tons)) errors.push(`ammoBreakdown.${ammoType || '(blank)'} must be a finite number.`)
    }
  }
  if (typeof type === 'string' && UNIT_TYPES.includes(type as UnitType)) {
    const exclusive = EXCLUSIVE[type as UnitType]
    for (const field of exclusive.numbers) {
      if (!isFiniteNumber(input[field])) errors.push(`${field} must be a finite number.`)
    }
    for (const field of exclusive.strings) {
      if (typeof input[field] !== 'string') errors.push(`${field} must be a string.`)
    }
  }
  if (errors.length > 0) return { issue: { index, name: name || `Row ${index + 1}`, errors } }

  const unit = {
    ...(input as unknown as MasterUnit),
    id: createId('unit'),
    name,
    pdfAttachments: []
  }
  return { unit }
}

export function previewMasterUnitsImport(text: string, existing: MasterUnit[]): MasterUnitImportPreview {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return emptyPreview('The file is not valid JSON.')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return emptyPreview('The file root must be an object.')
  }
  const file = parsed as Record<string, unknown>
  if (file.format !== MASTER_UNITS_FORMAT) {
    return emptyPreview(`format must be "${MASTER_UNITS_FORMAT}".`)
  }
  if (file.version !== MASTER_UNITS_FORMAT_VERSION) {
    return emptyPreview(`version must be ${MASTER_UNITS_FORMAT_VERSION}.`)
  }
  if (!Array.isArray(file.units)) return emptyPreview('units must be an array.')

  const existingNames = new Set(existing.map((unit) => importNameKey(unit.name)))
  const seenInFile = new Set<string>()
  const valid: MasterUnit[] = []
  const invalid: MasterUnitImportIssue[] = []
  const skipped: MasterUnitImportPreview['skipped'] = []
  const toAdd: MasterUnit[] = []
  const countsByType: Record<string, number> = {}

  file.units.forEach((raw, index) => {
    const result = validateMasterUnit(raw, index)
    if (result.issue) {
      invalid.push(result.issue)
      return
    }
    const unit = result.unit!
    valid.push(unit)
    const key = importNameKey(unit.name)
    if (existingNames.has(key)) {
      skipped.push({ index, name: unit.name, reason: 'existing-name' })
      return
    }
    if (seenInFile.has(key)) {
      skipped.push({ index, name: unit.name, reason: 'duplicate-in-file' })
      return
    }
    seenInFile.add(key)
    toAdd.push(unit)
    countsByType[unit.type] = (countsByType[unit.type] || 0) + 1
  })

  return { ok: toAdd.length > 0, valid, invalid, countsByType, skipped, toAdd }
}

export function applyMasterUnitsImport(existing: MasterUnit[], incoming: MasterUnit[]): MasterUnit[] {
  const names = new Set(existing.map((unit) => importNameKey(unit.name)))
  const next = [...existing]
  for (const unit of incoming) {
    const key = importNameKey(unit.name)
    if (names.has(key)) continue
    names.add(key)
    next.push(unit)
  }
  return next
}

export function importResultSummary(added: number, skipped: number): string {
  return `Added ${added}, skipped ${skipped} with existing names`
}

export function buildMasterUnitsExport(units: MasterUnit[]): string {
  return JSON.stringify(
    {
      format: MASTER_UNITS_FORMAT,
      version: MASTER_UNITS_FORMAT_VERSION,
      units
    },
    null,
    2
  )
}

function emptyPreview(fileError: string): MasterUnitImportPreview {
  return { ok: false, fileError, valid: [], invalid: [], countsByType: {}, skipped: [], toAdd: [] }
}
