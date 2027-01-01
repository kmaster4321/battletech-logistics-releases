import { describe, expect, it } from 'vitest'
import { getWeightClass, matchesWeightClass } from '../src/shared/weightClass'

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

  it('treats a 75-ton fighter as Medium and heavier fighters as Heavy', () => {
    expect(getWeightClass('fighter', 45)).toBe('Light')
    expect(getWeightClass('fighter', 50)).toBe('Medium')
    expect(getWeightClass('fighter', 75)).toBe('Medium')
    expect(getWeightClass('fighter', 75.5)).toBe('Heavy')
    expect(getWeightClass('fighter', 90)).toBe('Heavy')
    expect(matchesWeightClass('fighter', 75, 'Heavy')).toBe(false)
    expect(matchesWeightClass('fighter', 75, 'Medium')).toBe(true)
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
