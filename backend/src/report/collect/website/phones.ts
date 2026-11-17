import { decodeTwice } from '../../../pitch/fetch/text'

// US phone numbers as a visitor sees them: in the text and in tel: links.
// Everything is normalised to "(NNN) NNN-NNNN"; the digits decide equality.

const PHONE = /(?<![\d.])(?:\+?1[\s.-]?)?\(?(\d{3})\)?[\s.\u2013-]*(\d{3})[\s.\u2013-]+(\d{4})(?!\d)/g

const fmt = (a: string, b: string, c: string): string => `(${a}) ${b}-${c}`

// Placeholder numbers (000-000-0000, 123-456-7890, 555-xxxx) are not real phones.
function isReal(a: string, b: string, c: string): boolean {
  const all = a + b + c
  return !/^(\d)\1+$/.test(all) && all !== '1234567890' && b !== '555' && a[0] !== '0' && a[0] !== '1'
}

export const phoneDigits = (s: string): string => s.replace(/\D/g, '').slice(-10)

export function normalisePhone(raw: string): string | null {
  const d = phoneDigits(raw)
  return d.length === 10 && isReal(d.slice(0, 3), d.slice(3, 6), d.slice(6)) ? fmt(d.slice(0, 3), d.slice(3, 6), d.slice(6)) : null
}

const stripCode = (html: string): string => html.replace(/<!--[^]*?-->|<(script|style|noscript|template)\b[^>]*>[^]*?<\/\1\s*>/gi, ' ')

// Phones in reader-visible text plus tel: hrefs, in order of first appearance.
export function phonesIn(html: string): string[] {
  const body = stripCode(html)
  const tel = [...body.matchAll(/href\s*=\s*["']tel:([^"']+)["']/gi)].map(m => decodeURIComponent(m[1].replace(/%(?![0-9a-f]{2})/gi, '')))
  const text = decodeTwice(body.replace(/<[^>]+>/g, ' '))
  const out = new Set<string>()
  for (const t of tel) { const n = normalisePhone(t); if (n) out.add(n) }
  for (const m of text.matchAll(PHONE)) if (isReal(m[1], m[2], m[3])) out.add(fmt(m[1], m[2], m[3]))
  return [...out]
}
