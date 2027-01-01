import { describe, expect, it } from 'vitest'
import { copyCampaignUnit, copyMasterUnitToCampaign } from '../src/shared/copy'
import { createSampleMasterUnits } from '../src/shared/sampleData'

describe('independent copying', () => {
  it('creates a deep copy that does not share nested objects with the master unit', () => {
    const master = createSampleMasterUnits().find((u) => u.name.includes('Atlas'))!
    master.ammoBreakdown = { AC20: 2 }
    master.pdfAttachments = [{ id: 'att1', filename: 'sheet.pdf', storedName: 'sheet.pdf' }]

    const copy = copyMasterUnitToCampaign(master)
    expect(copy.id).not.toBe(master.id)
    expect(copy.sourceMasterId).toBe(master.id)
    expect(copy.storageLocation).toBe('Unknown')
    expect(copy.ammoBreakdown).toEqual({ AC20: 2 })
    expect(copy.ammoBreakdown).not.toBe(master.ammoBreakdown)
    expect(copy.pdfAttachments).not.toBe(master.pdfAttachments)

    copy.name = 'Campaign Atlas'
    copy.ammoBreakdown.AC20 = 9
    copy.pdfAttachments[0].filename = 'changed.pdf'
    expect(master.name).toBe('Sample Atlas AS7-D')
    expect(master.ammoBreakdown.AC20).toBe(2)
    expect(master.pdfAttachments[0].filename).toBe('sheet.pdf')
  })

  it('keeps later master edits from changing an existing campaign copy', () => {
    const master = createSampleMasterUnits()[0]
    const copy = copyMasterUnitToCampaign(master)
    master.bv = 1
    master.weaponry = 'changed'
    expect(copy.bv).not.toBe(1)
    expect(copy.weaponry).not.toBe('changed')
  })

  it('duplicates campaign units independently', () => {
    const copy = copyMasterUnitToCampaign(createSampleMasterUnits()[0])
    const dup = copyCampaignUnit(copy)
    dup.tonnage = 99
    expect(copy.tonnage).not.toBe(99)
    expect(dup.id).not.toBe(copy.id)
  })
})
