import { UNKNOWN_LOCATION, type Campaign, type CampaignUnit, type UnitType } from './types'

export function isLocationShip(unit: CampaignUnit): boolean {
  return unit.type === 'dropship' || unit.type === 'spaceShip'
}

export function campaignShips(campaign: Campaign): CampaignUnit[] {
  const ships: CampaignUnit[] = []
  for (const force of campaign.forces) {
    for (const unit of force.units) {
      if (isLocationShip(unit)) ships.push(unit)
    }
  }
  return ships
}

export function shipDisplayName(unit: CampaignUnit): string {
  return (unit.nickname || '').trim() || unit.name
}

export function shipLocationLabel(unit: CampaignUnit, ships: CampaignUnit[]): string {
  const label = shipDisplayName(unit)
  const sameName = ships.filter((s) => shipDisplayName(s) === label)
  if (sameName.length > 1) {
    return `${label} [${unit.id.slice(-4)}]`
  }
  return label || `Unnamed ${unit.type === 'dropship' ? 'Dropship' : 'Space Ship'}`
}

export function locationOptionsForUnit(campaign: Campaign, unitType: UnitType): string[] {
  const ships = campaignShips(campaign)
  const dropships = ships.filter((s) => s.type === 'dropship').map((s) => shipLocationLabel(s, ships))
  const spaceShips = ships.filter((s) => s.type === 'spaceShip').map((s) => shipLocationLabel(s, ships))
  const manual = [...campaign.manualLocations]

  let shipOptions: string[] = []
  if (unitType === 'mech' || unitType === 'tank' || unitType === 'battleArmor' || unitType === 'infantry') {
    shipOptions = [...spaceShips, ...dropships]
  } else if (unitType === 'fighter' || unitType === 'smallShip') {
    shipOptions = [...dropships, ...spaceShips]
  } else if (unitType === 'dropship') {
    shipOptions = [...spaceShips]
  } else if (unitType === 'spaceShip') {
    shipOptions = []
  }

  const options = [UNKNOWN_LOCATION, ...shipOptions, ...manual]
  return uniquePreserve(options)
}

export function allCampaignLocations(campaign: Campaign): string[] {
  const ships = campaignShips(campaign)
  const shipNames = ships.map((s) => shipLocationLabel(s, ships))
  return uniquePreserve([UNKNOWN_LOCATION, ...shipNames, ...campaign.manualLocations])
}

export function resolveShipLocationName(campaign: Campaign, unit: CampaignUnit): string {
  const ships = campaignShips(campaign)
  return shipLocationLabel(unit, ships)
}

/** When a location ship is removed, its contents fall back to Unknown. */
export function fallbackContentsForRemovedShip(campaign: Campaign, removed: CampaignUnit): Campaign {
  const next: Campaign = JSON.parse(JSON.stringify(campaign))
  const remainingShips = campaignShips(next).filter((s) => s.id !== removed.id)
  const oldLabels = new Set<string>([
    removed.name,
    shipDisplayName(removed),
    shipLocationLabel(removed, [...remainingShips, removed]),
    `${removed.name} [${removed.id.slice(-4)}]`,
    `${shipDisplayName(removed)} [${removed.id.slice(-4)}]`
  ])

  const stillValid = new Set(allCampaignLocations({ ...next, forces: next.forces.map((f) => ({
    ...f,
    units: f.units.filter((u) => u.id !== removed.id)
  })) }))

  const shouldFallback = (location: string): boolean => {
    if (!location || location === UNKNOWN_LOCATION) return false
    if (oldLabels.has(location) && !stillValid.has(location)) return true
    return false
  }

  for (const force of next.forces) {
    for (const unit of force.units) {
      if (unit.id === removed.id) continue
      if (shouldFallback(unit.storageLocation)) unit.storageLocation = UNKNOWN_LOCATION
    }
  }
  for (const supply of next.supplies) {
    if (shouldFallback(supply.location)) supply.location = UNKNOWN_LOCATION
  }

  const remapped: Record<string, typeof next.locationAttachments[string]> = {}
  for (const [location, atts] of Object.entries(next.locationAttachments || {})) {
    const target = shouldFallback(location) ? UNKNOWN_LOCATION : location
    remapped[target] = [...(remapped[target] || []), ...atts]
  }
  next.locationAttachments = remapped
  return next
}

export function renameLocationReferences(campaign: Campaign, oldName: string, newName: string): Campaign {
  if (!oldName || oldName === newName) return campaign
  const next: Campaign = JSON.parse(JSON.stringify(campaign))
  for (const force of next.forces) {
    for (const unit of force.units) {
      if (unit.storageLocation === oldName) unit.storageLocation = newName
    }
  }
  for (const supply of next.supplies) {
    if (supply.location === oldName) supply.location = newName
  }
  if (next.locationAttachments[oldName]) {
    next.locationAttachments[newName] = [
      ...(next.locationAttachments[newName] || []),
      ...next.locationAttachments[oldName]
    ]
    delete next.locationAttachments[oldName]
  }
  next.manualLocations = next.manualLocations.map((loc) => (loc === oldName ? newName : loc))
  return next
}

export function removeManualLocation(campaign: Campaign, location: string): Campaign {
  if (location === UNKNOWN_LOCATION) return campaign
  const next: Campaign = JSON.parse(JSON.stringify(campaign))
  next.manualLocations = next.manualLocations.filter((loc) => loc !== location)
  for (const force of next.forces) {
    for (const unit of force.units) {
      if (unit.storageLocation === location) unit.storageLocation = UNKNOWN_LOCATION
    }
  }
  for (const supply of next.supplies) {
    if (supply.location === location) supply.location = UNKNOWN_LOCATION
  }
  if (next.locationAttachments[location]) {
    next.locationAttachments[UNKNOWN_LOCATION] = [
      ...(next.locationAttachments[UNKNOWN_LOCATION] || []),
      ...next.locationAttachments[location]
    ]
    delete next.locationAttachments[location]
  }
  return next
}

function uniquePreserve(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    const trimmed = value.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}
