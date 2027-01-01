import type { UnitType, WeightClass } from './types'

/**
 * Weight-class rules from the spec.
 * Fighter overlap: 75 tons is Medium; greater than 75 is Heavy.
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
    if (tonnage >= 50 && tonnage <= 75) return 'Medium'
    if (tonnage > 75) return 'Heavy'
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

export function matchesWeightClass(type: UnitType, tonnage: number, weightClass: WeightClass | 'All'): boolean {
  if (weightClass === 'All') return true
  return getWeightClass(type, tonnage) === weightClass
}
