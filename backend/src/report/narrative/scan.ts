import { NUMBER_RE, PHONE_RE, toNumber } from './corpus'
import { NUMBER_WORDS } from './words'

// Pulls the checkable pieces out of one text slot: quoted spans, phone numbers,
// URL paths and domains first (each is checked whole against the data), then
// numbers and capitalised names from what is left.

export interface Specials { quotes: string[]; phones: string[]; paths: string[]; domains: string[]; rest: string }

const QUOTE_RE = /“([^”]{1,200})”|"([^"]{1,200})"/g
const PATH_RE = /(?<![\w.:/])\/[a-z0-9][a-z0-9_\-/]*/gi
const DOMAIN_RE = /\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|co|us|info|biz|app|health|care|clinic|dev|ai)\b/gi
const HOLE = ' ◊ '

// A quote whose words end in . ! or ? ends the sentence it sits in, so the hole keeps that stop.
function take(text: string, re: RegExp, pick: (m: RegExpMatchArray) => string): { found: string[]; text: string } {
  const found: string[] = []
  const out = text.replace(re, (...args) => {
    const m = args.slice(0, -2) as unknown as RegExpMatchArray
    const got = pick(m)
    found.push(got)
    return /[.!?]$/.test(got) && re === QUOTE_RE ? ` ◊${got.slice(-1)} ` : HOLE
  })
  return { found, text: out }
}

export function splitSpecials(text: string): Specials {
  const q = take(text, QUOTE_RE, m => m[1] ?? m[2])
  const p = take(q.text, PHONE_RE, m => m[0])
  const d = take(p.text, DOMAIN_RE, m => m[0])
  const s = take(d.text, PATH_RE, m => m[0])
  return { quotes: q.found, phones: p.found, domains: d.found, paths: s.found, rest: s.text }
}

export type NumberKind = 'plain' | 'percent' | 'rank' | 'word'
export interface NumberToken { raw: string; value: number; kind: NumberKind }
export interface RatioToken { raw: string; n: number; m: number }

const RATIO_RE = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s+of\s+(?:the\s+)?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)/gi
const PERCENT_RE = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s?%/g
const RANK_RE = /#\s?(\d+)/g
const WORD_RE = new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\b`, 'gi')
const ORDINAL_TAIL = /^(?:st|nd|rd|th)\b/i

function consume(text: string, re: RegExp, on: (m: RegExpMatchArray) => void): string {
  return text.replace(re, (...args) => {
    on(args.slice(0, -2) as unknown as RegExpMatchArray)
    return ' '
  })
}

export function scanNumbers(rest: string): { numbers: NumberToken[]; ratios: RatioToken[] } {
  const numbers: NumberToken[] = [], ratios: RatioToken[] = []
  let t = consume(rest, RATIO_RE, m => ratios.push({ raw: m[0], n: toNumber(m[1]), m: toNumber(m[2]) }))
  t = consume(t, PERCENT_RE, m => numbers.push({ raw: m[0], value: toNumber(m[1]), kind: 'percent' }))
  t = consume(t, RANK_RE, m => numbers.push({ raw: m[0], value: Number(m[1]), kind: 'rank' }))
  t = consume(t, WORD_RE, m => numbers.push({ raw: m[0], value: NUMBER_WORDS[m[1].toLowerCase()], kind: 'word' }))
  for (const m of t.matchAll(new RegExp(NUMBER_RE.source, 'g'))) {
    if (ORDINAL_TAIL.test(t.slice((m.index ?? 0) + m[0].length))) continue
    numbers.push({ raw: m[0], value: toNumber(m[0]), kind: 'plain' })
  }
  for (const r of ratios) numbers.push({ raw: r.raw, value: r.n, kind: 'plain' }, { raw: r.raw, value: r.m, kind: 'plain' })
  return { numbers, ratios }
}

export interface NameGroup { tokens: string[]; startsSentence: boolean; next: string }

const TOKEN_RE = /[A-Za-z][A-Za-z0-9’'-]*[A-Za-z0-9]|[A-Za-z]/g

// Groups of consecutive capitalised words. A group that begins a sentence says so,
// because "Merge it" and "Houston" both start with a capital for different reasons.
export function nameGroups(rest: string): NameGroup[] {
  const groups: NameGroup[] = []
  let cur: NameGroup | null = null
  let prevEnd = -1
  for (const m of rest.matchAll(TOKEN_RE)) {
    const idx = m.index ?? 0
    const tok = m[0]
    const gap = prevEnd < 0 ? '' : rest.slice(prevEnd, idx)
    const capital = /^[A-Z]/.test(tok) && tok.length > 1
    if (capital && cur && /^ +$/.test(gap)) cur.tokens.push(tok)
    else {
      cur = null
      if (capital) {
        cur = { tokens: [tok], startsSentence: /(?:^|[.!?]\s+|\n\s*)$/.test(rest.slice(0, idx)), next: '' }
        groups.push(cur)
      }
    }
    prevEnd = idx + tok.length
    if (cur) cur.next = (/^\s+([A-Za-z’']+)/.exec(rest.slice(prevEnd))?.[1] ?? '').toLowerCase()
  }
  return groups
}

export const normalizeQuote = (s: string): string =>
  s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[\s]+/g, ' ').replace(/^[\s.,;:!?'"-]+|[\s.,;:!?'"-]+$/g, '')
