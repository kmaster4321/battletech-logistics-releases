import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { unitExpandedTitle } from '@shared/display'
import { UNIT_TYPE_LABELS, UNIT_TYPES, type Campaign, type CampaignUnit, type Force } from '@shared/types'
import { formatUnitTonnage } from '@shared/weightClass'
import { computeForceTotals, formatAmmoBreakdown, formatNumber } from '@shared/totals'

export async function generateRosterPdf(
  campaign: Campaign,
  options: {
    appendUnitPdfs: boolean
    readPdf: (storedName: string) => Promise<ArrayBuffer>
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.TimesRoman)
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold)
  const pageSize: [number, number] = [792, 612]
  let page = doc.addPage(pageSize)
  let y = 580

  const ensure = (needed = 16) => {
    if (y < 36 + needed) {
      page = doc.addPage(pageSize)
      y = 580
    }
  }

  const draw = (text: string, size = 10, useBold = false) => {
    ensure(size + 6)
    page.drawText(text.slice(0, 140), {
      x: 36,
      y,
      size,
      font: useBold ? bold : font,
      color: rgb(0.12, 0.1, 0.08)
    })
    y -= size + 5
  }

  draw('BATTLETECH LOGISTICS — CAMPAIGN ROSTER', 16, true)
  draw(`Campaign: ${campaign.name}`, 12, true)
  draw(`Generated: ${new Date().toLocaleString()}`, 10)
  y -= 6

  for (const force of campaign.forces) {
    drawForce(force)
  }

  draw('CAMPAIGN SUPPLIES', 13, true)
  if (campaign.supplies.length === 0) draw('No supplies recorded.')
  for (const supply of campaign.supplies) {
    draw(
      `${supply.category} | ${supply.name} | ${supply.tonnage} t | ${supply.location} | ${supply.description || ''}`
    )
  }

  if (options.appendUnitPdfs) {
    for (const force of campaign.forces) {
      for (const unit of force.units) {
        for (const att of unit.pdfAttachments || []) {
          try {
            const bytes = await options.readPdf(att.storedName)
            const src = await PDFDocument.load(bytes)
            const pages = await doc.copyPages(src, src.getPageIndices())
            for (const copied of pages) doc.addPage(copied)
          } catch {
            const fail = doc.addPage(pageSize)
            fail.drawText(`Could not append ${att.filename} for ${unit.name}`, {
              x: 36,
              y: 560,
              size: 12,
              font
            })
          }
        }
      }
    }
  }

  return doc.save()

  function drawForce(force: Force) {
    const totals = computeForceTotals(force)
    draw(`FORCE: ${force.name}`, 13, true)
    draw(
      `Grand totals — Units: ${totals.grand.count}  Tons: ${formatNumber(totals.grand.tonnage)}  Cost: ${formatNumber(totals.grand.cost, 0)}  BV: ${formatNumber(totals.grand.bv, 0)}`
    )
    draw(
      `Armor t: ${formatNumber(totals.grand.armorTonnage)}  Armor pts: ${formatNumber(totals.grand.armorPointsTotal, 0)}  Ammo t: ${formatNumber(totals.grand.ammoTonnage)}`
    )
    draw(`Ammo by type: ${formatAmmoBreakdown(totals.grand.ammoBreakdown)}`)
    draw(
      `Crew/Troopers — Tanks: ${totals.tankCrew}  Battle Armor: ${totals.battleArmorTroopers}  Infantry: ${totals.infantryTroopers}`
    )

    for (const type of UNIT_TYPES) {
      const units = force.units.filter((u) => u.type === type)
      if (units.length === 0) continue
      const t = totals.byType[type]
      draw(`${UNIT_TYPE_LABELS[type]} (${units.length}) — ${formatNumber(t.tonnage)} t, BV ${formatNumber(t.bv, 0)}`, 11, true)
      for (const unit of units) {
        draw(`  ${formatRosterUnitLine(unit)}`)
      }
    }
    y -= 8
  }
}

export function formatRosterUnitLine(unit: CampaignUnit): string {
  const count = unit.numberOfUnits > 0 ? unit.numberOfUnits : 1
  return `${unitExpandedTitle(unit)} | Units ${count} | ${formatUnitTonnage(unit.type, unit.tonnage)} t | BV ${unit.bv} | Cost ${unit.cost} | Loc ${unit.storageLocation} | ${unit.weaponry}`
}
