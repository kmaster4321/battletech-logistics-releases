import { migrateExtraAmmoRows, sumAmmoTonnage } from './ammo'
import { SCHEMA_VERSION, type AppDatabase, type Campaign, type CampaignUnit, type MasterUnit } from './types'
import { createEmptyDatabase } from './sampleData'
import { removeUneditedShippedSamples } from './sampleMatch'
import { normalizeSettings } from './settings'
import { ensureCampaignSupplies } from './supplies'

export class MigrationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MigrationError'
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new MigrationError('Database root must be an object.')
  }
  return value as Record<string, unknown>
}

function migrateFrom0(raw: Record<string, unknown>): Record<string, unknown> {
  return {
    schemaVersion: 1,
    seeded: Boolean(raw.seeded) || Array.isArray(raw.masterUnits),
    masterUnits: Array.isArray(raw.masterUnits) ? raw.masterUnits : [],
    campaigns: Array.isArray(raw.campaigns) ? raw.campaigns : []
  }
}

function migrateFrom1(raw: Record<string, unknown>): Record<string, unknown> {
  const campaigns = Array.isArray(raw.campaigns) ? (raw.campaigns as Campaign[]) : []
  return {
    ...raw,
    schemaVersion: 2,
    settings: normalizeSettings(raw.settings),
    campaigns: campaigns.map((campaign) => ensureCampaignSupplies(normalizeCampaignUnits(campaign)))
  }
}

function migrateFrom2(raw: Record<string, unknown>): Record<string, unknown> {
  const masterUnits = Array.isArray(raw.masterUnits) ? (raw.masterUnits as MasterUnit[]) : []
  const campaigns = Array.isArray(raw.campaigns) ? (raw.campaigns as Campaign[]) : []
  return {
    ...raw,
    schemaVersion: 3,
    masterUnits: removeUneditedShippedSamples(masterUnits),
    campaigns: campaigns.map((campaign) => ({
      ...campaign,
      supplies: (campaign.supplies || []).map((supply) => {
        if (supply.category !== 'extraAmmo') return supply
        const ammoBreakdown = migrateExtraAmmoRows(supply.ammoBreakdown)
        return { ...supply, ammoBreakdown, tonnage: sumAmmoTonnage(ammoBreakdown) }
      })
    }))
  }
}

const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  0: migrateFrom0,
  1: migrateFrom1,
  2: migrateFrom2
}

export function migrateDatabase(raw: unknown): AppDatabase {
  const record = asRecord(raw)
  let version = typeof record.schemaVersion === 'number' ? record.schemaVersion : 0
  if (!Number.isInteger(version) || version < 0) {
    throw new MigrationError('schemaVersion must be a non-negative integer.')
  }
  if (version > SCHEMA_VERSION) {
    throw new MigrationError(
      `This data was saved by a newer version of Battletech Logistics (schema ${version}). Update the app to open it.`
    )
  }

  let current = { ...record }
  while (version < SCHEMA_VERSION) {
    const migrate = MIGRATIONS[version]
    if (!migrate) {
      throw new MigrationError(`No migration path from schema version ${version}.`)
    }
    current = migrate(current)
    const nextVersion = typeof current.schemaVersion === 'number' ? current.schemaVersion : version + 1
    if (nextVersion <= version) {
      throw new MigrationError(`Migration from schema ${version} did not advance the version.`)
    }
    version = nextVersion
  }

  return normalizeDatabase(current)
}

function normalizeDatabase(raw: Record<string, unknown>): AppDatabase {
  const empty = createEmptyDatabase()
  const masterUnits = Array.isArray(raw.masterUnits) ? (raw.masterUnits as MasterUnit[]) : []
  const campaigns = Array.isArray(raw.campaigns) ? (raw.campaigns as Campaign[]) : []
  return {
    schemaVersion: SCHEMA_VERSION,
    seeded: Boolean(raw.seeded),
    masterUnits,
    campaigns: campaigns.map((campaign) => ensureCampaignSupplies(normalizeCampaign(campaign))),
    settings: normalizeSettings(raw.settings),
    ...(masterUnits.length || campaigns.length ? {} : { masterUnits: empty.masterUnits })
  }
}

function normalizeCampaign(campaign: Campaign): Campaign {
  return normalizeCampaignUnits({
    id: campaign.id,
    name: campaign.name || 'Untitled Campaign',
    forces: Array.isArray(campaign.forces) ? campaign.forces : [],
    supplies: Array.isArray(campaign.supplies) ? campaign.supplies : [],
    manualLocations: Array.isArray(campaign.manualLocations) ? campaign.manualLocations : [],
    locationAttachments:
      campaign.locationAttachments && typeof campaign.locationAttachments === 'object'
        ? campaign.locationAttachments
        : {}
  })
}

function normalizeCampaignUnits(campaign: Campaign): Campaign {
  return {
    ...campaign,
    forces: (campaign.forces || []).map((force) => ({
      ...force,
      units: (force.units || []).map(normalizeCampaignUnit),
      pdfAttachments: force.pdfAttachments || []
    }))
  }
}

function normalizeCampaignUnit(unit: CampaignUnit): CampaignUnit {
  return {
    ...unit,
    modelName: unit.modelName || unit.name,
    nickname: unit.nickname || '',
    numberOfUnits: unit.numberOfUnits > 0 ? unit.numberOfUnits : 1,
    storageLocation: unit.storageLocation || 'Unknown',
    pdfAttachments: unit.pdfAttachments || [],
    ammoBreakdown: unit.ammoBreakdown || {}
  }
}

export function looksLikeRealData(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false
  const record = raw as Record<string, unknown>
  const units = Array.isArray(record.masterUnits) ? record.masterUnits.length : 0
  const campaigns = Array.isArray(record.campaigns) ? record.campaigns.length : 0
  return units > 0 || campaigns > 0 || record.seeded === true
}

export function needsMigration(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object') return false
  const version = (raw as Record<string, unknown>).schemaVersion
  return typeof version !== 'number' || version < SCHEMA_VERSION
}
