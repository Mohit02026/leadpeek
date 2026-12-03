import { isOk, type Ok, type ReportData } from '../../types'
import { html, join, raw, type Safe } from '../esc'
import { fmtInt, plural } from '../format'
import { labelOf, type Ctx } from '../ctx'
import { eyebrow, headline, lead, pageShell, unavailableNotice } from '../parts'
import { sourceFor } from '../source'

type Item = Ok<ReportData['otherNames']>['items'][number]

// One surface prints as is; two or more drop the leading "Google " and join with "and".
function surfaces(item: Item): string {
  if (item.surfaces.length === 1) return item.surfaces[0] ?? ''
  return item.surfaces.map(s => s.replace(/^Google /, '')).join(' and ')
}

// Used when the narrative has no card text for this item: only fields, no claims about ownership.
function fallbackText(item: Item): string {
  const bits = [item.address, item.phone, item.reviews === null ? null : `${fmtInt(item.reviews)} ${plural(item.reviews, 'review', 'reviews')}`].filter((x): x is string => !!x)
  return bits.length ? `${bits.join(', ')}.` : 'Tied to your address, phone or brand.'
}

// A domain has no space to wrap at, so the name may break only after a dot. Each piece is still escaped.
const breakAfterDots = (name: string): Safe => join(name.split(/(?<=\.)/).flatMap((s, i) => (i ? [raw('<wbr>'), s] : [s])))

// Long names print one size smaller so a domain like NEPAPESTCONTROL.COM stays on one line in a card.
const LONG_NAME = 14

function card(c: Ctx, item: Item): Safe {
  const text = c.d.narrative.otherNames.cards.find(x => x.id === item.id)?.text ?? fallbackText(item)
  const title = item.name.length > LONG_NAME ? 't3 card-name-long' : 't3'
  return html`<div class="card2"><span class="label">${labelOf(c, item.locationId)} · ${surfaces(item)}</span><div class="${title}">${breakAfterDots(item.name)}</div><p class="body">${text}</p></div>`
}

function whyPanel(c: Ctx): Safe {
  const n = c.d.narrative.otherNames
  return html`<div class="panel why"><span class="label">Why it matters</span><div class="t3">${n.whyHeadline}</div><p class="body">${n.whyBody}</p></div>`
}

const NONE_WHY = 'Local search runs on one consistent name, address and phone. Keeping them identical everywhere is what stops another name borrowing your trust.'

// Nothing found: said once, with what was searched, so it is never read as "nothing checked".
function nothingFound(c: Ctx, brandSearch: string, notes: string[]): Safe {
  const searched = `We searched Google Maps and Google results by your phone, your address and your brand name (“${brandSearch}”). We found no duplicate profiles, closed listings or lookalike businesses.`
  const open = notes.length ? ` Not completed: ${notes.join('; ')}.` : ''
  return html`<div class="cards3"><div class="card2" style="grid-column:1/-1;min-height:0"><span class="label">Checked</span><div class="t3">Nothing found</div><p class="body">${searched + open}</p></div></div>
    <div class="panel why"><span class="label">Why we check</span><p class="body">${NONE_WHY}</p></div>`
}

export function page5(c: Ctx): Safe {
  const o = c.d.otherNames
  const src = sourceFor(c, 5)
  const eb = eyebrow('The real problem')
  if (!isOk(o)) {
    return pageShell(c, 5, 'pale', html`${eb}${headline('We could not check for other names.')}${unavailableNotice('Other names', o.reason)}`, src)
  }
  if (o.items.length === 0) {
    const body = html`${eb}${headline('No other names found at your doors.')}${nothingFound(c, o.brandSearch, o.notes ?? [])}`
    return pageShell(c, 5, 'pale', body, src)
  }
  const body = html`${eb}${headline(c.d.narrative.otherNames.headline)}${lead(c.d.narrative.otherNames.intro)}
    <div class="cards3">${o.items.map(i => card(c, i))}</div>${whyPanel(c)}`
  return pageShell(c, 5, 'pale', body, src)
}
