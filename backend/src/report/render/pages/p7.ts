import { isOk } from '../../types'
import { html, type Safe } from '../esc'
import { fmtInt } from '../format'
import { focusLocation, labelOf, type Ctx } from '../ctx'
import { eyebrow, headline, pageShell, unavailableNotice } from '../parts'
import { sourceFor } from '../source'
import { chart, type Bar } from './bars'

const MAX_BARS = 14

function numberCard(big: string, tone: string, text: string): Safe {
  return html`<div class="card"><div class="big ${tone}">${big}</div><p class="body">${text}</p></div>`
}

function backlinkCards(c: Ctx): Safe {
  const b = c.d.backlinks
  const n = c.d.narrative.backlinks
  if (!isOk(b)) return html`<div style="margin-bottom:18pt">${unavailableNotice('Backlinks', b.reason)}</div>`
  const look = b.lookalikeDomain
  const second = !b.listRead
    ? numberCard('—', 'mute', `List unavailable. We could not read the list of sites linking to ${c.d.meta.company.domain}, so we make no claim about lookalike domains.`)
    : look
      ? numberCard(fmtInt(look.links), 'coral', n.lookalikeText)
      : numberCard('0', 'mint', `We found no lookalike domain among the sites linking to ${c.d.meta.company.domain}.`)
  return html`<div class="bigcards">${numberCard(fmtInt(b.overview.referringDomains), 'gold', n.authorityText)}${second}</div>`
}

// Written text can say "none found"; with no list read that is not something we know, so the page says so itself.
const whatYouHave = (c: Ctx, listRead: boolean): string =>
  listRead ? c.d.narrative.backlinks.whatYouHave : 'List unavailable, so we make no claim about directories that link to you.'

function volumeBars(c: Ctx): { bars: Bar[]; hidden: number } {
  const v = c.d.volumes
  if (!isOk(v)) return { bars: [], hidden: 0 }
  const focusId = v.share?.focusLocationId ?? focusLocation(c)?.id
  const rows = v.rows.filter((r): r is typeof r & { volume: number } => r.volume !== null).sort((a, b) => b.volume - a.volume)
  const bars = rows.slice(0, MAX_BARS).map(r => ({ label: r.query, value: r.volume, text: fmtInt(r.volume), kind: r.locationId === focusId ? 'hou' : 'oth' }))
  return { bars, hidden: Math.max(0, rows.length - MAX_BARS) }
}

function volumeChart(c: Ctx): Safe {
  const v = c.d.volumes
  if (!isOk(v)) return unavailableNotice('Search volumes', v.reason)
  const { bars, hidden } = volumeBars(c)
  if (!bars.length) return unavailableNotice('Search volumes', 'none of the searches returned a volume')
  const focusId = v.share?.focusLocationId ?? focusLocation(c)?.id
  const label = `Monthly Google searches, by keyword (red = ${labelOf(c, focusId ?? '')})`
  const more = hidden ? html`<p class="body" style="margin-top:-6pt">${`${fmtInt(hidden)} smaller searches are not drawn.`}</p>` : ''
  return html`${chart(label, bars, 77, true)}${more}`
}

function bothMissing(c: Ctx): boolean {
  return !isOk(c.d.backlinks) && !isOk(c.d.volumes)
}

export function page7(c: Ctx): Safe {
  const n = c.d.narrative.backlinks
  const eb = eyebrow('Your backlinks and where the searches are')
  const head = bothMissing(c) ? 'We could not read backlinks or searches.' : n.headline
  const next = isOk(c.d.backlinks)
    ? html`<div class="pair"><div><div class="t3">What you have</div><p class="body">${isOk(c.d.backlinks) ? whatYouHave(c, c.d.backlinks.listRead) : ''}</p></div><div><div class="t3">What’s next</div><p class="body">${n.whatsNext}</p></div></div>`
    : ''
  const body = html`<div class="fill fill-7"><div class="grp">${eb}${headline(head)}</div><div class="grp">${backlinkCards(c)}</div><div class="grp">${volumeChart(c)}</div>${next}</div>`
  return pageShell(c, 7, 'navy', body, sourceFor(c, 7))
}
