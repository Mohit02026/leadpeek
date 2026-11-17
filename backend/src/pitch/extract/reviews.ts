import { normalise } from '../fetch/text'
import type { Extraction } from '../types'
import { proven } from './ctx'
import type { Ctx } from './ctx'
import { inPage, sameKey, stems } from './match'
import type { PageText } from './match'
import { authorReason, cleanAuthor, lastSentence, stripAuthor, trimEllipsis } from './rules'

// Reviews need more than a proven quote: the text that would be printed must
// itself be verbatim on the page (O22). An excerpt with an ellipsis is cut back
// to its last whole sentence or dropped; an author glued to the end is removed;
// demo authors and lorem ipsum are dropped.

type Rev = Extraction['reviews'][number]
const MIN_TEXT = 20

// The verbatim text to keep, or null with the reason already logged.
function verbatimText(c: Ctx, r: Rev, page: PageText): string | null {
  const text = stripAuthor(normalise(r.value.text), r.value.author)
  const { text: inner, cut } = trimEllipsis(text)
  if (!inPage(page, inner)) { c.drop('reviews', r.value.author, 'review text is not verbatim on the page', r.url); return null }
  if (!cut) return inner
  const whole = /(?:\.\.\.|…)\s*["']?$/.test(text) ? lastSentence(inner) : inner
  if (whole.length < MIN_TEXT) { c.drop('reviews', r.value.author, 'excerpt with an ellipsis and no whole sentence to keep', r.url); return null }
  c.note('reviews', r.value.author, 'excerpt with an ellipsis, kept only the verbatim whole sentences', r.url)
  return whole
}

function authorOnPage(c: Ctx, r: Rev, page: PageText): boolean {
  const reason = authorReason(r.value.author)
  if (reason) { c.drop('reviews', r.value.author, reason, r.url); return false }
  const missing = stems(cleanAuthor(r.value.author)).filter(w => !page.tokens.has(w))
  if (!missing.length) return true
  c.drop('reviews', r.value.author, `author not on the page (${missing.join(', ')})`, r.url)
  return false
}

function keepOne(c: Ctx, r: Rev): Rev | null {
  if (/lorem ipsum|dolor sit amet/i.test(r.value.text)) { c.drop('reviews', r.value.author, 'lorem ipsum text', r.url); return null }
  const page = proven(c, 'reviews', r, '', r.value.author)
  if (!page || !authorOnPage(c, r, page)) return null
  const text = verbatimText(c, r, page)
  return text ? { ...r, value: { ...r.value, author: cleanAuthor(r.value.author), text } } : null
}

// Same author and one text inside the other: keep the longer one.
function dedupeReviews(c: Ctx, kept: Rev[]): Rev[] {
  const out: Rev[] = []
  for (const r of [...kept].sort((a, b) => b.value.text.length - a.value.text.length)) {
    const dup = out.find(o => o.value.author.toLowerCase() === r.value.author.toLowerCase() && o.value.text.includes(r.value.text.slice(0, 60)))
    if (dup) c.drop('reviews', r.value.author, 'shorter copy of a review already kept', r.url)
    else out.push(r)
  }
  return kept.filter(r => out.includes(r))
}

// Exactly the same words under another author or url (a testimonial block
// repeated on several pages) is one review.
function dedupeText(c: Ctx, kept: Rev[]): Rev[] {
  const seen = new Set<string>()
  return kept.filter(r => {
    const k = sameKey(r.value.text)
    if (!seen.has(k)) { seen.add(k); return true }
    c.drop('reviews', r.value.author, 'same review text already kept (repeated across pages)', r.url)
    return false
  })
}

// A reviews panel shows a handful; keep the MAX_REVIEWS longest complete texts,
// in page order.
export const MAX_REVIEWS = 12

function capReviews(c: Ctx, kept: Rev[]): Rev[] {
  if (kept.length <= MAX_REVIEWS) return kept
  const keep = new Set([...kept].sort((a, b) => b.value.text.length - a.value.text.length).slice(0, MAX_REVIEWS))
  for (const r of kept) if (!keep.has(r)) c.drop('reviews', r.value.author, `over the ${MAX_REVIEWS}-review cap; shorter than the ${MAX_REVIEWS} kept`, r.url)
  return kept.filter(r => keep.has(r))
}

export function keepReviews(c: Ctx, raw: Rev[]): Rev[] {
  const kept = raw.map(r => keepOne(c, r)).filter((r): r is Rev => r !== null)
  return capReviews(c, dedupeText(c, dedupeReviews(c, kept)))
}
