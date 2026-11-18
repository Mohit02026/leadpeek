import type { EvalFailure, Facts } from '../types'
import { fail } from '../qa/context'
import { readPage } from '../qa/pageModel'
import { contentFailures } from './gateContent'
import { headFailures } from './gateHead'
import { imageFailures, linkFailures } from './gateMedia'
import { schemaFailures } from './gateSchema'
import { techFailures } from './gateTech'
import type { SeoMode } from './head'
import { content, headTags, metaBy } from './tags'

// The mechanical SEO gate: about 45 pass/fail checks, all block severity, no model involved.
// The six baseline checks (title and meta maximum, one H1, outline, anchors) stay in
// qa/seoBaseline.ts; this adds the rest. Zero failures is the only passing result.

export function detectMode(html: string): SeoMode {
  return /noindex/i.test(content(metaBy(headTags(html), 'name', 'robots')[0])) ? 'preview' : 'launch'
}

// expect: the variant this page is meant to be. A page whose robots tag says otherwise fails.
export function seoGateFailures(html: string, facts: Facts, expect?: SeoMode): EvalFailure[] {
  const p = readPage(html)
  const found = detectMode(html)
  const mode = expect ?? found
  const mismatch = expect && expect !== found ? [fail('seo-variant', 'block', `expected the ${expect} variant but the robots tag makes it ${found}`)] : []
  return [...mismatch, ...headFailures(html, p, facts, mode), ...contentFailures(p, facts), ...imageFailures(p), ...linkFailures(p), ...schemaFailures(p, facts), ...techFailures(html, p)]
}

export function gateSummary(failures: EvalFailure[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const f of failures) out[f.check] = (out[f.check] ?? 0) + 1
  return out
}
