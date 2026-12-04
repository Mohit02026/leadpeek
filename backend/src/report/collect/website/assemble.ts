import { stamp } from '../context'
import type { CollectContext, Treatment } from '../context'
import type { HomepageFacts, Provenance } from '../../types'
import { bookingDefect } from './defects/bookingLinks'
import type { BookingCandidate } from './defects/bookingLinks'
import { duplicatesDefect } from './defects/duplicates'
import { localPhoneDefect } from './defects/localPhone'
import { missingSchemaDefect } from './defects/missingSchema'
import { testPagesDefect } from './defects/testPages'
import type { SitemapEntry } from './defects/testPages'
import { thinLocationDefect } from './defects/thinLocation'
import { findLocationPages, locationTerms, tokens } from './locationPages'
import { unchecked } from './types'
import type { Defects, Evidence, LinkResult, LocationPages, LocationRef, Outcome, PageFacts } from './types'
import type { RenderedRead } from './renderedRead'

// Joins the six pure defect functions into the contract's `defects` object.

export const toLocationRefs = (ctx: CollectContext): LocationRef[] =>
  ctx.locations.map(l => ({ id: l.id, city: l.city, region: l.region, phone: l.phone, hasProfile: l.cid !== '' }))

function toDefect<E>(o: Outcome<E>, source: Provenance): { status: Outcome<E>['status']; evidence: E | null; note: string | null; source: Provenance | null } {
  return { status: o.status, evidence: o.evidence, note: o.note, source: o.status === 'unchecked' ? null : source }
}

export interface DefectInput {
  ctx: CollectContext
  // Pages that stand on their own (redirects removed), readable or not.
  pages: PageFacts[]
  entries: SitemapEntry[]
  booking: { candidates: BookingCandidate[]; results: LinkResult[] | null; unavailable: string | null }
  siteHost: string
  locationUrls?: Record<string, string>
  renderedRead?: RenderedRead
}

function bookingOutcome(b: DefectInput['booking'], siteHost: string): Outcome<Evidence<'brokenBooking'>> {
  if (b.results === null && b.candidates.length) return unchecked(b.unavailable ?? 'The booking links were not opened in a browser.')
  return bookingDefect(b.candidates, b.results ?? [], siteHost)
}

export function buildDefects(i: DefectInput): { defects: Defects; locationPages: LocationPages } {
  const locations = toLocationRefs(i.ctx)
  const locationPages = findLocationPages(locations, i.pages, i.locationUrls, locationTerms(i.ctx))
  const crawlSource = stamp(i.ctx, 'sitemap crawl', `${i.siteHost} sitemap`)
  const browserQuery = i.booking.candidates[0]?.url ?? i.siteHost
  return {
    locationPages,
    defects: {
      localPhone: toDefect(localPhoneDefect({ pages: i.pages, locations, locationPages, renderedRead: i.renderedRead }), crawlSource),
      duplicatePages: toDefect(duplicatesDefect(i.pages, locations), crawlSource),
      thinLocationPage: toDefect(thinLocationDefect(locations, locationPages), crawlSource),
      missingSchema: toDefect(missingSchemaDefect(i.pages, locations, locationPages), crawlSource),
      testPages: toDefect(testPagesDefect(i.entries, locations), crawlSource),
      brokenBooking: toDefect(bookingOutcome(i.booking, i.siteHost), stamp(i.ctx, 'browser', browserQuery)),
    },
  }
}

const STOP = new Set(['near', 'me', 'in', 'the', 'a', 'and', 'for', 'best', 'cost', 'price'])
const stem = (t: string): string => t.replace(/s$/, '')

const matchesTreatment = (p: PageFacts, t: Treatment): boolean => {
  const want = tokens(t.keyword).filter(w => !STOP.has(w)).map(stem)
  const have = new Set(tokens(p.path).map(stem))
  return want.length > 0 && want.every(w => have.has(w))
}

const pct = (sorted: number[], q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1) + 0.5))]
const round100 = (n: number): number => Math.round(n / 100) * 100

// The word range most treatment pages fall in: 10th to 90th percentile of the
// pages whose path carries a treatment's words, rounded to 100. Needs five pages.
export function treatmentWordRange(pages: PageFacts[], treatments: Treatment[]): { min: number; max: number } | null {
  const words = pages.filter(p => p.status === 'ok' && treatments.some(t => matchesTreatment(p, t))).map(p => p.words).sort((a, b) => a - b)
  return words.length >= 5 ? { min: round100(pct(words, 0.1)), max: round100(pct(words, 0.9)) } : null
}

// A homepage read in pieces (truncated at the byte cap) may have lost its JSON-LD, so it is unchecked, not clear.
export const homepageOf = (pages: PageFacts[]): HomepageFacts | undefined => pages.find(p => p.home && !p.truncated)?.home
