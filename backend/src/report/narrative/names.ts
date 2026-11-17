import { compact } from './corpus'
import type { Corpus } from './corpus'
import { nameGroups } from './scan'
import type { NameGroup } from './scan'
import { COMMON_WORDS, FIXED_WORDS } from './words'

// Capitalised words and word groups that name something. Each must exist in the
// data (a business, place, domain, assistant, treatment, category, path word) or
// be a fixed brand word. A capital that only starts a sentence is let through
// when the word is an ordinary English word.

// Lower-case word without a possessive or contraction ending: "We’ll" -> "we", "Houston’s" -> "houston".
const base = (tok: string): string => tok.toLowerCase().replace(/n['’]t$/, '').replace(/['’](?:s|ll|re|ve|d|m)$/, '')

// A sentence starts with an ordinary word far more often than with a name. A lone
// capital word at the start is judged only when it is the subject of a plain verb.
const SUBJECT_VERBS = new Set(['is', 'was', 'has', 'wins', 'ranks', 'leads', 'holds', 'sits', 'beats', 'appears'])
const VERBISH = /(?:ed|ing|ly)$/

function tokenOk(tok: string, c: Corpus): boolean {
  const b = base(tok)
  if (b.length <= 1) return true
  if (c.tokens.has(b) || FIXED_WORDS.has(b)) return true
  const k = compact(b)
  if (k.length >= 6 && c.compact.some(s => s.includes(k))) return true
  const parts = b.split('-')
  return parts.length > 1 && parts.every(p => p === '' || COMMON_WORDS.has(p) || tokenOk(p, c))
}

function groupOk(tokens: string[], c: Corpus): boolean {
  if (tokens.length === 1) return tokenOk(tokens[0], c)
  const whole = compact(tokens.map(t => t.replace(/['’]s$/, '')).join(' '))
  if (whole.length >= 4 && c.compact.some(s => s.includes(whole))) return true
  const withPossessive = compact(tokens.join(' '))
  if (withPossessive.length >= 4 && c.compact.some(s => s.includes(withPossessive))) return true
  return tokens.every(t => tokenOk(t, c))
}

// Names to judge in one group. At the start of a sentence the first word may be ordinary:
// "Merge Houston" and "Picked Studio Essex" drop it, "Proximity gets you" is let through.
function toJudge(g: NameGroup, c: Corpus): string[] | null {
  const [first, ...more] = g.tokens
  if (!g.startsSentence) return g.tokens
  const ordinary = COMMON_WORDS.has(base(first)) || (more.length > 0 && VERBISH.test(base(first)))
  if (ordinary) return more
  if (more.length === 0) return SUBJECT_VERBS.has(g.next) || /['’]s$/.test(first) ? g.tokens : null
  return groupOk(g.tokens, c) ? null : g.tokens
}

export function unknownNames(rest: string, c: Corpus): string[] {
  const bad: string[] = []
  for (const g of nameGroups(rest)) {
    const tokens = toJudge(g, c)
    if (!tokens || tokens.length === 0) continue
    if (!groupOk(tokens, c)) bad.push(tokens.join(' '))
  }
  return [...new Set(bad)]
}
