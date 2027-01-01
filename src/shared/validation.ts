import {
  CAMPAIGN_EXPORT_FORMAT,
  CAMPAIGN_EXPORT_VERSION,
  SUPPLY_CATEGORIES,
  UNIT_TYPES,
  type Campaign,
  type CampaignExportFile,
  type CampaignUnit,
  type Force,
  type MasterUnit,
  type Supply
} from './types'

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string') throw new ValidationError(`${label} must be a string.`)
  return value
}

function requireNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`${label} must be a finite number.`)
  }
  return value
}

export function validateMasterUnit(value: unknown, path = 'unit'): MasterUnit {
  if (!isObject(value)) throw new ValidationError(`${path} must be an object.`)
  requireString(value.id, `${path}.id`)
  requireString(value.name, `${path}.name`)
  if (!UNIT_TYPES.includes(value.type as (typeof UNIT_TYPES)[number])) {
    throw new ValidationError(`${path}.type is not a recognized unit type.`)
  }
  requireNumber(value.tonnage, `${path}.tonnage`)
  requireNumber(value.cost, `${path}.cost`)
  requireNumber(value.bv, `${path}.bv`)
  return value as unknown as MasterUnit
}

export function validateCampaignUnit(value: unknown, path = 'unit'): CampaignUnit {
  const unit = validateMasterUnit(value, path) as CampaignUnit
  if (!isObject(value)) throw new ValidationError(`${path} must be an object.`)
  if (typeof value.storageLocation !== 'string') {
    throw new ValidationError(`${path}.storageLocation must be a string.`)
  }
  return unit
}

export function validateForce(value: unknown, path = 'force'): Force {
  if (!isObject(value)) throw new ValidationError(`${path} must be an object.`)
  requireString(value.id, `${path}.id`)
  requireString(value.name, `${path}.name`)
  if (!Array.isArray(value.units)) throw new ValidationError(`${path}.units must be an array.`)
  value.units.forEach((unit, i) => validateCampaignUnit(unit, `${path}.units[${i}]`))
  return value as unknown as Force
}

export function validateSupply(value: unknown, path = 'supply'): Supply {
  if (!isObject(value)) throw new ValidationError(`${path} must be an object.`)
  requireString(value.id, `${path}.id`)
  requireString(value.name, `${path}.name`)
  if (!SUPPLY_CATEGORIES.includes(value.category as (typeof SUPPLY_CATEGORIES)[number])) {
    throw new ValidationError(`${path}.category is not a recognized supply category.`)
  }
  requireNumber(value.tonnage, `${path}.tonnage`)
  requireString(value.location, `${path}.location`)
  return value as unknown as Supply
}

export function validateCampaign(value: unknown, path = 'campaign'): Campaign {
  if (!isObject(value)) throw new ValidationError(`${path} must be an object.`)
  requireString(value.id, `${path}.id`)
  requireString(value.name, `${path}.name`)
  if (!Array.isArray(value.forces)) throw new ValidationError(`${path}.forces must be an array.`)
  if (!Array.isArray(value.supplies)) throw new ValidationError(`${path}.supplies must be an array.`)
  value.forces.forEach((force, i) => validateForce(force, `${path}.forces[${i}]`))
  value.supplies.forEach((supply, i) => validateSupply(supply, `${path}.supplies[${i}]`))
  if (value.manualLocations !== undefined && !Array.isArray(value.manualLocations)) {
    throw new ValidationError(`${path}.manualLocations must be an array.`)
  }
  return {
    ...(value as unknown as Campaign),
    manualLocations: Array.isArray(value.manualLocations) ? (value.manualLocations as string[]) : [],
    locationAttachments: isObject(value.locationAttachments)
      ? (value.locationAttachments as Campaign['locationAttachments'])
      : {}
  }
}

export function parseCampaignExport(rawText: string): CampaignExportFile {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    throw new ValidationError('The selected file is not valid JSON.')
  }
  if (!isObject(parsed)) throw new ValidationError('Campaign export must be a JSON object.')
  if (parsed.format !== CAMPAIGN_EXPORT_FORMAT) {
    throw new ValidationError('This file is not a Battletech Logistics campaign export.')
  }
  if (parsed.formatVersion !== CAMPAIGN_EXPORT_VERSION) {
    throw new ValidationError(
      `Unsupported campaign export version (${String(parsed.formatVersion)}). This app reads version ${CAMPAIGN_EXPORT_VERSION}.`
    )
  }
  const campaign = validateCampaign(parsed.campaign)
  const attachments = isObject(parsed.attachments)
    ? (parsed.attachments as CampaignExportFile['attachments'])
    : {}
  for (const [id, att] of Object.entries(attachments)) {
    if (!isObject(att) || typeof att.filename !== 'string' || typeof att.base64 !== 'string') {
      throw new ValidationError(`Attachment ${id} is missing filename or base64 data.`)
    }
  }
  return {
    format: CAMPAIGN_EXPORT_FORMAT,
    formatVersion: CAMPAIGN_EXPORT_VERSION,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    campaign,
    attachments
  }
}

export function assertSafeToSave(next: unknown, previous: unknown): void {
  if (!isObject(next)) throw new ValidationError('Refusing to save: data is not an object.')
  const nextUnits = Array.isArray(next.masterUnits) ? next.masterUnits.length : 0
  const nextCampaigns = Array.isArray(next.campaigns) ? next.campaigns.length : 0
  if (!isObject(previous)) return
  const prevUnits = Array.isArray(previous.masterUnits) ? previous.masterUnits.length : 0
  const prevCampaigns = Array.isArray(previous.campaigns) ? previous.campaigns.length : 0
  const previousHadRealData = prevUnits > 0 || prevCampaigns > 0 || previous.seeded === true
  const nextIsEmpty = nextUnits === 0 && nextCampaigns === 0 && next.seeded !== true
  if (previousHadRealData && nextIsEmpty) {
    throw new ValidationError('Refusing to overwrite existing data with an empty database.')
  }
}
