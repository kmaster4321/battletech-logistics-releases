import { normalizeColorScheme } from './themes'
import type { AppSettings, DefaultSortField } from './types'

export const DEFAULT_SETTINGS: AppSettings = {
  autoSaveIntervalMinutes: 1,
  masterListVisible: true,
  backupsKept: 25,
  confirmBeforeDelete: true,
  defaultSort: 'name',
  defaultSortDir: 'asc',
  uiScale: 1,
  showLaunchQuote: true,
  openLastCampaignOnStart: false,
  autoDownloadUpdates: true,
  colorScheme: 'default',
  collapsedPanels: {}
}

const SORT_FIELDS: DefaultSortField[] = [
  'name',
  'tonnage',
  'bv',
  'cost',
  'sourceBook',
  'introduced',
  'armorPointsTotal',
  'ammoTonnage',
  'numberOfUnits'
]

export function clampAutoSaveInterval(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.autoSaveIntervalMinutes
  return Math.min(60, Math.max(1, Math.round(n)))
}

export function clampBackupsKept(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.backupsKept
  return Math.min(50, Math.max(5, Math.round(n)))
}

export function clampUiScale(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 1
  return Math.min(1.4, Math.max(0.85, Math.round(n * 100) / 100))
}

export function normalizeSettings(raw: unknown): AppSettings {
  const input = raw && typeof raw === 'object' ? (raw as Partial<AppSettings>) : {}
  const defaultSort = SORT_FIELDS.includes(input.defaultSort as DefaultSortField)
    ? (input.defaultSort as DefaultSortField)
    : DEFAULT_SETTINGS.defaultSort
  return {
    autoSaveIntervalMinutes: clampAutoSaveInterval(input.autoSaveIntervalMinutes),
    masterListVisible: input.masterListVisible !== false,
    backupsKept: clampBackupsKept(input.backupsKept),
    confirmBeforeDelete: input.confirmBeforeDelete !== false,
    defaultSort,
    defaultSortDir: input.defaultSortDir === 'desc' ? 'desc' : 'asc',
    uiScale: clampUiScale(input.uiScale ?? 1),
    showLaunchQuote: input.showLaunchQuote !== false,
    openLastCampaignOnStart: Boolean(input.openLastCampaignOnStart),
    autoDownloadUpdates: input.autoDownloadUpdates !== false,
    colorScheme: normalizeColorScheme(input.colorScheme),
    collapsedPanels:
      input.collapsedPanels && typeof input.collapsedPanels === 'object' ? { ...input.collapsedPanels } : {},
    lastCampaignId: typeof input.lastCampaignId === 'string' ? input.lastCampaignId : undefined,
    lastView: typeof input.lastView === 'string' ? input.lastView : undefined
  }
}
