import { html, type Safe } from '../esc'
import type { Ctx } from '../ctx'
import { eyebrow, headline, lead, pageShell } from '../parts'
import { sourceFor } from '../source'

type Study = Ctx['d']['staticContent']['proof']['caseStudies'][number]

const study = (s: Study): Safe =>
  html`<div class="cs"><span class="label">${s.client} · ${s.category}</span><div class="st">${s.stat}</div><p class="body">${s.text}</p></div>`

export function page12(c: Ctx): Safe {
  const p = c.d.staticContent.proof
  const body = html`${eyebrow('Proof')}${headline(p.headline)}${lead(p.intro)}
    <div class="cs3">${p.caseStudies.map(study)}</div>
    <div class="quote"><div class="q">“${p.quote.text}”</div><div class="a">${p.quote.attribution}</div></div>`
  return pageShell(c, 12, 'navy', body, sourceFor(c, 12))
}
