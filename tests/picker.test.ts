import { describe, expect, it } from 'vitest'
import { createEmptyMasterUnit } from '../src/shared/defaults'
import { filterMasterUnits, masterUnitMatchesSearch, searchMasterUnits } from '../src/shared/sortFilter'
import { createSampleMasterUnits } from '../src/shared/sampleData'
import { ammoBreakdownRows, ammoBreakdownTotal } from '../src/shared/totals'
import type { MasterUnit } from '../src/shared/types'

function generatedUnits(count: number): MasterUnit[] {
  return Array.from({ length: count }, (_, index) => {
    const unit = createEmptyMasterUnit(index % 2 === 0 ? 'mech' : 'tank')
    unit.name = `Generated Unit ${index}`
    unit.sourceBook = index % 10 === 0 ? 'TRO Special' : 'Sample'
    unit.weaponry = index % 7 === 0 ? 'PPC battery' : 'Medium Laser'
    unit.tonnage = 20 + (index % 80)
    unit.bv = 100 + index
    return unit
  })
}

describe('master unit search and picker filters', () => {
  it('searches name, source book, and weapons and caps combobox results', () => {
    const units = generatedUnits(2000)
    const started = Date.now()
    const byName = searchMasterUnits(units, 'Generated Unit 199', 40)
    const byBook = searchMasterUnits(units, 'TRO Special', 40)
    const byWeapon = searchMasterUnits(units, 'PPC', 40)
    expect(Date.now() - started).toBeLessThan(250)
    expect(byName.length).toBeGreaterThan(0)
    expect(byName.length).toBeLessThanOrEqual(40)
    expect(byBook.every((unit) => unit.sourceBook === 'TRO Special')).toBe(true)
    expect(byWeapon.every((unit) => unit.weaponry.includes('PPC'))).toBe(true)
  })

  it('filters a large list by type and search for the picker', () => {
    const units = generatedUnits(2000)
    const mechs = filterMasterUnits(units, { type: 'mech', search: 'Unit 12' })
    expect(mechs.length).toBeGreaterThan(0)
    expect(mechs.every((unit) => unit.type === 'mech')).toBe(true)
  })

  it('matches unit type words, plurals, and abbreviations in search', () => {
    const samples = createSampleMasterUnits()
    const tanks = samples.filter((unit) => masterUnitMatchesSearch(unit, 'tank'))
    const pluralTanks = samples.filter((unit) => masterUnitMatchesSearch(unit, 'tanks'))
    const infantry = samples.filter((unit) => masterUnitMatchesSearch(unit, 'Infantry'))
    const armor = samples.filter((unit) => masterUnitMatchesSearch(unit, 'battle armor'))
    const ba = samples.filter((unit) => masterUnitMatchesSearch(unit, 'BA'))
    const mechs = samples.filter((unit) => masterUnitMatchesSearch(unit, 'mech'))
    const fighters = samples.filter((unit) => masterUnitMatchesSearch(unit, 'fighter'))
    const dropships = samples.filter((unit) => masterUnitMatchesSearch(unit, 'dropship'))
    const smallShips = samples.filter((unit) => masterUnitMatchesSearch(unit, 'small ship'))
    const spaceShips = samples.filter((unit) => masterUnitMatchesSearch(unit, 'space ship'))
    const warships = samples.filter((unit) => masterUnitMatchesSearch(unit, 'warship'))

    expect(tanks.length).toBeGreaterThan(0)
    expect(infantry.length).toBeGreaterThan(0)
    expect(armor.length).toBeGreaterThan(0)
    expect(mechs.length).toBeGreaterThan(0)
    expect(fighters.length).toBeGreaterThan(0)
    expect(dropships.length).toBeGreaterThan(0)
    expect(smallShips.length).toBeGreaterThan(0)
    expect(spaceShips.length).toBeGreaterThan(0)
    expect(pluralTanks.map((unit) => unit.id)).toEqual(tanks.map((unit) => unit.id))
    expect(tanks.every((unit) => unit.type === 'tank')).toBe(true)
    expect(infantry.every((unit) => unit.type === 'infantry')).toBe(true)
    expect(armor.every((unit) => unit.type === 'battleArmor')).toBe(true)
    expect(ba.map((unit) => unit.id)).toEqual(armor.map((unit) => unit.id))
    expect(mechs.every((unit) => unit.type === 'mech')).toBe(true)
    expect(fighters.every((unit) => unit.type === 'fighter')).toBe(true)
    expect(dropships.every((unit) => unit.type === 'dropship')).toBe(true)
    expect(smallShips.every((unit) => unit.type === 'smallShip')).toBe(true)
    expect(spaceShips.every((unit) => unit.type === 'spaceShip')).toBe(true)
    expect(warships.map((unit) => unit.id)).toEqual(spaceShips.map((unit) => unit.id))
  })

  it('combines a type word with other search words', () => {
    const lrmTank = createEmptyMasterUnit('tank')
    lrmTank.name = 'Missile Carrier'
    lrmTank.weaponry = 'LRM-20'
    const gunTank = createEmptyMasterUnit('tank')
    gunTank.name = 'Gun Carrier'
    gunTank.weaponry = 'AC/5'
    const lrmMech = createEmptyMasterUnit('mech')
    lrmMech.name = 'Missile Mech'
    lrmMech.weaponry = 'LRM-10'
    const units = [lrmTank, gunTank, lrmMech]
    const tankLrm = filterMasterUnits(units, { search: 'tank LRM' })
    expect(tankLrm.map((unit) => unit.id)).toEqual([lrmTank.id])
    const picker = filterMasterUnits(units, { type: 'tank', search: 'tank LRM' })
    expect(picker.map((unit) => unit.id)).toEqual([lrmTank.id])
    const combo = searchMasterUnits(units, 'tank LRM', 40)
    expect(combo.map((unit) => unit.id)).toEqual([lrmTank.id])
  })

  it('matches type words across a large generated list quickly', () => {
    const units = generatedUnits(2000)
    const started = Date.now()
    const tanks = filterMasterUnits(units, { search: 'tanks' })
    expect(Date.now() - started).toBeLessThan(250)
    expect(tanks).toHaveLength(1000)
    expect(tanks.every((unit) => unit.type === 'tank')).toBe(true)
  })
})

describe('ammo breakdown formatting', () => {
  it('sorts ammo rows and totals tonnage', () => {
    const rows = ammoBreakdownRows({ SRM: 1, AC20: 2, LRM: 1 })
    expect(rows.map((row) => row.type)).toEqual(['AC20', 'LRM', 'SRM'])
    expect(ammoBreakdownTotal({ SRM: 1, AC20: 2, LRM: 1 })).toBe(4)
  })
})
