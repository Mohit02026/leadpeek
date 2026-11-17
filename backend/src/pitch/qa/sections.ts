import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import type { DesignBrief, EvalFailure } from '../types'
import { allElements, El, parseHtml } from '../kit/htmlReader'
import { fail } from './context'
import { fullText } from './antiAi'

// anti-ai-qa.md Part C: do the sections on the page match the DesignBrief section map
// (kinds, order, interactions), and may the generic skeleton appear at all.

type Kind = DesignBrief['sections'][number]['kind']

const KEYWORDS: Array<[Kind, RegExp]> = [
  ['faq', /faq|questions|\bask\b/i], ['reviews', /review|testimonial|customers (wrote|say)|what .* said/i],
  ['areas', /\barea|where we|locations?\b|we serve|serving/i], ['services', /service|what we (fix|do|wire|offer)|treatments|work we do/i],
  ['gallery', /gallery|portfolio|projects|our work/i], ['about', /\babout\b|story|who we|specialty|team/i],
  ['contact', /contact|call us|get in touch|something .*\? ?call|book/i], ['proof', /proof|glance|numbers|stats|at a glance/i],
]

// Kind of one top-level section from its id, classes, aria-label and heading text.
export function classify(el: El, first: boolean): Kind | null {
  const heading = allElements(el).find(c => /^h[12]$/.test(c.tag))
  const labelledBy = el.attrs['aria-labelledby'] ? allElements(el).find(c => c.attrs.id === el.attrs['aria-labelledby']) : undefined
  const hay = [el.attrs.id, el.classes.join(' '), el.attrs['aria-label'], labelledBy ? fullText(labelledBy) : '', heading ? fullText(heading) : ''].join(' ')
  if (allElements(el).some(c => c.tag === 'h1')) return 'hero'
  const hit = KEYWORDS.find(([, re]) => re.test(hay))
  if (hit) return hit[0]
  return first ? 'hero' : null
}

// A section whose id is a section-map row id is that row's kind (the builder roots every
// block at its row id). Headings alone misread a proof block headed "Client reviews" (C7).
export function pageSections(html: string, brief?: DesignBrief): Array<{ kind: Kind | null; el: El }> {
  const els = allElements(parseHtml(html))
  const main = els.find(e => e.tag === 'main')
  const top = (main ? main.children : els.filter(e => e.tag === 'section')).filter(e => e.tag === 'section' || e.tag === 'div')
  const byId = new Map((brief?.sections ?? []).map(r => [r.id, r.kind]))
  const kindOf = (el: El, i: number): Kind | null => byId.get(el.attrs.id ?? '') ?? classify(el, i === 0)
  const list: Array<{ kind: Kind | null; el: El }> = top.filter(e => e.tag === 'section').map((el, i) => ({ kind: kindOf(el, i), el }))
  if (els.some(e => e.tag === 'header')) list.unshift({ kind: 'header', el: els.find(e => e.tag === 'header') as El })
  if (els.some(e => e.tag === 'footer')) list.push({ kind: 'footer', el: els.find(e => e.tag === 'footer') as El })
  return list
}

function adherence(html: string, brief: DesignBrief): EvalFailure[] {
  const found = pageSections(html, brief)
  const kinds = found.map(s => s.kind)
  const out: EvalFailure[] = []
  for (const row of brief.sections) {
    if (!kinds.includes(row.kind)) out.push(fail('section-map', 'block', `section map row "${row.id}" (${row.kind}, ${row.referenceMove}) is not on the page`, { selector: `section#${row.id}` }))
    if (row.interaction && !html.includes(`data-ix="${row.interaction}"`)) out.push(fail('section-map', 'block', `row "${row.id}" names interaction ${row.interaction} but it is not on the page`, { selector: `[data-ix="${row.interaction}"]` }))
  }
  const mapped = brief.sections.map(r => r.kind)
  const order = kinds.filter((k): k is Kind => k !== null && mapped.includes(k))
  const want = mapped.filter(k => order.includes(k))
  if (order.join() !== want.join()) out.push(fail('section-order', 'warn', `sections run ${order.join(' > ')}, the map says ${want.join(' > ')}`))
  const extra = found.filter(s => s.kind === null).length
  if (extra) out.push(fail('section-extra', 'warn', `${extra} section(s) match no row of the section map`))
  return out
}

// Teardown flag from the reference library; unknown reference = the skeleton is not allowed.
function skeletonAllowed(brief: DesignBrief): boolean {
  return brief.references.some(r => {
    const file = join(__dirname, '..', 'references', `${r.id}.json`)
    return existsSync(file) && (JSON.parse(readFileSync(file, 'utf8')) as { usesDefaultSkeleton?: boolean }).usesDefaultSkeleton === true
  })
}

export function sectionFailures(html: string, brief?: DesignBrief): EvalFailure[] {
  return brief ? adherence(html, brief) : []
}

export { skeletonAllowed }
