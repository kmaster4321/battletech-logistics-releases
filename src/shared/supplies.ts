import { createId } from './ids'
import { UNKNOWN_LOCATION, type Campaign, type Supply } from './types'
import { migrateAmmoBreakdown, sumAmmoTonnage } from './ammo'

export const DEFAULT_RATIONS_DESCRIPTION =
  'Food, Water and Toiletries. As a rough estimate 100 people consume roughly 60 Tons of these supplies over 1 month or 2 Tons each day for the same amount of people. (High estimates)'

export const DEFAULT_ARMOR_DESCRIPTION =
  'Standard Plating, Provides 16 Points Per Ton. Tech Manual Page 277-278.'

export const DEFAULT_RAW_MATERIALS_DESCRIPTION =
  'Building materials and necessities for common infrastructure. As a rough estimate 100 people and/or 600 Acres of living area(assuming standard single family plot sizes) require 1000 Tons of raw materials to build basic infrastructure and living arrangements.'

export function createDefaultSupplySections(): Supply[] {
  return [
    {
      id: createId('sup'),
      category: 'rations',
      name: 'Rations',
      description: DEFAULT_RATIONS_DESCRIPTION,
      tonnage: 0,
      location: UNKNOWN_LOCATION
    },
    {
      id: createId('sup'),
      category: 'armorPlating',
      name: 'Armor Plating',
      description: DEFAULT_ARMOR_DESCRIPTION,
      tonnage: 0,
      location: UNKNOWN_LOCATION,
      armorType: 'Standard'
    },
    {
      id: createId('sup'),
      category: 'rawMaterials',
      name: 'Raw Materials',
      description: DEFAULT_RAW_MATERIALS_DESCRIPTION,
      tonnage: 0,
      location: UNKNOWN_LOCATION
    }
  ]
}

export function ensureCampaignSupplies(campaign: Campaign): Campaign {
  const supplies = [...(campaign.supplies || [])].map(normalizeSupply)
  const hasDescription = (category: Supply['category'], description: string) =>
    supplies.some((supply) => supply.category === category && supply.description === description)

  if (!hasDescription('rations', DEFAULT_RATIONS_DESCRIPTION)) {
    supplies.unshift(createDefaultSupplySections()[0])
  }
  if (!hasDescription('armorPlating', DEFAULT_ARMOR_DESCRIPTION)) {
    supplies.push(createDefaultSupplySections()[1])
  }
  if (!hasDescription('rawMaterials', DEFAULT_RAW_MATERIALS_DESCRIPTION)) {
    supplies.push(createDefaultSupplySections()[2])
  }
  return { ...campaign, supplies }
}

export function normalizeSupply(supply: Supply): Supply {
  const next: Supply = { ...supply }
  if (next.category === 'extraFuel' && !next.fuelType) next.fuelType = 'Hydrogen Cells'
  if (!next.name && next.category === 'extraAmmo') next.name = 'Extra Ammo'
  if (!next.name && next.category === 'extraFuel') next.name = 'Extra Fuel'
  if (next.category === 'armorPlating' && !next.armorType) next.armorType = 'Standard'
  if (next.category === 'extraAmmo') {
    next.ammoBreakdown = migrateAmmoBreakdown(next.ammoBreakdown)
    next.tonnage = sumAmmoTonnage(next.ammoBreakdown)
  }
  return next
}
