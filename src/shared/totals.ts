import { UNIT_TYPES, type AmmoBreakdown, type CampaignUnit, type Force, type ForceTotals, type TypeTotals, type UnitType } from './types'

function emptyTypeTotals(): TypeTotals {
  return {
    count: 0,
    tonnage: 0,
    cost: 0,
    bv: 0,
    armorTonnage: 0,
    armorPointsTotal: 0,
    ammoTonnage: 0,
    ammoBreakdown: {}
  }
}

export function unitMultiplier(unit: { numberOfUnits?: number }): number {
  const n = Number(unit.numberOfUnits)
  return Number.isFinite(n) && n > 0 ? n : 1
}

export function addAmmo(target: AmmoBreakdown, source: AmmoBreakdown | undefined, multiplier = 1): void {
  if (!source) return
  for (const [type, tons] of Object.entries(source)) {
    const value = Number(tons)
    if (!type || !Number.isFinite(value)) continue
    target[type] = (target[type] || 0) + value * multiplier
  }
}

function addUnitToTotals(totals: TypeTotals, unit: CampaignUnit): void {
  const m = unitMultiplier(unit)
  totals.count += m
  totals.tonnage += (Number(unit.tonnage) || 0) * m
  totals.cost += (Number(unit.cost) || 0) * m
  totals.bv += (Number(unit.bv) || 0) * m
  totals.armorTonnage += (Number(unit.armorTonnage) || 0) * m
  totals.armorPointsTotal += (Number(unit.armorPointsTotal) || 0) * m
  totals.ammoTonnage += (Number(unit.ammoTonnage) || 0) * m
  addAmmo(totals.ammoBreakdown, unit.ammoBreakdown, m)
}

export function computeForceTotals(force: Force): ForceTotals {
  const byType = {} as Record<UnitType, TypeTotals>
  for (const type of UNIT_TYPES) byType[type] = emptyTypeTotals()
  const grand = emptyTypeTotals()
  let tankCrew = 0
  let battleArmorTroopers = 0
  let infantryTroopers = 0

  for (const unit of force.units) {
    addUnitToTotals(byType[unit.type], unit)
    addUnitToTotals(grand, unit)
    const m = unitMultiplier(unit)
    if (unit.type === 'tank') tankCrew += (Number(unit.crewCount) || 0) * m
    if (unit.type === 'battleArmor') battleArmorTroopers += (Number(unit.totalTroopers) || 0) * m
    if (unit.type === 'infantry') infantryTroopers += (Number(unit.totalTroopers) || 0) * m
  }

  return { byType, grand, tankCrew, battleArmorTroopers, infantryTroopers }
}

export function ammoBreakdownRows(breakdown: AmmoBreakdown | undefined): Array<{ type: string; tons: number }> {
  return Object.entries(breakdown || {})
    .filter(([, tons]) => Number(tons))
    .map(([type, tons]) => ({ type, tons: Number(tons) || 0 }))
    .sort((a, b) => a.type.localeCompare(b.type, undefined, { numeric: true, sensitivity: 'base' }))
}

export function ammoBreakdownTotal(breakdown: AmmoBreakdown | undefined): number {
  return ammoBreakdownRows(breakdown).reduce((sum, row) => sum + row.tons, 0)
}

export function formatAmmoBreakdown(breakdown: AmmoBreakdown): string {
  const entries = ammoBreakdownRows(breakdown)
  if (entries.length === 0) return '—'
  return entries.map((row) => `${row.type}: ${roundTons(row.tons)} t`).join('; ')
}

export function roundTons(value: number): string {
  return (Math.round(value * 1000) / 1000).toString()
}

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '0'
  return value.toLocaleString(undefined, { maximumFractionDigits: digits })
}
