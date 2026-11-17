import { isOk, type Ok, type ReportData } from '../../types'
import { html, type Safe } from '../esc'
import { fmtInt } from '../format'
import type { Ctx } from '../ctx'
import { eyebrow, headline, lead, pageShell, unavailableNotice } from '../parts'
import { sourceFor } from '../source'
import { aiCount } from './p2'

type Ai = Ok<ReportData['aiCheck']>
type Answer = Ai['answers'][number]

function verdictText(c: Ctx, a: Answer): string {
  const v = c.d.narrative.aiCheck.verdicts.find(x => x.questionId === a.questionId && x.assistant.toLowerCase() === a.assistant.toLowerCase())
  if (v) return v.text
  if (a.named) return a.position ? `#${a.position}` : 'Named'
  return a.pickedInstead[0] ? `Picked ${a.pickedInstead[0]}` : 'Not mentioned'
}

function answerCell(c: Ctx, a: Answer | undefined): Safe {
  if (!a) return html`<div class="aic na"><div class="v">No answer</div></div>`
  const cls = a.named ? 'yes' : 'no'
  return html`<div class="aic ${cls}"><div class="v">${a.named ? 'Named you' : 'Not named'}</div><div class="s">${verdictText(c, a)}</div></div>`
}

function grid(c: Ctx, ai: Ai): Safe {
  const cols = `126pt repeat(${ai.assistants.length}, minmax(0, 1fr))`
  const head = ai.assistants.map(a => html`<div class="aih">${a}</div>`)
  const rows = ai.questions.map(q => html`<div class="aiq">“${q.text}”</div>${ai.assistants.map(a => answerCell(c, ai.answers.find(x => x.questionId === q.id && x.assistant === a)))}`)
  return html`<div class="aig" style="grid-template-columns:${cols}"><div></div>${head}${rows}</div>`
}

function summaryCard(c: Ctx): Safe {
  const cnt = aiCount(c)
  const big = cnt ? `${fmtInt(cnt.named)} of ${fmtInt(cnt.asked)}` : '—'
  const tone = cnt && cnt.named > 0 ? 'mint' : 'coral'
  return html`<div class="card"><div class="big ${tone}">${big}</div><p class="body">${c.d.narrative.aiCheck.focusSummary}</p></div>`
}

function whyCard(c: Ctx): Safe {
  const n = c.d.narrative.aiCheck
  return html`<div class="card"><div class="gt">${n.whyTitle}</div><p class="body">${n.whyBody}</p></div>`
}

export function page8(c: Ctx): Safe {
  const ai = c.d.aiCheck
  const eb = eyebrow(`AI search check · run ${c.date}`)
  const src = sourceFor(c, 8)
  if (!isOk(ai)) {
    return pageShell(c, 8, 'navy', html`${eb}${headline('We could not ask the AI assistants.')}${unavailableNotice('AI check', ai.reason)}`, src)
  }
  const n = c.d.narrative.aiCheck
  const body = html`${eb}${headline(n.headline)}${lead(n.intro)}${grid(c, ai)}
    <div class="aipair">${summaryCard(c)}${whyCard(c)}</div>`
  return pageShell(c, 8, 'navy', body, src)
}

