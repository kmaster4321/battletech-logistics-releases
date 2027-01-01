import { describe, expect, it } from 'vitest'
import { copyMasterUnitToCampaign } from '../src/shared/copy'
import {
  fallbackContentsForRemovedShip,
  locationOptionsForUnit,
  removeManualLocation
} from '../src/shared/locations'
import { createSampleMasterUnits } from '../src/shared/sampleData'
import type { Campaign } from '../src/shared/types'

function campaignWithShips(): Campaign {
  const samples = createSampleMasterUnits()
  const dropship = copyMasterUnitToCampaign(samples.find((u) => u.type === 'dropship')!)
  const jumpship = copyMasterUnitToCampaign(samples.find((u) => u.type === 'spaceShip')!)
  const mech = copyMasterUnitToCampaign(samples.find((u) => u.type === 'mech')!)
  mech.storageLocation = dropship.name
  return {
    id: 'c1',
    name: 'Test',
    manualLocations: ['Field Depot'],
    locationAttachments: {},
    supplies: [
      {
        id: 's1',
        category: 'rations',
        name: 'Rations',
        description: '',
        tonnage: 2,
        location: dropship.name
      }
    ],
    forces: [
      {
        id: 'f1',
        name: 'Alpha',
        pdfAttachments: [],
        units: [dropship, jumpship, mech]
      }
    ]
  }
}

describe('location option rules', () => {
  it('offers the correct ship and manual locations for each unit type', () => {
    const campaign = campaignWithShips()
    const dropship = campaign.forces[0].units.find((u) => u.type === 'dropship')!
    const jumpship = campaign.forces[0].units.find((u) => u.type === 'spaceShip')!

    expect(locationOptionsForUnit(campaign, 'mech')).toEqual([
      'Unknown',
      jumpship.name,
      dropship.name,
      'Field Depot'
    ])
    expect(locationOptionsForUnit(campaign, 'fighter')).toEqual([
      'Unknown',
      dropship.name,
      jumpship.name,
      'Field Depot'
    ])
    expect(locationOptionsForUnit(campaign, 'dropship')).toEqual(['Unknown', jumpship.name, 'Field Depot'])
    expect(locationOptionsForUnit(campaign, 'spaceShip')).toEqual(['Unknown', 'Field Depot'])
  })
})

describe('location deletion fallback', () => {
  it('moves units and supplies to Unknown when a location ship is removed', () => {
    const campaign = campaignWithShips()
    const dropship = campaign.forces[0].units.find((u) => u.type === 'dropship')!
    const next = fallbackContentsForRemovedShip(campaign, dropship)
    const mech = next.forces[0].units.find((u) => u.type === 'mech')!
    expect(mech.storageLocation).toBe('Unknown')
    expect(next.supplies[0].location).toBe('Unknown')
    expect(next.forces[0].units.some((u) => u.id === dropship.id)).toBe(true)
  })

  it('moves contents to Unknown when a manual location is removed', () => {
    const campaign = campaignWithShips()
    campaign.forces[0].units[2].storageLocation = 'Field Depot'
    campaign.supplies[0].location = 'Field Depot'
    const next = removeManualLocation(campaign, 'Field Depot')
    expect(next.manualLocations).toEqual([])
    expect(next.forces[0].units[2].storageLocation).toBe('Unknown')
    expect(next.supplies[0].location).toBe('Unknown')
  })
})
