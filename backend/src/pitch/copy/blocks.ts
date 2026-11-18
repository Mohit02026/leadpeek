import { classesOf, parseTree, walkElems } from './htmlTree'
import type { Elem } from './htmlTree'

// The page's visible copy, one entry per element that holds text, so every
// issue can name where it sits. Inline tags (span, a, b ...) are folded into
// the paragraph or heading around them; a list of bare links becomes one block
// per link.

export type BlockRole = 'h1' | 'heading' | 'lede' | 'intro' | 'cta' | 'text' | 'meta' | 'alt'
export interface CopyBlock { selector: string; tag: string; text: string; role: BlockRole; classes: string[] }

const INLINE = new Set(['a', 'span', 'b', 'strong', 'em', 'i', 'u', 'small', 'mark', 'cite', 'abbr', 'code', 'sub', 'sup', 'time', 'q', 'bdi', 's', 'del', 'ins', 'font', 'kbd', 'samp', 'var', 'dfn', 'wbr', 'br'])
const PHRASING = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'button', 'dt', 'dd', 'figcaption', 'summary', 'td', 'th', 'label', 'legend', 'caption', 'option'])
const SKIP = new Set(['head', 'img', 'input', 'select', 'textarea', 'iframe'])

const isEl = (c: Elem | { kind: 'text' }): c is Elem => c.kind === 'el'
const squash = (s: string): string => s.replace(/\s+/g, ' ').trim()

export function isCta(el: Elem): boolean {
  if (el.tag === 'button' || el.attrs.role === 'button') return true
  // A tel: or mailto: link is a call to action whatever its class: its label words (Call, Email) are UI.
  if (el.tag === 'a' && /^(tel|mailto):/i.test(el.attrs.href ?? '')) return true
  return el.tag === 'a' && classesOf(el).some(c => /^(btn|button|cta|pill)([-_]|$)/i.test(c))
}

function hasDirectText(el: Elem): boolean {
  return el.children.some(c => c.kind === 'text' && c.text.trim() !== '')
}

function isFlowRoot(el: Elem): boolean {
  return PHRASING.has(el.tag) || INLINE.has(el.tag) || isCta(el) || hasDirectText(el)
}

// Text of an element with its inline children folded in; block children are
// handed back in `nested` to be read as blocks of their own.
function gather(el: Elem, nested: Elem[]): string {
  const parts: string[] = []
  for (const c of el.children) {
    if (c.kind === 'text') parts.push(c.text)
    else if (c.tag === 'br') parts.push(' ')
    else if (INLINE.has(c.tag) && !isCta(c)) parts.push(' ', gather(c, nested), ' ')
    else nested.push(c)
  }
  return parts.join('')
}

const segment = (e: Elem): string => {
  const id = e.attrs.id ? `#${e.attrs.id}` : ''
  return `${e.tag}${id}${classesOf(e).slice(0, 2).map(c => `.${c}`).join('')}`
}

export function selectorOf(el: Elem): string {
  const path: string[] = []
  for (let e: Elem | null = el; e && e.tag !== '#document' && e.tag !== 'html' && path.length < 3; e = e.parent) {
    path.unshift(segment(e))
    if (e.attrs.id) break
  }
  return path.join(' > ')
}

function roleOf(el: Elem, cls: string[]): BlockRole {
  if (el.tag === 'h1') return 'h1'
  if (/^h[2-6]$/.test(el.tag)) return 'heading'
  if (isCta(el)) return 'cta'
  return cls.some(c => /lede|standfirst|subhead|sub-head/i.test(c)) ? 'lede' : 'text'
}

function visit(el: Elem, out: CopyBlock[]): void {
  if (SKIP.has(el.tag)) return
  const root = isFlowRoot(el)
  const nested: Elem[] = []
  if (root) {
    const text = squash(gather(el, nested))
    const classes = classesOf(el)
    if (text) out.push({ selector: selectorOf(el), tag: el.tag, text, role: roleOf(el, classes), classes })
  }
  for (const k of root ? nested : el.children.filter(isEl)) visit(k, out)
}

// An h2 followed straight by a paragraph has an intro; the paragraph after the
// h1 (skipping meta lines) is the lede unless a class already names one.
function markRoles(blocks: CopyBlock[]): void {
  blocks.forEach((b, i) => {
    const next = blocks[i + 1]
    if (b.tag === 'h2' && next && next.tag === 'p' && next.role === 'text') next.role = 'intro'
  })
  if (blocks.some(b => b.role === 'lede')) return
  const h1 = blocks.findIndex(b => b.role === 'h1')
  if (h1 < 0) return
  const lede = blocks.slice(h1 + 1).find(b => b.tag === 'p' && b.role === 'text' && !b.classes.some(c => /meta|mono|eyebrow|label|status|note|caption/i.test(c)))
  if (lede) lede.role = 'lede'
}

function headBlocks(root: Elem): CopyBlock[] {
  const out: CopyBlock[] = []
  walkElems(root, e => {
    const text = e.tag === 'title' ? squash(e.children.map(c => (c.kind === 'text' ? c.text : '')).join(''))
      : e.tag === 'meta' && /^(description|og:title|og:description)$/i.test(e.attrs.name ?? e.attrs.property ?? '') ? squash(e.attrs.content ?? '')
        : e.tag === 'img' ? squash(e.attrs.alt ?? '') : ''
    if (!text) return
    out.push({ selector: e.tag === 'meta' ? `meta[${e.attrs.name ? 'name' : 'property'}=${e.attrs.name ?? e.attrs.property}]` : selectorOf(e), tag: e.tag, text, role: e.tag === 'img' ? 'alt' : 'meta', classes: [] })
  })
  return out
}

export function extractBlocks(html: string): CopyBlock[] {
  const root = parseTree(html)
  const blocks: CopyBlock[] = []
  visit(root, blocks)
  markRoles(blocks)
  return [...headBlocks(root), ...blocks]
}
