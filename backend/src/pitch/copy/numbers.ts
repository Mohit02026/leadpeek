import { NUM_RE, normNumber, prepNumbers } from './factIndex'
import type { FactIndex } from './factIndex'

// Every number on the page must come from Facts: phone digits, prices, years,
// percentages, counts, ratings. Phone numbers are compared by their digits, so
// "(512) 222-7311" and "512-222-7311" are the same number.

export interface NumberHit { text: string; message: string }

const PHONE_RES = [
  /(?<!\d)(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/g,
  /(?<!\d)\d{3}[\s.-]\d{4}(?!\d)/g,
]
const VAGUE_COUNT = /\b(?:hundreds|thousands|millions)\s+of\b/gi
const YEAR = /^(?:19|20)\d{2}$/

function phoneOk(match: string, idx: FactIndex): boolean {
  const digits = match.replace(/\D/g, '')
  const d = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  if (d.length === 10) return idx.phones.includes(d)
  return d.length === 7 && idx.phones.some(p => p.endsWith(d))
}

function phoneHits(text: string, idx: FactIndex, hits: NumberHit[]): string {
  return PHONE_RES.reduce((rest, re) => rest.replace(re, m => {
    if (!phoneOk(m, idx)) hits.push({ text: m.trim(), message: `Phone number "${m.trim()}" is not the business phone in Facts` })
    return ' '
  }), text)
}

// `label` marks the concept label and copyright lines, where a year is structural.
export function checkNumbers(text: string, idx: FactIndex, label: boolean): NumberHit[] {
  if (/^\s*0?\d{1,2}\s*$/.test(text)) return []
  const hits: NumberHit[] = []
  const rest = prepNumbers(phoneHits(text, idx, hits))
  const seen = new Set<string>()
  for (const m of rest.matchAll(NUM_RE)) {
    const n = normNumber(m[0])
    if (idx.numbers.has(n) || seen.has(n) || (label && YEAR.test(m[0]))) continue
    seen.add(n)
    hits.push({ text: m[0], message: `Number "${m[0]}" is not in Facts` })
  }
  for (const m of rest.matchAll(VAGUE_COUNT)) hits.push({ text: m[0], message: `"${m[0]}" is an invented count` })
  return hits
}
