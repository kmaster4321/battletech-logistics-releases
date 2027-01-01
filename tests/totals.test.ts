import { describe, expect, it } from 'vitest'
import { copyMasterUnitToCampaign } from '../src/shared/copy'
import { createSampleMasterUnits } from '../src/shared/sampleData'
import { computeForceTotals } from '../src/shared/totals'
import type { Force } from '../src/shared/types'

describe('force totals', () => {
  it('sums tonnage, cost, BV, armor, ammo, and crew by type and grand total', () => {
    const samples = createSampleMasterUnits()
    const mech = copyMasterUnitToCampaign(samples.find((u) => u.name.includes('Atlas'))!)
    const tank = copyMasterUnitToCampaign(samples.find((u) => u.type === 'tank' && u.tonnage === 25)!)
    const infantry = copyMasterUnitToCampaign(samples.find((u) => u.type === 'infantry')!)
    const ba = copyMasterUnitToCampaign(samples.find((u) => u.type === 'battleArmor')!)
    const force: Force = {
      id: 'f1',
      name: 'Test',
      pdfAttachments: [],
      units: [mech, tank, infantry, ba]
    }

    const totals = computeForceTotals(force)
    expect(totals.grand.tonnage).toBe(100 + 25 + 3 + 5)
    expect(totals.grand.bv).toBe(1897 + 307 + 86 + 400)
    expect(totals.byType.mech.armorPointsTotal).toBe(304)
    expect(totals.byType.tank.ammoBreakdown.AC5).toBe(1)
    expect(totals.grand.ammoBreakdown.AC20).toBe(2)
    expect(totals.tankCrew).toBe(2)
    expect(totals.infantryTroopers).toBe(28)
    expect(totals.battleArmorTroopers).toBe(4)
  })

  it('multiplies totals by number of units', () => {
    const tank = copyMasterUnitToCampaign(createSampleMasterUnits().find((u) => u.type === 'tank' && u.tonnage === 25)!)
    tank.numberOfUnits = 3
    const totals = computeForceTotals({ id: 'f', name: 'n', pdfAttachments: [], units: [tank] })
    expect(totals.grand.count).toBe(3)
    expect(totals.grand.tonnage).toBe(75)
    expect(totals.tankCrew).toBe(6)
  })
})
