import { html, type Safe } from '../esc'
import type { Ctx } from '../ctx'
import { sourceFor } from '../source'
import { chips, coverShell, lines } from './cover'

export function page1(c: Ctx): Safe {
  const { cover } = c.d.narrative
  const body = html`<div class="cover-body" style="top:206pt">
    <div class="eyebrow">Prepared for ${c.d.meta.company.name} · ${c.dateLong}</div>
    <h1 class="h1">${lines(cover.headline)}<span class="gold">${cover.accent}</span></h1>
    <p class="cover-intro">${cover.intro}</p>
    <div class="chips">${chips(c)}</div></div>`
  return coverShell(c, 1, 342, body, sourceFor(c, 1))
}
