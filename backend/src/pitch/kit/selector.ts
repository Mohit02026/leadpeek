import type { El } from './htmlReader'
import { splitTop } from './cssReader'

// Selector matching for kitLint over a static page. Tolerant on purpose:
// state pseudo-classes (:hover, :focus...) and :not() are treated as matching,
// so a rule that can apply to an element is counted for it.

type Combinator = ' ' | '>' | '+' | '~'
interface Step { compound: string; combinator: Combinator }

const PSEUDO_ELEMENT = /::?(before|after|first-line|first-letter|marker|placeholder|backdrop|selection)\b/i

export const hasPseudoElement = (selector: string): boolean => PSEUDO_ELEMENT.test(selector)

function steps(selector: string): Step[] {
  const out: Step[] = []
  let cur = ''
  let depth = 0
  let comb: Combinator = ' '
  const flush = (): void => { if (cur.trim()) { out.push({ compound: cur.trim(), combinator: comb }); comb = ' ' } cur = '' }
  for (const ch of selector) {
    if (ch === '(' || ch === '[') depth++
    if (ch === ')' || ch === ']') depth--
    if (depth === 0 && (ch === '>' || ch === '+' || ch === '~')) { flush(); comb = ch; continue }
    if (depth === 0 && /\s/.test(ch)) { flush(); continue }
    cur += ch
  }
  flush()
  return out
}

function attrMatch(el: El, expr: string): boolean {
  const m = /^\s*([\w-]+)\s*(?:([~|^$*]?=)\s*["']?([^"'\]]*)["']?)?\s*$/.exec(expr)
  if (!m) return true
  const v = el.attrs[m[1].toLowerCase()]
  if (v === undefined) return false
  if (!m[2]) return true
  const want = m[3]
  if (m[2] === '=') return v === want
  if (m[2] === '~=') return v.split(/\s+/).includes(want)
  if (m[2] === '^=') return v.startsWith(want)
  if (m[2] === '$=') return v.endsWith(want)
  return v.includes(want)
}

function pseudoMatch(el: El, name: string): boolean {
  const n = name.toLowerCase()
  if (n === 'root') return el.tag === 'html'
  if (n === 'first-child') return el.parent?.children[0] === el
  if (n === 'last-child') return el.parent?.children[el.parent.children.length - 1] === el
  return true
}

export function matchCompound(el: El, compound: string): boolean {
  const re = /(\*)|#([\w-]+)|\.([\w-]+)|\[([^\]]*)\]|(::?)([\w-]+)(\((?:[^()]|\([^()]*\))*\))?|([a-zA-Z][\w-]*)/g
  for (const m of compound.matchAll(re)) {
    if (m[1]) continue
    if (m[2] && el.attrs.id !== m[2]) return false
    if (m[3] && !el.classes.includes(m[3])) return false
    if (m[4] !== undefined && !attrMatch(el, m[4])) return false
    if (m[5] === ':' && !pseudoMatch(el, m[6])) return false
    if (m[8] && el.tag !== m[8].toLowerCase()) return false
  }
  return true
}

function prevSiblings(el: El): El[] {
  const sibs = el.parent?.children ?? []
  return sibs.slice(0, sibs.indexOf(el)).reverse()
}

// Right-to-left match of one complex selector.
function matchFrom(el: El, chain: Step[], i: number): boolean {
  if (!matchCompound(el, chain[i].compound)) return false
  if (i === 0) return true
  const comb = chain[i].combinator
  if (comb === '>') return !!el.parent && matchFrom(el.parent, chain, i - 1)
  if (comb === '+') { const p = prevSiblings(el)[0]; return !!p && matchFrom(p, chain, i - 1) }
  if (comb === '~') return prevSiblings(el).some(p => matchFrom(p, chain, i - 1))
  for (let a = el.parent; a && a.tag !== '#document'; a = a.parent) if (matchFrom(a, chain, i - 1)) return true
  return false
}

export function matchesComplex(el: El, selector: string): boolean {
  const chain = steps(selector)
  return chain.length > 0 && matchFrom(el, chain, chain.length - 1)
}

export const selectorList = (selector: string): string[] => splitTop(selector, ',')

export function matchesAny(el: El, selector: string): boolean {
  return selectorList(selector).some(s => matchesComplex(el, s))
}
