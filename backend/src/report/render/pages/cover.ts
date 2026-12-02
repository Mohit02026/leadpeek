import { html, raw, type Safe } from '../esc'
import { fmtInt, plural, sentences } from '../format'
import { footer } from '../parts'
import type { Ctx } from '../ctx'

// Shared by page 1 and page 13: logo, concentric rings, full-bleed navy.

const LOGO = `<svg width="40" height="33" viewBox="0 0 40 33"><rect x="0" y="19" width="6" height="14" fill="#3E6FB5"/><rect x="8" y="12" width="6" height="21" fill="#4F83C9"/><path fill-rule="evenodd" d="M27 1 14 21h11.5v11H32V21h5v-5.5h-5V1zM25.5 8.5V15.5H20.6z" fill="#BC8F3D"/></svg>`

export function logo(c: Ctx): Safe {
  const name = c.d.staticContent.brand.name.split(' ')
  const first = name[0] ?? ''
  const rest = name.slice(1).join(' ')
  return html`<div class="logo">${raw(LOGO)}<div class="wm">${first.toUpperCase()}<b>${rest.toUpperCase()}</b></div></div>`
}

export function rings(cy: number): Safe {
  const circles = [[165, '#6F6446'], [115, '#85723F'], [64, '#3F5578']].map(([r, color]) => `<circle cx="526" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="0.8"/>`).join('')
  const dot = cy > 100 ? `<circle cx="526" cy="${cy}" r="9" fill="url(#dot)"/>` : ''
  return raw(`<svg class="rings" viewBox="0 0 612 792"><defs><radialGradient id="glow${cy}" cx="526" cy="${cy}" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#15335C"/><stop offset="1" stop-color="#0B1F3A"/></radialGradient><radialGradient id="dot"><stop offset="0" stop-color="#FFF6DC"/><stop offset=".55" stop-color="#EFE6D2"/><stop offset="1" stop-color="#EFE6D2" stop-opacity="0"/></radialGradient></defs><rect width="612" height="792" fill="url(#glow${cy})"/>${circles}${dot}</svg>`)
}

export function coverShell(c: Ctx, n: number, cy: number, body: Safe, source: string): Safe {
  return html`<section class="page navy cover${n === 13 ? ' last' : ''}" data-page="${n}">${rings(cy)}<div class="cover-top">${logo(c)}</div>${body}${footer(c, c.pos(n), source)}</section>`
}

export function lines(text: string): Safe[] {
  return sentences(text).map(l => html`<span>${l}</span>`)
}

function chipText(count: number, one: string, many: string): string | null {
  return count > 0 ? `${fmtInt(count)} ${plural(count, one, many)}` : null
}

// A counter of zero (a collector that failed) is left out rather than printed as "0 pages checked".
export function chips(c: Ctx): Safe[] {
  const k = c.d.cover
  const items = [
    chipText(k.searchesChecked, 'search checked live', 'searches checked live'),
    chipText(k.mapGrids, 'map grid', 'map grids'),
    chipText(k.aiAssistants, 'AI assistant tested', 'AI assistants tested'),
    chipText(k.pagesChecked, 'page checked', 'pages checked'),
  ]
  return items.filter((t): t is string => t !== null).map(t => html`<span class="chip">${t}</span>`)
}
