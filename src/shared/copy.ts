import { deepClone, createId } from './ids'
import { UNKNOWN_LOCATION } from './types'
import type { CampaignUnit, MasterUnit, PdfAttachment } from './types'

function cloneAttachments(attachments: PdfAttachment[] | undefined): PdfAttachment[] {
  return (attachments || []).map((att) => ({ ...att }))
}

/** Independent deep copy of a master unit for use in a campaign force. */
export function copyMasterUnitToCampaign(master: MasterUnit): CampaignUnit {
  const copy = deepClone(master) as CampaignUnit
  copy.id = createId('cunit')
  copy.storageLocation = UNKNOWN_LOCATION
  copy.sourceMasterId = master.id
  copy.modelName = master.name
  copy.nickname = ''
  copy.numberOfUnits = master.numberOfUnits > 0 ? master.numberOfUnits : 1
  copy.pdfAttachments = cloneAttachments(master.pdfAttachments)
  copy.ammoBreakdown = { ...(master.ammoBreakdown || {}) }
  return copy
}

/** Independent deep copy of an existing campaign unit (duplicate within a force). */
export function copyCampaignUnit(unit: CampaignUnit): CampaignUnit {
  const copy = deepClone(unit)
  copy.id = createId('cunit')
  copy.pdfAttachments = cloneAttachments(unit.pdfAttachments)
  copy.ammoBreakdown = { ...(unit.ammoBreakdown || {}) }
  return copy
}

export function copyMasterUnit(master: MasterUnit): MasterUnit {
  const copy = deepClone(master)
  copy.id = createId('unit')
  copy.pdfAttachments = cloneAttachments(master.pdfAttachments)
  copy.ammoBreakdown = { ...(master.ammoBreakdown || {}) }
  return copy
}
