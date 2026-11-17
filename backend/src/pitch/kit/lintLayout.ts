import type { LintFailure } from './kitLint'
import type { Applied, ParsedPage } from './page'
import { splitTop, isDarkMedia } from './cssReader'
import type { El } from './htmlReader'
import { MAX_PADDINGS } from './typeScale'

// Layout rules: one text edge, at most three section paddings (--pad-1..--pad-3).

const BLOCK = new Set(['div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'figure', 'nav', 'header', 'footer', 'section', 'article', 'main', 'aside', 'form', 'dl'])
const ZERO = /^0(px|rem|em|%)?$/i

export function sectionElements(p: ParsedPage): El[] {
  const sections = p.elements.filter(e => e.tag === 'section')
  if (sections.length) return sections
  return p.elements.find(e => e.tag === 'main')?.children ?? []
}

const tokens = (value: string): string[] => splitTop(value, ' ')
const norm = (v: string): string => v.replace(/\s+/g, ' ').trim().toLowerCase()

function verticalPads(d: Applied): string[] {
  const t = tokens(d.value)
  if (d.prop === 'padding') return [t[0], t[2] ?? t[0]]
  if (d.prop === 'padding-block') return [t[0], t[1] ?? t[0]]
  if (d.prop === 'padding-top' || d.prop === 'padding-bottom') return [d.value]
  return []
}

function leftPad(d: Applied): string | null {
  const t = tokens(d.value)
  if (d.prop === 'padding') return t.length === 4 ? t[3] : (t[1] ?? t[0])
  if (d.prop === 'padding-inline' || d.prop === 'padding-left' || d.prop === 'padding-inline-start') return t[0]
  return null
}

const live = (p: ParsedPage, el: El): Applied[] => p.declsFor(el).filter(d => !d.pseudo && !isDarkMedia(d.media))

export function sectionPadding(p: ParsedPage): LintFailure[] {
  const values = new Map<string, string>()
  for (const el of sectionElements(p)) {
    for (const d of live(p, el)) {
      for (const v of verticalPads(d).map(norm)) if (v && !ZERO.test(v) && !values.has(v)) values.set(v, d.selector)
    }
  }
  if (values.size <= MAX_PADDINGS) return []
  return [{ rule: 'section-padding', message: `${values.size} section padding values (max ${MAX_PADDINGS}): ${[...values.keys()].join(', ')}`, selector: [...values.values()].join(', ') }]
}

// Text containers whose left padding sets the page's text edge: every
// section, header and footer, plus their direct block children.
function edgeElements(p: ParsedPage): El[] {
  const frames = p.elements.filter(e => e.tag === 'section' || e.tag === 'header' || e.tag === 'footer')
  const kids = frames.flatMap(f => f.children.filter(c => BLOCK.has(c.tag)))
  return [...new Set([...frames, ...kids])]
}

export function textEdge(p: ParsedPage): LintFailure[] {
  const values = new Map<string, string>()
  for (const el of edgeElements(p)) {
    for (const d of live(p, el)) {
      const v = leftPad(d)
      if (v && !ZERO.test(v) && !values.has(norm(v))) values.set(norm(v), d.selector)
    }
  }
  if (values.size <= 1) return []
  const list = [...values].map(([v, s]) => `${v} (${s})`).join(', ')
  return [{ rule: 'text-edge', message: `${values.size} different left text edges: ${list}` }]
}
