import type { Measurement } from '../../types'
import { html, type Safe } from '../esc'
import type { Ctx } from '../ctx'
import { eyebrow, headline, lead, pageShell } from '../parts'
import { sourceFor } from '../source'

const row = (m: Measurement): Safe =>
  html`<div class="mr"><div>${m.label}</div><div>${m.today}</div><div>${m.target}</div></div>`

function table(c: Ctx): Safe {
  const rows = c.d.measurements
  if (!rows.length) {
    return html`<div class="notice"><span class="label">Nothing to track yet</span><p>No measurements were set for this report.</p></div>`
  }
  return html`<div class="mt"><div class="mh"><div>What we track</div><div>Today</div><div>Target</div></div>${rows.map(row)}</div>`
}

// Static blocks first, then the two blocks that carry this client's data.
function howWeWork(c: Ctx): Safe {
  const m = c.d.narrative.measurements
  const blocks = [
    ...c.d.staticContent.howWeWork,
    { title: m.riskTitle, text: m.riskText },
    { title: 'What we need from you', text: m.needsFromYou },
  ]
  return html`<div class="hw">${blocks.map(b => html`<div class="c"><div class="t3">${b.title}</div><p class="body">${b.text}</p></div>`)}</div>`
}

export function page11(c: Ctx): Safe {
  const h = c.d.staticContent.howYouKnow
  const body = html`${eyebrow('How you’ll know it’s working')}${headline(h.headline)}${lead(h.intro)}${table(c)}
    <p class="fine">${h.disclaimer}</p><div class="label">How we work</div>${howWeWork(c)}`
  return pageShell(c, 11, 'pale', body, sourceFor(c, 11))
}
