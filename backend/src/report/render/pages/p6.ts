import { isOk, type Ok, type ReportData } from '../../types'
import { html, type Safe } from '../esc'
import { fmtInt } from '../format'
import { type Ctx } from '../ctx'
import { eyebrow, headline, lead, pageShell, textBox, twoCol, unavailableNotice } from '../parts'
import { sourceFor } from '../source'
import { chart, type Bar } from './bars'

type Rows = Ok<ReportData['profiles']>['rows']

// Our rows and every distinct rival, one bar each, longest first; rivals are grey, ours red.
function reviewBars(rows: Rows): Bar[] {
  const bars: Bar[] = rows.map(r => ({ label: r.label, value: r.reviews, text: `${fmtInt(r.reviews)} · ${r.rating}`, kind: 'you', you: true }))
  const seen = new Set<string>()
  for (const r of rows) {
    const v = r.rival
    if (!v) continue
    const label = v.area ? `${v.name} (${v.area})` : v.name
    if (seen.has(label)) continue
    seen.add(label)
    bars.push({ label, value: v.reviews, text: `${fmtInt(v.reviews)} · ${v.rating}`, kind: 'riv' })
  }
  return bars.sort((a, b) => b.value - a.value)
}

// An unknown count (null) has no bar to draw: it sits last with "not shown", never as a zero.
function oneStarBars(rows: Rows): Bar[] {
  const known = rows.flatMap(r => (r.oneStar === null ? [] : [{ label: r.label, value: r.oneStar, text: fmtInt(r.oneStar), kind: 'you', you: true }]))
  const unknown = rows.filter(r => r.oneStar === null).map(r => ({ label: r.label, value: 0, text: 'not shown', kind: 'you', you: true }))
  return [...known.sort((a, b) => b.value - a.value), ...unknown]
}

function chartLabel(rows: Rows): string {
  return rows.length > 1
    ? 'Review count and rating: your locations and the biggest profile in each door search'
    : 'Review count and rating: your location and the biggest profile in its door search'
}

function charts(rows: Rows): Safe {
  return html`${chart(chartLabel(rows), reviewBars(rows), 72, true)}<div class="sp"></div>${chart('One-star reviews by location', oneStarBars(rows), 72, true)}`
}

export function page6(c: Ctx): Safe {
  const p = c.d.profiles
  const src = sourceFor(c, 6)
  const eb = eyebrow('Your Google profiles')
  if (!isOk(p)) {
    return pageShell(c, 6, 'pale', html`${eb}${headline('We could not read your Google profiles.')}${unavailableNotice('Google profiles', p.reason)}`, src)
  }
  const n = c.d.narrative.profiles
  const body = html`<div class="fill fill-6"><div class="grp">${eb}${headline(n.headline)}${lead(n.intro)}</div><div class="grp">${charts(p.rows)}</div>${twoCol(textBox('Your profiles', n.yourProfiles, true), textBox('What we’d do', n.whatWeWouldDo, true))}</div>`
  return pageShell(c, 6, 'pale', body, src)
}
