import { describe, expect, it } from 'vitest'
import { filterMasterUnits } from '../src/shared/sortFilter'
import { createSampleMasterUnits } from '../src/shared/sampleData'
import { getWeightClass, matchesWeightClass, weightClassFilterLabel } from '../src/shared/weightClass'

describe('weight-class filters', () => {
  it('classifies mechs by the specified bands', () => {
    expect(getWeightClass('mech', 20)).toBe('Light')
    expect(getWeightClass('mech', 35)).toBe('Light')
    expect(getWeightClass('mech', 40)).toBe('Medium')
    expect(getWeightClass('mech', 55)).toBe('Medium')
    expect(getWeightClass('mech', 60)).toBe('Heavy')
    expect(getWeightClass('mech', 75)).toBe('Heavy')
    expect(getWeightClass('mech', 80)).toBe('Assault')
    expect(getWeightClass('mech', 100)).toBe('Assault')
    expect(getWeightClass('mech', 37)).toBe('Other')
  })

  it('classifies fighters by Light (<=45), Medium (50-70), and Heavy (>=75)', () => {
    expect(getWeightClass('fighter', 45)).toBe('Light')
    expect(getWeightClass('fighter', 50)).toBe('Medium')
    expect(getWeightClass('fighter', 70)).toBe('Medium')
    expect(getWeightClass('fighter', 71)).toBe('Other')
    expect(getWeightClass('fighter', 74)).toBe('Other')
    expect(getWeightClass('fighter', 75)).toBe('Heavy')
    expect(getWeightClass('fighter', 90)).toBe('Heavy')
    expect(getWeightClass('fighter', 47)).toBe('Other')
    expect(matchesWeightClass('fighter', 70, 'Medium')).toBe(true)
    expect(matchesWeightClass('fighter', 75, 'Medium')).toBe(false)
    expect(matchesWeightClass('fighter', 75, 'Heavy')).toBe(true)
    expect(weightClassFilterLabel('fighter', 'Light')).toBe('Light (<=45)')
    expect(weightClassFilterLabel('fighter', 'Medium')).toBe('Medium (50-70)')
    expect(weightClassFilterLabel('fighter', 'Heavy')).toBe('Heavy (>=75)')
  })

  it('filters master-list fighters with the new Medium and Heavy boundaries', () => {
    const fighters = createSampleMasterUnits().filter((unit) => unit.type === 'fighter')
    const medium = filterMasterUnits(fighters, { type: 'fighter', weightClass: 'Medium' })
    const heavy = filterMasterUnits(fighters, { type: 'fighter', weightClass: 'Heavy' })
    expect(medium.map((unit) => unit.tonnage)).toEqual([])
    expect(heavy.map((unit) => unit.name)).toEqual(['Sample Medium Fighter'])
    expect(heavy[0].tonnage).toBe(75)
  })

  it('classifies tanks by the specified bands', () => {
    expect(getWeightClass('tank', 55)).toBe('Light')
    expect(getWeightClass('tank', 60)).toBe('Heavy')
    expect(getWeightClass('tank', 100)).toBe('Heavy')
    expect(getWeightClass('tank', 105)).toBe('Superheavy')
    expect(getWeightClass('tank', 57)).toBe('Other')
  })

  it('does not assign weight classes to other unit types', () => {
    expect(getWeightClass('dropship', 1900)).toBeNull()
    expect(matchesWeightClass('infantry', 3, 'All')).toBe(true)
  })
})
