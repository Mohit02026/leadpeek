import type { EvalFailure } from '../types'
import { RUBRIC } from '../../ai/pitchRubric'
import { evalStatic } from '../../lib/pitchEval'
import { KIT_RULES, parsePage } from '../kit/kitLint'
import { copyCheck } from '../build/copyCheck'
import { availableFactKeys, fail, QaContext } from './context'
import { partAFailures } from './antiAi'
import { partBFailures } from './tells'
import { claimFailures } from './claims'
import { ledgerFailures } from './ledger'
import { fillerFailures } from './filler'
import { repeatedListFailures } from './repeatedList'
import { readPage } from './pageModel'
import { seoBaseline } from './seoBaseline'
import { seoGateFailures } from '../seo/gate'
import { sectionFailures, skeletonAllowed } from './sections'

// Everything that reads only the HTML: the static rubric, kitLint (per rule),
// the functional claims, anti-AI Parts A, B, C and E, the SEO baseline, and the
// copy validator when the context opts in.

function rubricFailures(html: string, ctx: QaContext): EvalFailure[] {
  const must = new Map(RUBRIC.map(c => [c.id, c.must]))
  const skeletonOk = ctx.brief ? skeletonAllowed(ctx.brief) : false
  // The brief's tier sets the section and word minimums (C7); no brief = tier A bar.
  return evalStatic(html, availableFactKeys(ctx.facts), { tier: ctx.brief?.tier }).filter(r => !r.ok).map(r => {
    // The generic skeleton is banned unless the chosen reference actually uses it.
    const allowed = r.id === 'tell-skeleton' && skeletonOk
    return fail(r.id, must.get(r.id) && !allowed ? 'block' : 'warn', r.detail)
  })
}

function lintFailures(html: string): EvalFailure[] {
  const page = parsePage(html)
  return Object.entries(KIT_RULES).flatMap(([id, rule]) => rule(page).map(f => fail(`kit-${id}`, 'block', f.message, { selector: f.selector })))
}

function copyFailures(html: string, ctx: QaContext): EvalFailure[] {
  if (!ctx.checkCopy) return []
  return copyCheck(html, ctx.facts).map(i => fail('copy-claim', 'block', `${i.kind}: "${i.text}" - ${i.message}`, i.selector ? { selector: i.selector } : {}))
}

export function staticFailures(html: string, ctx: QaContext): EvalFailure[] {
  return [
    ...rubricFailures(html, ctx), ...lintFailures(html), ...claimFailures(html, ctx.facts),
    ...partAFailures(html, ctx.facts, ctx.knownUrls), ...partBFailures(html), ...sectionFailures(html, ctx.brief),
    ...ledgerFailures(html, ctx.facts, ctx.ledger), ...seoBaseline(readPage(html)), ...seoGateFailures(html, ctx.facts), ...copyFailures(html, ctx), ...fillerFailures(html, ctx.facts), ...repeatedListFailures(html),
  ]
}
