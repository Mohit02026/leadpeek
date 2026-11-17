import { normalise } from '../fetch/text'
import type { CleanPage } from '../types'

// Text matching for the extraction validator. A quote is proven when, after
// normalise() on both sides, it is a substring of one block of the page it
// names (any tag) or of that page's meta description (Triangle CRC keeps its
// review text only there, A1 note). Matching is case-sensitive: a quote is a
// copy, not a paraphrase.

// tags[i] is the region of texts[i] ('meta' for the meta description).
export interface PageText { url: string; texts: string[]; tags: string[]; tokens: Set<string> }

export function urlKey(u: string): string {
  try {
    const x = new URL(u)
    return `${x.hostname.toLowerCase().replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}`
  } catch { return u.trim().toLowerCase() }
}

// Lower case, & as "and", apostrophes dropped, split on anything else.
export function words(s: string): string[] {
  return normalise(s).toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').split(/[^a-z0-9]+/).filter(Boolean)
}

// Crude singular: "upgrades" = "upgrade", "brushes" = "brush", "glass" stays.
export function stem(w: string): string {
  if (w.length > 4 && /(?:ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2)
  if (w.length > 3 && w.endsWith('ies')) return `${w.slice(0, -3)}y`
  if (w.length > 3 && w.endsWith('s') && !/(?:ss|us|is)$/.test(w)) return w.slice(0, -1)
  return w
}

export const stems = (s: string): string[] => words(s).map(stem)

export function indexPages(pages: CleanPage[]): Map<string, PageText> {
  const out = new Map<string, PageText>()
  for (const p of pages) {
    const texts = p.blocks.map(b => normalise(b.text))
    const tags: string[] = p.blocks.map(b => b.tag)
    if (p.meta.description) { texts.push(normalise(p.meta.description)); tags.push('meta') }
    const tokens = new Set(texts.flatMap(stems))
    out.set(urlKey(p.url), { url: p.url, texts, tags, tokens })
  }
  return out
}

export const inPage = (page: PageText, s: string): boolean => {
  const q = normalise(s)
  return q.length > 0 && page.texts.some(t => t.includes(q))
}

// The first block that holds the text (with its region tag), or null.
export function blockOf(page: PageText, s: string): { tag: string; text: string } | null {
  const q = normalise(s)
  const i = q ? page.texts.findIndex(t => t.includes(q)) : -1
  return i < 0 ? null : { tag: page.tags[i], text: page.texts[i] }
}

// Every word of the value must appear in the quote (case and plural blind).
export function wordsFrom(value: string, quote: string): string[] {
  const have = new Set(stems(quote))
  return stems(value).filter(w => !have.has(w))
}

// Dedupe key: same words regardless of case, plural, punctuation or order.
export const sameKey = (s: string): string => [...new Set(stems(s))].sort().join(' ')
