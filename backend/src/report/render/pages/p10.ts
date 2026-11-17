import type { PlanStep } from '../../types'
import { html, type Safe } from '../esc'
import { humanize } from '../format'
import type { Ctx } from '../ctx'
import { eyebrow, headline, lead, pageShell } from '../parts'
import { sourceFor } from '../source'

function step(c: Ctx, s: PlanStep, i: number, last: boolean): Safe {
  const n = c.d.narrative.plan.steps.find(x => x.key === s.key)
  const title = n?.title ?? humanize(s.key)
  return html`<div class="step"${last ? ' data-last' : ''}><span class="nd${i % 2 === 0 ? ' f' : ''}"></span><div class="when">${s.when}</div><div><div class="t3">${title}</div>${n && html`<p class="body">${n.detail}</p>`}</div></div>`
}

// No plan steps: the report found nothing to schedule, said once with what carries on.
function emptyPlan(): Safe {
  return html`<div class="notice"><span class="label">No fixes scheduled</span><p>This report found nothing that needs a dated fix. We would keep the monthly check running, so a name, a phone number or a ranking that drifts shows up early.</p></div>`
}

export function page10(c: Ctx): Safe {
  const n = c.d.narrative.plan
  const steps = c.d.plan.steps
  const head = steps.length ? n.headline : 'Nothing to fix first.'
  const intro = steps.length ? n.intro : 'Every check in this report came back without a finding that needs a dated step.'
  const list = steps.length ? html`<div class="tl">${steps.map((s, i) => step(c, s, i, i === steps.length - 1))}</div>` : emptyPlan()
  const body = html`${eyebrow('The plan')}${headline(head)}${lead(intro)}${list}`
  return pageShell(c, 10, 'navy', body, sourceFor(c, 10))
}
