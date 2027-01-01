import type { AmmoBreakdown } from './types'

export const COMMON_AMMO_TYPES = [
  'AC/2',
  'AC/2 Armor-Piercing',
  'AC/2 Precision',
  'AC/2 Flechette',
  'AC/5',
  'AC/5 Armor-Piercing',
  'AC/5 Precision',
  'AC/5 Flechette',
  'AC/10',
  'AC/10 Armor-Piercing',
  'AC/10 Precision',
  'AC/10 Flechette',
  'AC/20',
  'AC/20 Armor-Piercing',
  'AC/20 Precision',
  'AC/20 Flechette',
  'LRM-5',
  'LRM-10',
  'LRM-15',
  'LRM-20',
  'LRM Inferno',
  'LRM Swarm',
  'LRM Thunder',
  'SRM-2',
  'SRM-4',
  'SRM-6',
  'SRM Inferno',
  'Gauss Rifle',
  'Machine Gun',
  'Flamer (Vehicle)',
  'Thumper',
  'Thumper Copperhead',
  'Thumper FASCAM',
  'Thumper Smoke',
  'Long Tom',
  'Long Tom Copperhead',
  'Long Tom FASCAM',
  'Long Tom Smoke',
  'Sniper',
  'Sniper Copperhead',
  'Sniper FASCAM',
  'Sniper Smoke',
  'Arrow IV',
  'Arrow IV Homing',
  'Arrow IV FASCAM',
  'Arrow IV Smoke'
] as const

const ALIASES: Record<string, string> = {
  ac2: 'AC/2',
  'ac/2': 'AC/2',
  ac5: 'AC/5',
  'ac/5': 'AC/5',
  ac10: 'AC/10',
  'ac/10': 'AC/10',
  ac20: 'AC/20',
  'ac/20': 'AC/20',
  lrm5: 'LRM-5',
  'lrm-5': 'LRM-5',
  lrm10: 'LRM-10',
  'lrm-10': 'LRM-10',
  lrm15: 'LRM-15',
  'lrm-15': 'LRM-15',
  lrm20: 'LRM-20',
  'lrm-20': 'LRM-20',
  srm2: 'SRM-2',
  'srm-2': 'SRM-2',
  srm4: 'SRM-4',
  'srm-4': 'SRM-4',
  srm6: 'SRM-6',
  'srm-6': 'SRM-6',
  gauss: 'Gauss Rifle',
  'gauss rifle': 'Gauss Rifle',
  mg: 'Machine Gun',
  'machine gun': 'Machine Gun',
  flamer: 'Flamer (Vehicle)',
  'flamer (vehicle)': 'Flamer (Vehicle)',
  thumper: 'Thumper',
  'long tom': 'Long Tom',
  longtom: 'Long Tom',
  sniper: 'Sniper',
  'arrow iv': 'Arrow IV',
  arrowiv: 'Arrow IV',
  'arrow iv homing': 'Arrow IV Homing'
}

export function canonicalAmmoType(raw: string): string {
  const trimmed = raw.trim()
  const key = trimmed.toLowerCase().replace(/\s+/g, ' ')
  if (ALIASES[key]) return ALIASES[key]
  const compact = key.replace(/[\s/_-]+/g, '')
  if (ALIASES[compact]) return ALIASES[compact]
  const known = COMMON_AMMO_TYPES.find((type) => type.toLowerCase() === key)
  return known || trimmed
}

export function migrateAmmoBreakdown(source: AmmoBreakdown | undefined): AmmoBreakdown {
  const next: AmmoBreakdown = {}
  for (const [rawType, tons] of Object.entries(source || {})) {
    const value = Number(tons)
    if (!rawType.trim() || !Number.isFinite(value)) continue
    const type = canonicalAmmoType(rawType)
    next[type] = (next[type] || 0) + value
  }
  return next
}

export function sumAmmoTonnage(breakdown: AmmoBreakdown | undefined): number {
  return Object.values(breakdown || {}).reduce((sum, tons) => sum + (Number(tons) || 0), 0)
}

export const DEFAULT_EXTRA_AMMO_ROWS = ['AC Ammo', 'LRM Ammo', 'SRM Ammo'] as const

export function defaultExtraAmmoBreakdown(): AmmoBreakdown {
  return { 'AC Ammo': 0, 'LRM Ammo': 0, 'SRM Ammo': 0 }
}

export function migrateExtraAmmoRows(source: AmmoBreakdown | undefined): AmmoBreakdown {
  const migrated = migrateAmmoBreakdown(source)
  const known = new Set(COMMON_AMMO_TYPES.map((type) => type.toLowerCase()))
  const next: AmmoBreakdown = {}
  for (const [type, tons] of Object.entries(migrated)) {
    const value = Number(tons) || 0
    const isOldKnown = known.has(type.toLowerCase())
    if (value !== 0 || !isOldKnown) next[type] = value
  }
  if (Object.keys(next).length === 0) return defaultExtraAmmoBreakdown()
  return next
}

export function customAmmoTypes(breakdown: AmmoBreakdown | undefined): string[] {
  const known = new Set(COMMON_AMMO_TYPES.map((type) => type.toLowerCase()))
  return Object.keys(breakdown || {}).filter((type) => !known.has(type.toLowerCase()))
}
