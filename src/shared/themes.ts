import { COLOR_SCHEME_IDS, type ColorSchemeId } from './types'

export const COLOR_SCHEME_LABELS: Record<ColorSchemeId, string> = {
  default: 'Default',
  diamondShark: 'Diamond Shark',
  ghostBear: 'Ghost Bear',
  jadeFalcon: 'Jade Falcon',
  novaCat: 'Nova Cat',
  seafox: 'Seafox',
  widowmaker: 'Widowmaker',
  wolf: 'Wolf'
}

export function colorSchemeOptions(): Array<{ id: ColorSchemeId; label: string }> {
  const rest = COLOR_SCHEME_IDS.filter((id) => id !== 'default')
    .map((id) => ({ id, label: COLOR_SCHEME_LABELS[id] }))
    .sort((a, b) => a.label.localeCompare(b.label))
  return [{ id: 'default', label: 'Default' }, ...rest]
}

export function normalizeColorScheme(value: unknown): ColorSchemeId {
  return COLOR_SCHEME_IDS.includes(value as ColorSchemeId) ? (value as ColorSchemeId) : 'default'
}
