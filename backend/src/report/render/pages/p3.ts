import { cityNotRunLine, isOk, type Ok, type ReportData } from '../../types'
import { html, type Safe } from '../esc'
import { listAnd } from '../format'
import { labelOf, locationCount, type Ctx } from '../ctx'
import { eyebrow, headline, pageShell, pill, rankPill, unavailableNotice } from '../parts'
import { sourceFor } from '../source'

type St = Ok<ReportData['standing']>
type City = St['citySearches'][number]

const BAD_PACK = (): Safe => pill('Not in top 3', 'bad', true)
const BAD_SITE = (): Safe => pill('Not ranked', 'bad', true)
// The search showed no map pack: nothing was lost, so this is gold rather than the red of a miss.
const NO_PACK = (): Safe => pill('No map pack', 'mid', true)

// "Who wins instead": the map winners, then the organic leader, in the Spec's wording.
export function winsText(c: Ctx, r: City): string {
  const parts: string[] = []
  if (r.mapPosition === 1 && r.mapWinners.length === 0) parts.push('You lead the map')
  else if (r.mapWinners.length) parts.push(mapWinners(r))
  if (r.organicLeader) parts.push(organicLeader(c, r))
  return parts.length ? parts.join('; ') : '—'
}

function mapWinners(r: City): string {
  const names = r.mapWinners.map(w => (w.lookalike ? `${w.name} (not you)` : w.name))
  const only = r.mapWinners[0]
  if (r.mapWinners.length === 1 && only?.position) return `${names[0]} #${only.position} on the map`
  return `${listAnd(names)} on the map`
}

function organicLeader(c: Ctx, r: City): string {
  const lead = r.organicLeader
  if (!lead) return ''
  if (lead.kind === 'business') return `${lead.name} #1 below`
  if (lead.kind === 'directory') return `${lead.name} (a directory) #1 below`
  const o = c.d.otherNames
  const surface = isOk(o) ? o.items.find(i => i.name === lead.name)?.surfaces[0] : undefined
  return `a closed ${surface ? `${surface} ` : ''}listing at your suite #1 below`
}

const density = (n: number): string => (n <= 8 ? 'd1' : n <= 12 ? 'd2' : 'd3')

function doorRow(c: Ctx, r: St['doorSearches'][number], dense: boolean): Safe {
  const pos = r.position === null ? pill('Not ranked', 'bad', true) : rankPill(r.position)
  const name = labelOf(c, r.locationId)
  const text = dense ? html`<span class="nm">${name}</span><span class="sub">${r.treatment}</span>` : html`<div class="nm">${name}</div><div class="sub">${r.treatment}</div>`
  return html`<div class="tr"><div class="lc1">${text}</div><div class="lc2">${pos}</div></div>`
}

function cityRow(c: Ctx, r: City): Safe {
  const pack = r.noMapPack ? NO_PACK() : r.mapPosition === null ? BAD_PACK() : rankPill(r.mapPosition)
  const site = r.websiteBest === null ? BAD_SITE() : pill(`#${r.websiteBest}`, r.websiteBest <= 3 ? 'good' : 'mid')
  return html`<div class="tr pad"><div class="cc1"><span class="nm">${r.query}</span></div><div class="cc2">${pack}</div><div class="cc3">${site}</div><div class="cc4 wins">${winsText(c, r)}</div></div>`
}

// A company with no Google profile has no front door to search from: one honest line replaces the rows.
function noDoorRow(c: Ctx): Safe {
  const noProfile = c.d.meta.locations.every(l => l.profileUrl === null)
  const text = noProfile ? 'We could not match a Google profile, so there is no front door to search from.' : 'No front-door search returned a result.'
  return html`<div class="tr none"><div class="lc1"><span class="sub">${text}</span></div></div>`
}

function leftTable(c: Ctx, s: St): Safe {
  const many = locationCount(c) > 1
  const dense = s.doorSearches.length > 12
  const rows = s.doorSearches.length ? s.doorSearches.map(r => doorRow(c, r, dense)) : [noDoorRow(c)]
  return html`<div class="l ${density(s.doorSearches.length)}"><div class="label tl-label">${many ? 'From each front door' : 'From your front door'}</div>
    <div class="th"><div class="lc1">${many ? 'Location' : 'Business'} · search</div><div class="lc2">Maps</div></div>
    ${rows}</div>`
}

// The city half was not run: one honest line replaces the header and the rows.
function noCityTable(s: St): Safe {
  const line = cityNotRunLine(s.cityNotRun ?? 'no city search returned usable results')
  return html`<div class="r d1"><div class="label tl-label">Searched across each city</div>
    <div class="tr none"><div class="lc1"><span class="sub">${line}</span></div></div></div>`
}

function rightTable(c: Ctx, s: St): Safe {
  if (!s.citySearches.length) return noCityTable(s)
  return html`<div class="r ${density(s.citySearches.length)}"><div class="label tl-label">Searched across each city</div>
    <div class="th"><div class="cc1">Search</div><div class="cc2">Map pack</div><div class="cc3">Your website</div><div class="cc4">Who wins instead</div></div>
    ${s.citySearches.map(r => cityRow(c, r))}</div>`
}

export function page3(c: Ctx): Safe {
  const s = c.d.standing
  const src = sourceFor(c, 3)
  if (!isOk(s)) {
    const body = html`${eyebrow('Where you stand today')}${headline('We could not read your rankings.')}${unavailableNotice('Rankings', s.reason)}`
    return pageShell(c, 3, 'navy', body, src)
  }
  const body = html`${eyebrow('Where you stand today')}${headline(c.d.narrative.standing.headline)}
    <div class="two">${leftTable(c, s)}${rightTable(c, s)}</div>
    <div class="callout">${c.d.narrative.standing.callout}</div>`
  return pageShell(c, 3, 'navy', body, src)
}
