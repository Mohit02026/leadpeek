import { Facts } from '../types'
import type { Conflict, Extraction, SourceKind } from '../types'
import type { HardFacts } from '../hardFacts'
import type { Selection } from '../classifyPhotos'
import { formatPhone, parseAddress } from '../profileFacts'
import { shortAlt } from '../seo/alt'

// Composes the pitch Facts from the parts the facts half already produces: hard facts read by
// code, the validated model extraction (every item carries its quote), the Google profile
// numbers from the SEO report, and the photo selection. Reconcile order when two sources
// disagree: google > jsonld > page > ai, except the phone (see phone()). Nothing is invented; what is missing is listed in unknowns.

export interface GoogleProfile { phone: string | null; address: string | null; rating: number | null; reviews: number | null }
export interface ComposeIn {
  name: string; trade: string; city: string; url: string
  hard: HardFacts; extraction: Extraction; google: GoogleProfile | null; photos: Selection
  // Which phone wins when the site and the Google profile differ. Default 'site'.
  phonePolicy?: 'site' | 'google'
}

const digits = (s: string): string => s.replace(/\D/g, '').slice(-10)
const host = (u: string): string => new URL(u).hostname
const g = <T>(value: T): { value: T; source: SourceKind } => ({ value, source: 'google' })
const ai = <T>(x: { value: T; quote: string; url: string }): { value: T; source: SourceKind; quote: string; url: string } => ({ value: x.value, source: 'ai', quote: x.quote, url: x.url })

// Policy (user decision): the pitch page shows the number the client publishes on its own website. The Google
// profile number is used only when the site shows none, and a disagreement is logged either way.
function phone(i: ComposeIn, conflicts: Conflict[]): Facts['phone'] {
  const fromGoogle = i.google?.phone ? g(i.google.phone) : null
  const raw = i.hard.phone
  const page = raw ? { ...raw, value: formatPhone(raw.value) } : null
  const first = i.phonePolicy === 'google' ? fromGoogle ?? page : page ?? fromGoogle
  const other = first === page ? fromGoogle : page
  if (first && other && digits(first.value) !== digits(other.value)) {
    conflicts.push({ field: 'phone', chosen: first.value, rejected: [{ value: other.value, source: other.source }], reason: first === page ? "the client's own website number is shown (policy)" : 'the Google profile number is shown (policy)' })
  }
  return first
}

function address(i: ComposeIn, conflicts: Conflict[]): Facts['address'] {
  const parsed = i.google?.address ? parseAddress(i.google.address) : null
  const fromGoogle = parsed ? g(parsed) : null
  const page = i.hard.address
  if (fromGoogle && page && page.value.line.replace(/\W/g, '').toLowerCase() !== fromGoogle.value.line.replace(/\W/g, '').toLowerCase()) {
    conflicts.push({ field: 'address', chosen: fromGoogle.value.line, rejected: [{ value: page.value.line, source: page.source }], reason: 'the Google profile wins over the site' })
  }
  return fromGoogle ?? page
}

const unique = (xs: Array<{ value: string; source: SourceKind; quote?: string; url?: string }>): typeof xs => {
  const seen = new Set<string>()
  return xs.filter(x => (seen.has(x.value.toLowerCase()) ? false : (seen.add(x.value.toLowerCase()), true)))
}

export function composeFacts(i: ComposeIn): Facts {
  const conflicts: Conflict[] = []
  const ph = phone(i, conflicts)
  const addr = address(i, conflicts)
  const rating = i.google?.rating != null ? g(i.google.rating) : i.hard.rating
  const reviewCount = i.google?.reviews != null ? g(i.google.reviews) : i.hard.reviewCount
  const hours = i.hard.hours.length ? i.hard.hours : i.extraction.hours.map(ai)
  const facts: Facts = {
    business: { name: i.google ? g(i.name) : (i.hard.name ?? { value: i.name, source: 'page' }), trade: i.trade, city: i.city, domain: host(i.url).replace(/^www\./, ''), url: i.url },
    phone: ph,
    otherPhones: i.hard.otherPhones.filter(p => !ph || digits(p.value) !== digits(ph.value)),
    email: i.hard.emails[0] ?? null,
    address: addr, hours, rating, reviewCount,
    reviews: i.extraction.reviews.map(ai),
    services: i.extraction.services.map(ai),
    areas: unique([...i.hard.areaServed, ...i.extraction.areas.map(ai)]),
    socials: i.hard.socials,
    tagline: i.extraction.tagline ? ai(i.extraction.tagline) : null,
    license: i.extraction.license ? ai(i.extraction.license) : null,
    photos: { hero: i.photos.hero && { ...i.photos.hero, alt: shortAlt(i.photos.hero.alt) }, supporting: i.photos.supporting.map(p => ({ ...p, alt: shortAlt(p.alt) })) },
    conflicts,
    unknowns: [],
  }
  const missing: Array<[string, boolean]> = [['phone', !ph], ['address', !addr], ['hours', hours.length === 0], ['services', facts.services.length === 0], ['reviews', facts.reviews.length === 0], ['hero photo', !i.photos.hero]]
  facts.unknowns = missing.filter(([, m]) => m).map(([k]) => k)
  return Facts.parse(facts)
}
