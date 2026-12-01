import { isReadable } from './types'
import type { LocationPages, LocationRef, PageFacts } from './types'
import type { CollectContext } from '../context'
import { stateName } from '../../../lib/usStates'
import { stemWord } from '../tradeWords'

// Which page is "the location page" for a location. Order of trust:
//  1. a URL the caller supplied (the profile's website link);
//  2. a page whose path is the city plus only location words (houston,
//     locations/houston, veterinarian-pontiac-mi): the words every site uses plus the business's own head terms
//     (its primary Google category and first search term), so a path with one more word is a treatment page;
//  3. for a single-location company with a Google profile only, the homepage, because that is where
//     its profile points. Without a profile nothing points anywhere, so the homepage is not a location page.
// A path with any other word (laser-fungus-removal-houston) is a treatment page.

const LOCATION_WORDS = new Set([
  'location', 'locations', 'office', 'offices', 'center', 'centre', 'contact', 'contacts', 'us', 'visit', 'our', 'in', 'near', 'me',
  'the', 'of', 'at', 'branch', 'store', 'shop',
])

// What the business is, in its own words: the primary Google category of each location and the first search term.
// Extra categories ("Pet boarding") and service names stay out: a page named after one is a treatment page.
export function locationTerms(ctx: CollectContext): string[] {
  return [...ctx.locations.map(l => l.categories?.[0] ?? ''), ctx.treatments[0]?.keyword ?? ''].filter(Boolean)
}

const termStems = (terms: readonly string[]): Set<string> => new Set(terms.flatMap(t => tokens(t)).map(stemWord))

export const tokens = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

export function containsSeq(hay: string[], needle: string[]): boolean {
  if (!needle.length) return false
  for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((n, k) => hay[i + k] === n)) return true
  return false
}

function isLocationPath(path: string, loc: LocationRef, terms: ReadonlySet<string>): boolean {
  const pt = tokens(path.split('?')[0])
  const city = tokens(loc.city)
  if (!containsSeq(pt, city)) return false
  const region = new Set([...tokens(loc.region ?? ''), ...tokens(stateName(loc.region ?? ''))])
  const extra = pt.filter(t => !city.includes(t))
  return extra.every(t => LOCATION_WORDS.has(t) || region.has(t) || terms.has(stemWord(t)) || /^[a-z]{2}$/.test(t))
}

const normUrl = (u: string): string => {
  try {
    const x = new URL(u)
    return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}`.toLowerCase()
  } catch { return u }
}

const depth = (p: string): number => p.split('?')[0].split('/').filter(Boolean).length
const isRootPath = (p: string): boolean => p.split('?')[0].replace(/\/+$/, '') === ''

function bestByPath(loc: LocationRef, pages: PageFacts[], terms: ReadonlySet<string>): PageFacts | null {
  // A trailing number ("houston-2") is a duplicate of the real page, never the page itself.
  const hits = pages.filter(p => isReadable(p) && isLocationPath(p.path, loc, terms) && !/^\d+$/.test(tokens(p.path).pop() ?? ''))
  return hits.sort((a, b) => tokens(a.path).length - tokens(b.path).length || depth(a.path) - depth(b.path))[0] ?? null
}

export function findLocationPages(locations: LocationRef[], pages: PageFacts[], suppliedUrls: Record<string, string> = {}, terms: readonly string[] = []): LocationPages {
  const out: LocationPages = new Map()
  const stems = termStems(terms)
  for (const loc of locations) {
    const supplied = suppliedUrls[loc.id]
    const byUrl = supplied ? pages.find(p => normUrl(p.url) === normUrl(supplied)) : undefined
    const home = locations.length === 1 && loc.hasProfile !== false ? pages.find(p => isReadable(p) && isRootPath(p.path)) : undefined
    out.set(loc.id, byUrl ?? bestByPath(loc, pages, stems) ?? home ?? null)
  }
  return out
}
