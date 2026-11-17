import { html, type Safe } from '../esc'
import type { Ctx } from '../ctx'
import { sourceFor } from '../source'
import { coverShell, lines } from './cover'

export function page13(c: Ctx): Safe {
  const { nextStep } = c.d.narrative
  const trio = c.d.staticContent.contact.map(b => html`<div class="it"><div class="t3">${b.title}</div><p class="body">${b.text}</p></div>`)
  const body = html`<div class="cover-body next-body" style="top:274pt;width:512pt">
    <div class="eyebrow">Next step</div>
    <h1 class="h1">${lines(nextStep.headline)}<span class="gold">${nextStep.accent}</span></h1>
    <p class="cover-intro">${nextStep.body}</p>
    <div class="trio">${trio}</div></div>`
  return coverShell(c, 13, 8, body, sourceFor(c, 13))
}
