import { phoneDigits } from '../phones'
import { isReadable, unchecked, clear, found } from '../types'
import type { Evidence, LocationPages, LocationRef, Outcome, PageFacts } from '../types'
import type { RenderedRead } from '../renderedRead'

// Defect 1: the phone on each Google profile against the phone the location page shows.

type E = Evidence<'localPhone'>

function mostCommon(pages: PageFacts[], skip: Set<string>): string | null {
  const counts = new Map<string, number>()
  for (const p of pages) for (const ph of p.phones) if (!skip.has(phoneDigits(ph))) counts.set(ph, (counts.get(ph) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

export interface LocalPhoneInput { pages: PageFacts[]; locations: LocationRef[]; locationPages: LocationPages; renderedRead?: RenderedRead }

const NO_PHONE_NOTE = 'No phone number could be read on any page, and the pages may need JavaScript to show one, so the site was not judged.'

// A plain read with no phone on any page may only mean the text is drawn in the browser. Only a browser read that came back is a fair read of an absent phone.
function phonesUnreadable(readable: PageFacts[], renderedRead: RenderedRead): boolean {
  return renderedRead !== 'done' && !readable.some(p => p.phones.length > 0)
}

function rowFor(l: LocationRef, page: PageFacts | null): E['locationPages'][number] {
  const all = page?.phones ?? []
  const mine = l.phone ? phoneDigits(l.phone) : null
  // The list printed in the evidence is short; the match runs over every phone found on the page.
  return { locationId: l.id, url: page?.url ?? null, phonesShown: all.slice(0, 6), showsProfilePhone: mine !== null && all.some(s => phoneDigits(s) === mine) }
}

export function localPhoneDefect(i: LocalPhoneInput): Outcome<E> {
  const readable = i.pages.filter(isReadable)
  const withPhone = i.locations.filter(l => l.phone)
  if (!withPhone.length) return unchecked('No location has a phone number on its Google profile, so there is nothing to compare the site against.')
  const withPage = withPhone.filter(l => i.locationPages.get(l.id))
  // A location page cut at the byte cap may show the phone past the cut, so it is not judged.
  const judged = withPage.filter(l => !i.locationPages.get(l.id)?.truncated)
  if (!withPage.length) return unchecked('No location page could be identified in the sitemap for any location with a profile phone.')
  if (!judged.length) return unchecked('The location pages were too large to read in full, so their phone numbers cannot be judged.')
  if (phonesUnreadable(readable, i.renderedRead ?? 'not-needed')) return unchecked(NO_PHONE_NOTE)
  const profile = new Set(withPhone.map(l => phoneDigits(l.phone ?? '')))
  const rows = i.locations.slice(0, 4).map(l => rowFor(l, i.locationPages.get(l.id) ?? null))
  const evidence: E = {
    sitePhone: mostCommon(readable, profile) ?? mostCommon(readable, new Set()),
    profilePhones: withPhone.map(l => l.phone ?? '').slice(0, 4),
    locationPages: rows,
    pagesWithLocalPhones: readable.filter(p => p.phones.some(s => profile.has(phoneDigits(s)))).length,
    pagesChecked: readable.length,
  }
  const wrong = judged.filter(l => !rows.find(r => r.locationId === l.id)?.showsProfilePhone)
  const skipped = i.locations.length - judged.length
  const note = skipped > 0 ? `${skipped} location(s) had no page, no profile phone or a page too large to read in full and were not judged.` : null
  return wrong.length ? found(evidence, note) : clear(evidence)
}
