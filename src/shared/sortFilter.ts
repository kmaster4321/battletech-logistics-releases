import type { MasterUnit, UnitType, WeightClass } from './types'
import { UNIT_TYPE_LABELS } from './types'
import { matchesWeightClass } from './weightClass'

const TYPE_SEARCH_PHRASES: Array<{ phrase: string; type: UnitType }> = ([
  { phrase: 'battle armor', type: 'battleArmor' },
  { phrase: 'battle armors', type: 'battleArmor' },
  { phrase: 'battle armour', type: 'battleArmor' },
  { phrase: 'battle armours', type: 'battleArmor' },
  { phrase: 'battlearmor', type: 'battleArmor' },
  { phrase: 'battlearmors', type: 'battleArmor' },
  { phrase: 'battlearmour', type: 'battleArmor' },
  { phrase: 'small ships', type: 'smallShip' },
  { phrase: 'small ship', type: 'smallShip' },
  { phrase: 'smallships', type: 'smallShip' },
  { phrase: 'smallship', type: 'smallShip' },
  { phrase: 'small craft', type: 'smallShip' },
  { phrase: 'space ships', type: 'spaceShip' },
  { phrase: 'space ship', type: 'spaceShip' },
  { phrase: 'spaceships', type: 'spaceShip' },
  { phrase: 'spaceship', type: 'spaceShip' },
  { phrase: 'warships', type: 'spaceShip' },
  { phrase: 'warship', type: 'spaceShip' },
  { phrase: 'jumpships', type: 'spaceShip' },
  { phrase: 'jumpship', type: 'spaceShip' },
  { phrase: 'drop ships', type: 'dropship' },
  { phrase: 'drop ship', type: 'dropship' },
  { phrase: 'dropships', type: 'dropship' },
  { phrase: 'dropship', type: 'dropship' },
  { phrase: 'aerospace fighters', type: 'fighter' },
  { phrase: 'aerospace fighter', type: 'fighter' },
  { phrase: 'fighters', type: 'fighter' },
  { phrase: 'fighter', type: 'fighter' },
  { phrase: 'asfs', type: 'fighter' },
  { phrase: 'asf', type: 'fighter' },
  { phrase: 'battlemechs', type: 'mech' },
  { phrase: 'battlemech', type: 'mech' },
  { phrase: 'mechs', type: 'mech' },
  { phrase: 'mech', type: 'mech' },
  { phrase: 'infantry', type: 'infantry' },
  { phrase: 'tanks', type: 'tank' },
  { phrase: 'tank', type: 'tank' },
  { phrase: 'vehicles', type: 'tank' },
  { phrase: 'vehicle', type: 'tank' },
  { phrase: 'bas', type: 'battleArmor' },
  { phrase: 'ba', type: 'battleArmor' }
] as Array<{ phrase: string; type: UnitType }>).sort((a, b) => b.phrase.length - a.phrase.length)

export function parseMasterUnitSearch(search: string): { types: UnitType[]; tokens: string[] } {
  let rest = ` ${search.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()} `
  const types: UnitType[] = []
  if (rest.trim()) {
    for (const entry of TYPE_SEARCH_PHRASES) {
      const needle = ` ${entry.phrase} `
      if (rest.includes(needle)) {
        if (!types.includes(entry.type)) types.push(entry.type)
        rest = rest.split(needle).join(' ')
      }
    }
  }
  return { types, tokens: rest.trim().split(/\s+/).filter(Boolean) }
}

export type SortField =
  | 'name'
  | 'tonnage'
  | 'bv'
  | 'cost'
  | 'sourceBook'
  | 'introduced'
  | 'armorPointsTotal'
  | 'armorTonnage'
  | 'ammoTonnage'
  | 'numberOfUnits'

export function sortUnits<T extends MasterUnit>(units: T[], field: SortField, direction: 'asc' | 'desc'): T[] {
  const dir = direction === 'asc' ? 1 : -1
  return [...units].sort((a, b) => {
    const av = a[field]
    const bv = b[field]
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir
    return String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true, sensitivity: 'base' }) * dir
  })
}

export function masterUnitMatchesSearch(unit: MasterUnit, search: string): boolean {
  const needle = search.trim()
  if (!needle) return true
  const parsed = parseMasterUnitSearch(needle)
  if (parsed.types.length > 0 && !parsed.types.includes(unit.type)) return false
  if (parsed.tokens.length === 0) return parsed.types.length > 0 || needle.length === 0
  const hay = `${unit.name} ${unit.sourceBook} ${unit.introduced} ${unit.weaponry} ${unit.type} ${UNIT_TYPE_LABELS[unit.type]}`.toLowerCase()
  return parsed.tokens.every((token) => hay.includes(token))
}

export function searchMasterUnits(units: MasterUnit[], search: string, limit = 40): MasterUnit[] {
  return units.filter((unit) => masterUnitMatchesSearch(unit, search)).slice(0, Math.max(0, limit))
}

export function filterMasterUnits(
  units: MasterUnit[],
  opts: {
    type?: UnitType | 'all'
    search?: string
    weightClass?: WeightClass | 'All'
    sourceBook?: string
  }
): MasterUnit[] {
  const search = (opts.search || '').trim().toLowerCase()
  return units.filter((unit) => {
    if (opts.type && opts.type !== 'all' && unit.type !== opts.type) return false
    if (opts.weightClass && opts.weightClass !== 'All' && !matchesWeightClass(unit.type, unit.tonnage, opts.weightClass)) {
      return false
    }
    if (opts.sourceBook && unit.sourceBook !== opts.sourceBook) return false
    if (search && !masterUnitMatchesSearch(unit, search)) return false
    return true
  })
}
