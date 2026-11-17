import type { EvalFailure } from '../types'
import { fail } from './context'
import type { PageModel } from './pageModel'

// The ledger's baseline on-page checklist (anti-ai-qa.md Part E): title <= 60, meta
// <= 155, one H1, a logical outline, descriptive anchors. JSON-LD validity is checked
// with the property checks in claims.ts.

const WEAK_ANCHOR = /^(click here|read more|learn more|here|more|link|this page)$/i

export function seoBaseline(p: PageModel): EvalFailure[] {
  const out: EvalFailure[] = []
  if (!p.title) out.push(fail('seo-title', 'block', 'no <title>', { selector: 'title' }))
  else if (p.title.length > 60) out.push(fail('seo-title', 'block', `<title> is ${p.title.length} characters, max 60`, { selector: 'title' }))
  if (!p.meta) out.push(fail('seo-meta', 'block', 'no meta description', { selector: 'meta[name=description]' }))
  else if (p.meta.length > 155) out.push(fail('seo-meta', 'block', `meta description is ${p.meta.length} characters, max 155`, { selector: 'meta[name=description]' }))
  const ones = p.headings.filter(h => h.level === 1).length
  if (ones !== 1) out.push(fail('seo-h1', 'block', `${ones} H1 on the page, needs exactly one`, { selector: 'h1' }))
  const skip = p.headings.find((h, i) => i > 0 && h.level > p.headings[i - 1].level + 1)
  if (skip) out.push(fail('seo-outline', 'warn', `heading outline skips a level at H${skip.level} "${skip.text.slice(0, 40)}"`, { selector: `h${skip.level}` }))
  for (const l of p.links.filter(x => WEAK_ANCHOR.test(x.text.trim()))) out.push(fail('seo-anchors', 'warn', `link text "${l.text}" is not descriptive`, { selector: `a[href="${l.href}"]` }))
  return out
}
