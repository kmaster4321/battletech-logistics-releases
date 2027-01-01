import type { UnitType, WeightClass } from './types'

/**
 * Weight-class rules from the spec.
 * Fighters: Light (<=45), Medium (50-70), Heavy (>=75).
 * Tonnages that fall in the gaps between listed bands are "Other".
 */
export function getWeightClass(type: UnitType, tonnage: number): WeightClass | null {
  if (type === 'mech') {
    if (tonnage <= 35) return 'Light'
    if (tonnage >= 40 && tonnage <= 55) return 'Medium'
    if (tonnage >= 60 && tonnage <= 75) return 'Heavy'
    if (tonnage >= 80) return 'Assault'
    return 'Other'
  }
  if (type === 'fighter') {
    if (tonnage <= 45) return 'Light'
    if (tonnage >= 50 && tonnage <= 70) return 'Medium'
    if (tonnage >= 75) return 'Heavy'
    return 'Other'
  }
  if (type === 'tank') {
    if (tonnage <= 55) return 'Light'
    if (tonnage >= 60 && tonnage <= 100) return 'Heavy'
    if (tonnage >= 105) return 'Superheavy'
    return 'Other'
  }
  return null
}

export function weightClassesForType(type: UnitType): WeightClass[] {
  if (type === 'mech') return ['Light', 'Medium', 'Heavy', 'Assault', 'Other']
  if (type === 'fighter') return ['Light', 'Medium', 'Heavy', 'Other']
  if (type === 'tank') return ['Light', 'Heavy', 'Superheavy', 'Other']
  return []
}

export function weightClassFilterLabel(type: UnitType, weightClass: WeightClass): string {
  if (type === 'fighter') {
    if (weightClass === 'Light') return 'Light (<=45)'
    if (weightClass === 'Medium') return 'Medium (50-70)'
    if (weightClass === 'Heavy') return 'Heavy (>=75)'
  }
  return weightClass
}

export function formatUnitTonnage(type: UnitType, tonnage: number): string {
  const weightClass = getWeightClass(type, tonnage)
  if (!weightClass || weightClass === 'Other') return String(tonnage)
  return `${tonnage} (${weightClass})`
}

export function matchesWeightClass(type: UnitType, tonnage: number, weightClass: WeightClass | 'All'): boolean {
  if (weightClass === 'All') return true
  return getWeightClass(type, tonnage) === weightClass
}
