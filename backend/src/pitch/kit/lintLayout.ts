import type { LintFailure } from './kitLint'
import type { Applied, ParsedPage } from './page'
import { splitTop, isDarkMedia } from './cssReader'
import type { El } from './htmlReader'
import { MAX_PADDINGS } from './typeScale'

// Layout rules: one text edge, at most three section paddings (--pad-1..--pad-3).

const BLOCK = new Set(['div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'figure', 'nav', 'header', 'footer', 'section', 'article', 'main', 'aside', 'form', 'dl'])
const ZERO = /^0(px|rem|em|%)?$/i
const MAX_PHONE_EDGE = 28

export function sectionElements(p: ParsedPage): El[] {
  const sections = p.elements.filter(e => e.tag === 'section')
  if (sections.length) return sections
  return p.elements.find(e => e.tag === 'main')?.children ?? []
}

const tokens = (value: string): string[] => splitTop(value, ' ')
// var(--pad-3, var(--pad-1)) and var(--pad-3) are the same token, so they count as one value.
const norm = (v: string): string => v.replace(/var\(\s*(--pad-\d)\s*,\s*var\([^)]*\)\s*\)/gi, 'var($1)').replace(/\s+/g, ' ').trim().toLowerCase()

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

// The page edge on a phone is at most 28px. A 80px minimum (a desktop margin scaled down) left a 216px text
// column on a 390px screen. Reads the first length of the --edge clamp, or a plain --edge length.
export function phoneEdgeRule(p: ParsedPage): LintFailure[] {
  const v = (p.vars.get('--edge') ?? '').trim()
  const m = /^clamp\(\s*(\d+(?:\.\d+)?)px/.exec(v) ?? /^(\d+(?:\.\d+)?)px$/.exec(v)
  const min = m ? Number(m[1]) : null
  if (min === null || min <= MAX_PHONE_EDGE) return []
  return [{ rule: 'phone-edge', message: `--edge is at least ${min}px on a phone (max ${MAX_PHONE_EDGE}px): the text column becomes too narrow at 390px`, selector: ':root' }]
}
