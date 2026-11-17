import { isOk, type Ok, type ReportData } from '../../types'
import { html, type Safe } from '../esc'
import { firstSentence, fmtInt } from '../format'
import { labelOf, type Ctx } from '../ctx'
import { eyebrow, headline, pageShell, unavailableNotice } from '../parts'
import { sourceFor } from '../source'

type LocationGrid = Ok<ReportData['grids']>['grids'][number]

// Columns per row and the widest the row may grow: one or two grids stay at a readable size.
const LAYOUT: Record<number, { cols: number; max: number }> = { 1: { cols: 1, max: 250 }, 2: { cols: 2, max: 480 }, 3: { cols: 3, max: 512 }, 4: { cols: 2, max: 440 } }

function cell(p: number | null, off: boolean, centre: boolean): Safe {
  const ctr = centre ? ' ctr' : ''
  if (off) return html`<div class="gc off">off view</div>`
  if (p === null) return html`<div class="gc nil${ctr}">–</div>`
  const cls = p === 1 ? 'r1' : p <= 3 ? 'r3' : 'r4'
  return html`<div class="gc ${cls}${ctr}">#${p}</div>`
}

function gridCells(g: LocationGrid): Safe[] {
  return g.cells.flatMap((row, r) => row.map((p, col) => cell(p, g.offViewColumns[col] ?? false, r === 2 && col === 2)))
}

function caption(c: Ctx, g: LocationGrid): Safe {
  const given = c.d.narrative.grids.captions.find(x => x.locationId === g.locationId)?.text
  const text = given ?? `Top 3 at ${fmtInt(g.top3)} of ${fmtInt(g.counted)}. Points ${g.spacingKm} km apart.`
  const { first, rest } = firstSentence(text)
  return html`<p class="gcap"><b>${first}</b> ${rest}</p>`
}

function gridBlock(c: Ctx, g: LocationGrid): Safe {
  return html`<div class="gcol"><div class="gt">${labelOf(c, g.locationId)}</div><div class="g5">${gridCells(g)}</div>${caption(c, g)}</div>`
}

function legend(grids: LocationGrid[]): Safe {
  const off = grids.some(g => g.offViewColumns.some(Boolean))
  const nil = grids.some(g => g.cells.some(row => row.some((p, col) => p === null && !g.offViewColumns[col])))
  const item = (color: string, text: string): Safe => html`<span><i style="background:${color}"></i>${text}</span>`
  return html`<div class="legend">${item('#2E8B66', '#1')}${item('#7DDDB8', '#2 to #3')}${item('#DDB863', '#4 or lower')}${off && item('#1A2E4F', 'Off view, not counted')}${nil && item('#22385C', 'Not in the results')}</div>`
}

export function page4(c: Ctx): Safe {
  const g = c.d.grids
  const src = sourceFor(c, 4)
  if (!isOk(g)) {
    const body = html`${eyebrow('How far your map visibility reaches')}${headline('We could not read your map grids.')}${unavailableNotice('Map grids', g.reason)}`
    return pageShell(c, 4, 'navy', body, src)
  }
  const lay = LAYOUT[g.grids.length] ?? LAYOUT[3]
  const intro = 'Each square is a real Google Maps search, with the location in the outlined center. The number is where you ranked there. Green is #1, light green #2 to #3, gold #4 or lower.'
  const body = html`${eyebrow('How far your map visibility reaches')}${headline(c.d.narrative.grids.headline)}
    <p class="lead">${intro}</p>
    <div class="grids" style="grid-template-columns:repeat(${lay?.cols ?? 3}, minmax(0, 1fr));max-width:${lay?.max ?? 512}pt">${g.grids.map(x => gridBlock(c, x))}</div>${legend(g.grids)}
    <p class="closing">${c.d.narrative.grids.closing}</p>`
  return pageShell(c, 4, 'navy', body, src)
}
