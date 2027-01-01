import type { MasterUnit, UnitType, WeightClass } from './types'
import { matchesWeightClass } from './weightClass'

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
    if (search) {
      const hay = `${unit.name} ${unit.sourceBook} ${unit.introduced} ${unit.weaponry}`.toLowerCase()
      if (!hay.includes(search)) return false
    }
    return true
  })
}
