import { normalise } from '../fetch/text'
import type { CleanPage, TrailEntry } from '../types'
import { dedupe, makeCtx, proven } from '../extract/ctx'
import type { Ctx, Item } from '../extract/ctx'
import { sameKey } from '../extract/match'
import { labelReason } from '../extract/rules'
import { CAPS, Highlights, HighlightsRaw } from './schema'

// Highlights, the code half. Pure: no AI, no network. Every item must prove itself against the fetched pages
// (url is a page, quote verbatim on it, value words inside the quote) and pass the rule for its kind.

export interface HighlightOpts { business?: string; at?: string; now?: Date }

const FOUNDING = /\b(since|est\.?|established|founded|opened|started|serving [^.]{0,40}since)\b/i
const CREDENTIAL = /\b(licen[sc]ed|licen[sc]e|certified|certification|board|accredited|accreditation|award|winner|best of|member|association|insured|bonded|registered|rn|md|np|pa-c|dds|dc|esthetician|cosmetologist|nurse|physician|fda|bbb|diplomate|fellow|years of experience)\b/i
const OFFER = /\b(free|complimentary|consultation|first (visit|time|appointment)|new (client|patient|customer|guest)s?|% off|\d+% |discount|special|package|membership|financing|gift)\b/i
const VAGUE_ONLY = /\b(best|quality|top|excellent|great|amazing|premier|highest|professional|friendly|exceptional|outstanding|affordable|trusted)\b/i
const PERSON = /^(?:(?:Dr|Mr|Mrs|Ms|Prof)\.?\s+)?\p{Lu}[\p{L}'.-]*(?:\s+\p{Lu}[\p{L}'.-]*){0,3}(?:,\s*[A-Z][A-Za-z.]{1,6})?$/u

const wordCount = (s: string): number => normalise(s).split(/\s+/).filter(Boolean).length

// A claim is concrete when it carries a number or a name; "quality care" does not.
function concrete(text: string): boolean {
  const t = normalise(text)
  if (/\d/.test(t)) return true
  return t.split(/\s+/).slice(1).some(w => /^\p{Lu}[\p{L}'-]+$/u.test(w))
}

type Line = Item & { value: string }

function keepList(c: Ctx, field: string, raw: Line[], rule: (v: string) => string | null, cap: number): Line[] {
  const ok = raw.filter(i => {
    const bad = labelReason(i.value, c.business) ?? rule(normalise(i.value))
    if (bad) { c.drop(field, i.value, bad, i.url); return false }
    return proven(c, field, i, i.value) !== null
  }).map(i => ({ ...i, value: normalise(i.value) }))
  return dedupe(c, field, ok, i => i.value).slice(0, cap)
}

const credentialRule = (v: string): string | null =>
  wordCount(v) > 12 ? 'too long for a credential' : CREDENTIAL.test(v) ? null : 'not a credential, licence, award or membership'
const offerRule = (v: string): string | null =>
  wordCount(v) > 16 ? 'too long for an offer' : OFFER.test(v) ? null : 'not an offer'
function differentiatorRule(v: string): string | null {
  const n = wordCount(v)
  if (n < 3 || n > 24) return 'wrong length for a claim'
  return VAGUE_ONLY.test(v) && !concrete(v) ? 'vague adjective claim with nothing checkable' : null
}

function keepTeam(c: Ctx, raw: HighlightsRaw['team']): HighlightsRaw['team'] {
  const ok = raw.filter(t => {
    const name = normalise(t.value.name)
    const bad = PERSON.test(name) ? null : 'name does not look like a person'
    if (bad) { c.drop('team', name, bad, t.url); return false }
    return proven(c, 'team', t, `${t.value.name} ${t.value.role}`, name) !== null
  }).map(t => ({ ...t, value: { name: normalise(t.value.name), role: normalise(t.value.role) } }))
  return dedupe(c, 'team', ok, t => t.value.name).slice(0, CAPS.team)
}

function keepFounded(c: Ctx, f: HighlightsRaw['founded'], now: Date): number | null {
  if (!f) return null
  const year = Number(normalise(f.value))
  if (!Number.isInteger(year) || year < 1850 || year > now.getFullYear()) { c.drop('founded', f.value, 'not a plausible year', f.url); return null }
  if (!FOUNDING.test(f.quote)) { c.drop('founded', f.value, 'quote does not say the business was founded or opened', f.url); return null }
  return proven(c, 'founded', f, String(year)) ? year : null
}

const src = <T>(value: T, i: Item) => ({ value, source: 'page' as const, quote: i.quote, url: i.url })

export function validateHighlights(raw: HighlightsRaw, pages: CleanPage[], opts: HighlightOpts = {}): { highlights: Highlights; trail: TrailEntry[] } {
  const parsed = HighlightsRaw.parse(raw)
  const c = makeCtx(pages, opts.business, opts.at ?? new Date().toISOString())
  const brand = parsed.brandName && !labelReason(parsed.brandName.value) && proven(c, 'brandName', parsed.brandName, parsed.brandName.value) ? parsed.brandName : null
  const year = keepFounded(c, parsed.founded, opts.now ?? new Date())
  const seen = new Set<string>()
  const fresh = <T extends { value: string }>(items: T[]): T[] => items.filter(i => !seen.has(sameKey(i.value)) && !!seen.add(sameKey(i.value)))
  const credentials = keepList(c, 'credentials', parsed.credentials, credentialRule, CAPS.credentials)
  const offers = fresh(keepList(c, 'offers', parsed.offers, offerRule, CAPS.offers))
  const differentiators = fresh(keepList(c, 'differentiators', parsed.differentiators, differentiatorRule, CAPS.differentiators))
  const team = keepTeam(c, parsed.team)
  const highlights: Highlights = {
    brandName: brand ? src(normalise(brand.value), brand) : null,
    founded: year !== null && parsed.founded ? src(year, parsed.founded) : null,
    credentials: credentials.map(i => src(i.value, i)), team: team.map(t => src(t.value, t)),
    offers: offers.map(i => src(i.value, i)), differentiators: differentiators.map(i => src(i.value, i)),
  }
  return { highlights: Highlights.parse(highlights), trail: c.trail }
}
