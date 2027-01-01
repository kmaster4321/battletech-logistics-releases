import type { CampaignUnit } from './types'

export function unitDisplayName(unit: CampaignUnit): string {
  return (unit.nickname || '').trim() || unit.name
}

export function unitExpandedTitle(unit: CampaignUnit): string {
  const nickname = (unit.nickname || '').trim()
  const model = unit.modelName || unit.name
  return nickname ? `${nickname} (${model})` : model
}
