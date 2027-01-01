import { describe, expect, it } from 'vitest'
import { copyMasterUnitToCampaign } from '../src/shared/copy'
import { createSampleMasterUnits } from '../src/shared/sampleData'
import { formatRosterUnitLine } from '../src/renderer/src/pdf/generateRoster'

describe('roster unit lines', () => {
  it('includes nickname, model name, and Units count', () => {
    const unit = copyMasterUnitToCampaign(createSampleMasterUnits().find((item) => item.name.includes('Atlas'))!)
    unit.nickname = 'Atlas Prime'
    unit.numberOfUnits = 2
    const line = formatRosterUnitLine(unit)
    expect(line).toContain('Atlas Prime (Sample Atlas AS7-D)')
    expect(line).toContain('Units 2')
    expect(line).toContain('Loc Unknown')
    expect(line).toContain('100 (Assault)')
  })
})
