import { unchecked, clear, found } from '../types'
import { NO_BOOKING_LINK_NOTE } from '../../../types/website'
import type { Evidence, LinkResult, Outcome, PageFacts } from '../types'

// Defect 6: a booking or call-to-action link that errors. This file is the pure
// part: choosing which links to open and turning the browser's findings into
// evidence. The browser itself is in ../browser.ts.

type E = Evidence<'brokenBooking'>

export interface BookingCandidate { url: string; foundOnPath: string; pages: number }

const BOOKING_TEXT = /\b(?:book(?:ing)?|schedule|appointments?|reserve|reservation)\b/i
const BOOKING_PATH = /book|schedul|appointment|reserv/i // a path or host that carries one of these words
const SKIP_PATH = /\/(?:blog|news|category|tag|post|posts|author)\/|(?:fee|class|hours|office|price|pricing|rate|event|payment|pay|delivery|bus)-schedule/i
const SKIP_HOST = /(?:^|\.)(?:facebook|instagram|twitter|x|linkedin|youtube|tiktok|pinterest|google|maps\.apple|yelp)\.(?:com|co|be)$/i

function clean(href: string): URL | null {
  try {
    const u = new URL(href.trim().replace(/(?:%20)+$/, ''))
    u.hash = ''
    return /^https?:$/.test(u.protocol) ? u : null
  } catch { return null }
}

export function isBookingLink(href: string, text: string): boolean {
  const u = clean(href)
  if (!u || SKIP_HOST.test(u.hostname) || SKIP_PATH.test(u.pathname) || text.length > 60) return false
  return BOOKING_TEXT.test(text) || BOOKING_PATH.test(u.hostname + u.pathname)
}

const keyOf = (u: URL): string => `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase()

// The links worth opening, most trusted first: a contact/booking URL the caller
// supplied, then the links found on the most pages. Capped, because each is a real page load.
export function pickBookingLinks(pages: PageFacts[], contactUrl: string | null = null, max = 6): BookingCandidate[] {
  const byKey = new Map<string, BookingCandidate>()
  const supplied = contactUrl ? clean(contactUrl) : null
  if (supplied) byKey.set(keyOf(supplied), { url: supplied.href, foundOnPath: '(supplied contact link)', pages: 1_000_000 })
  for (const p of pages) {
    const seenHere = new Set<string>()
    for (const l of p.links) {
      const u = clean(l.href)
      if (!u || !isBookingLink(l.href, l.text) || seenHere.has(keyOf(u))) continue
      seenHere.add(keyOf(u))
      const prev = byKey.get(keyOf(u))
      byKey.set(keyOf(u), prev ? { ...prev, pages: prev.pages + 1 } : { url: u.href, foundOnPath: p.path, pages: 1 })
    }
  }
  return [...byKey.values()].sort((a, b) => b.pages - a.pages).slice(0, max)
}

const VENDORS: Array<[RegExp, string]> = [
  [/meevo|gomeevo/, 'Meevo'], [/housecallpro/, 'Housecall Pro'], [/\bas\.me$|acuityscheduling/, 'Acuity Scheduling'],
  [/squareup|square\.site/, 'Square'], [/vagaro/, 'Vagaro'], [/mindbody|mindbodyonline|booker\.com/, 'Mindbody'],
  [/boulevard|joinblvd/, 'Boulevard'], [/jane\.app/, 'Jane'], [/zenoti/, 'Zenoti'], [/calendly/, 'Calendly'],
  [/setmore/, 'Setmore'], [/booksy/, 'Booksy'], [/fresha/, 'Fresha'], [/glossgenius/, 'GlossGenius'], [/nexhealth/, 'NexHealth'],
  [/servicetitan/, 'ServiceTitan'], [/jobber/, 'Jobber'], [/opentable/, 'OpenTable'], [/schedulicity/, 'Schedulicity'],
]

export function vendorName(host: string): string {
  return VENDORS.find(([re]) => re.test(host.toLowerCase()))?.[1] ?? host.replace(/^www\./, '')
}

function linkPathOf(url: string, siteHost: string): string {
  const u = new URL(url)
  const same = u.hostname.replace(/^www\./, '') === siteHost.replace(/^www\./, '')
  return same ? u.pathname + u.search : `${u.hostname}${u.pathname}${u.search}`
}

function forwardsTo(r: LinkResult): string | null {
  if (!r.finalUrl) return null
  try {
    const from = new URL(r.url).hostname.replace(/^www\./, '')
    const to = new URL(r.finalUrl).hostname.replace(/^www\./, '')
    return from === to ? null : vendorName(to)
  } catch { return null }
}

export function bookingDefect(cands: BookingCandidate[], results: LinkResult[], siteHost: string): Outcome<E> {
  if (!cands.length) return unchecked(NO_BOOKING_LINK_NOTE)
  const done = results.filter(r => !r.inconclusive)
  const bad = done.find(r => r.errorText !== null)
  if (bad) {
    const cand = cands.find(c => c.url === bad.url) ?? cands[0]
    return found({ foundOnPath: cand.foundOnPath, linkPath: linkPathOf(bad.url, siteHost), forwardsTo: forwardsTo(bad), errorText: bad.errorText ?? '', openedInBrowser: !bad.viaFetch })
  }
  if (!done.length) return unchecked('The booking links could not be opened in a browser (blocked, timed out or no browser available).')
  const skipped = results.length - done.length
  return { ...clear<E>(), note: skipped ? `${skipped} of ${results.length} booking links could not be judged (blocked or timed out); the rest opened cleanly.` : null }
}
