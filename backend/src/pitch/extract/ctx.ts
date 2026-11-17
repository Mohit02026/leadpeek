import type { CleanPage, TrailEntry } from '../types'
import { inPage, indexPages, sameKey, urlKey, wordsFrom } from './match'
import type { PageText } from './match'
import { parseHome } from './states'

// Shared state of one validateExtraction run: the page index, the trail and
// the proof every item must pass.

export type Log = (field: string, value: string, reason: string, url?: string) => void
export interface Home { city: string; state: string | null }
export interface Ctx { pages: Map<string, PageText>; trail: TrailEntry[]; business?: string; home: Home | null; drop: Log; note: Log }
export interface Item { quote: string; url: string }

export function makeCtx(pages: CleanPage[], business: string | undefined, at: string, city?: string): Ctx {
  const trail: TrailEntry[] = []
  const push = (kind: TrailEntry['kind']): Log => (field, value, reason, url) =>
    trail.push({ stage: 'extract', at, kind, message: `${field} "${value.slice(0, 80)}": ${reason}`, data: { field, value, reason, ...(url ? { url } : {}) } })
  return { pages: indexPages(pages), trail, business, home: city ? parseHome(city) : null, drop: push('drop'), note: push('decision') }
}

// The shared proof: page exists, quote verbatim on it, value words inside the quote.
export function proven(c: Ctx, field: string, item: Item, value: string, label = value): PageText | null {
  const page = c.pages.get(urlKey(item.url))
  if (!page) { c.drop(field, label, 'url is not one of the fetched pages', item.url); return null }
  if (!inPage(page, item.quote)) { c.drop(field, label, 'quote not found verbatim on that page', item.url); return null }
  const missing = wordsFrom(value, item.quote)
  if (missing.length) { c.drop(field, label, `value words not in the quote: ${missing.join(', ')}`, item.url); return null }
  return page
}

// Keeps the first of items that share the same words (case, plural, order and
// a trailing ", ST" ignored).
export function dedupe<T>(c: Ctx, field: string, items: T[], show: (t: T) => string): T[] {
  const seen = new Set<string>()
  return items.filter(t => {
    const k = sameKey(show(t).replace(/,\s*[A-Za-z]{2}\s*$/, ''))
    if (!seen.has(k)) { seen.add(k); return true }
    c.drop(field, show(t), 'duplicate of an earlier item (case, plural or order)')
    return false
  })
}
