import { createSampleMasterUnits } from './sampleData'
import type { MasterUnit } from './types'

function comparable(unit: MasterUnit): string {
  const { id: _id, pdfAttachments, ...rest } = unit
  return JSON.stringify({ ...rest, pdfCount: (pdfAttachments || []).length })
}

const SAMPLE_SIGNATURES = new Set(createSampleMasterUnits().map((unit) => comparable(unit)))

export function isUneditedShippedSample(unit: MasterUnit): boolean {
  if ((unit.pdfAttachments || []).length > 0) return false
  return SAMPLE_SIGNATURES.has(comparable(unit))
}

export function removeUneditedShippedSamples(units: MasterUnit[]): MasterUnit[] {
  return units.filter((unit) => !isUneditedShippedSample(unit))
}
