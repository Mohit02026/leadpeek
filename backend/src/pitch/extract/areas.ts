import { normalise } from '../fetch/text'
import { blockOf, sameKey, urlKey } from './match'
import type { Ctx, Item } from './ctx'
import { stateCode } from './states'

// Context rules for areas, applied after areaReason (the label rules). They
// need the page the quote sits on, and the business's own city and state, so
// they live apart from rules.ts. Each returns a drop reason or null.

// A sentence that says the business serves or travels to places.
const SERVED = /\b(?:serv(?:e|es|ed|ing|ice)|travel(?:s|ing)?|locations?|coverage|covers?|covering|available in|proudly|including|surrounding|areas? we|come to you)\b/i
const REGION = /^(?:triangle|valley|metro|metroplex|region|area|county|tri-state)$/i
const PROSE_WORDS = 14
const FUNCTION_WORDS = new Set(['the', 'is', 'are', 'was', 'has', 'have', 'in', 'of', 'for', 'and', 'our', 'we', 'you', 'your', 'with', 'to', 'a', 'that', 'this', 'on', 'at', 'by', 'from', 'it', 'its'])

// A sentence, not a list: long, and made of ordinary function words. A contact
// block of place labels and phone numbers is long but has none of them.
function isProse(text: string): boolean {
  const words = text.toLowerCase().split(/[^a-z']+/).filter(Boolean)
  return words.length > PROSE_WORDS && words.filter(w => FUNCTION_WORDS.has(w)).length >= 4
}

// "Tulsa, OK" or "Cedar Rapids, Iowa": the state written right after the place.
function stateAfter(value: string, quote: string): string | null {
  const v = normalise(value)
  const own = /,\s*([A-Za-z][A-Za-z ]*)$/.exec(v)
  if (own) return stateCode(own[1])
  const q = normalise(quote), i = q.indexOf(v)
  const m = i < 0 ? null : /^\s*,\s*([A-Za-z]{2}\b|[A-Z][a-z]+(?: [A-Z][a-z]+)?)/.exec(q.slice(i + v.length))
  return m ? stateCode(m[1]) : null
}

export function areaContextReason(c: Ctx, a: Item, value: string): string | null {
  const page = c.pages.get(urlKey(a.url))
  if (!page) return null
  const st = stateAfter(value, a.quote)
  if (st && c.home?.state && st !== c.home.state) return `branch label in another state (${st}, the business is in ${c.home.state})`
  const block = blockOf(page, a.quote)
  const prose = !!block && isProse(block.text)
  const served = !!block && SERVED.test(block.text)
  const bare = normalise(value).replace(/,\s*[A-Za-z]{2}\s*$/, '')
  if (REGION.test(bare) && (prose || !served)) return 'a bare region word, not a named place (marketing prose or no statement of service)'
  if (c.home && sameKey(bare) === sameKey(c.home.city) && ((prose && !served) || (block && /\b\d{5}\b/.test(block.text)))) {
    return "the business's own city, not stated as served (slogan, prose or address)"
  }
  return prose && !served ? 'appears only in prose that does not say the business serves it' : null
}
