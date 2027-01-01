import { defaultExtraAmmoBreakdown } from './ammo'
import { UNKNOWN_LOCATION, type CampaignUnit, type MasterUnit, type Supply, type SupplyCategory, type UnitType } from './types'
import { createId } from './ids'

const common = {
  name: '',
  tonnage: 0,
  cost: 0,
  armorTonnage: 0,
  armorPointsTotal: 0,
  ammoTonnage: 0,
  ammoBreakdown: {},
  weaponry: '',
  numberOfUnits: 1,
  bv: 0,
  sourceBook: '',
  introduced: '',
  pdfAttachments: []
}

export function createEmptyMasterUnit(type: UnitType): MasterUnit {
  const base = { ...common, id: createId('unit'), ammoBreakdown: {}, pdfAttachments: [] }
  switch (type) {
    case 'mech':
      return { ...base, type, walkMp: 0, runMp: 0, jumpMp: 0, engine: '' }
    case 'fighter':
      return { ...base, type, safeThrust: 0, maxThrust: 0, fighterType: '', engine: '' }
    case 'tank':
      return { ...base, type, crewCount: 0, cruiseMp: 0, flankMp: 0, motiveType: '' }
    case 'infantry':
      return { ...base, type, walkMp: 0, runMp: 0, motiveType: '', squadSize: 0, totalTroopers: 0 }
    case 'battleArmor':
      return { ...base, type, walkMp: 0, runMp: 0, motiveType: '', squadSize: 0, totalTroopers: 0 }
    case 'smallShip':
      return { ...base, type, safeThrust: 0, maxThrust: 0, shape: '', engine: '' }
    case 'dropship':
      return {
        ...base,
        type,
        mechCapacity: 0,
        fighterCapacity: 0,
        superHeavyVehicleCapacity: 0,
        heavyVehicleCapacity: 0,
        lightVehicleCapacity: 0,
        battleArmorCapacity: 0,
        infantryCapacity: 0,
        smallCraftCapacity: 0,
        cargoCapacity: 0,
        dropcollarUsage: 0
      }
    case 'spaceShip':
      return { ...base, type, dockingCollars: 0, cargoCapacity: 0, smallCraftCapacity: 0, fighterCapacity: 0 }
  }
}

export function toCampaignUnit(master: MasterUnit): CampaignUnit {
  return {
    ...JSON.parse(JSON.stringify(master)),
    id: createId('cunit'),
    storageLocation: UNKNOWN_LOCATION,
    sourceMasterId: master.id,
    pdfAttachments: (master.pdfAttachments || []).map((att) => ({ ...att }))
  }
}

export function createEmptySupply(category: SupplyCategory): Supply {
  const supply: Supply = {
    id: createId('sup'),
    category,
    name: category === 'extraAmmo' ? 'Extra Ammo' : category === 'extraFuel' ? 'Extra Fuel' : category === 'incidental' ? 'Unique Item' : '',
    description: '',
    tonnage: 0,
    location: UNKNOWN_LOCATION
  }
  if (category === 'armorPlating') supply.armorType = 'Standard'
  if (category === 'extraFuel') supply.fuelType = 'Hydrogen Cells'
  if (category === 'extraAmmo') supply.ammoBreakdown = defaultExtraAmmoBreakdown()
  return supply
}
