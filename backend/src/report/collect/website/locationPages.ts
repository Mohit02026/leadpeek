import { isReadable } from './types'
import type { LocationPages, LocationRef, PageFacts } from './types'

// Which page is "the location page" for a location. Order of trust:
//  1. a URL the caller supplied (the profile's website link);
//  2. a page whose path is the city plus only location words (houston,
//     locations/houston, med-spa-houston-tx);
//  3. for a single-location company with a Google profile only, the homepage, because that is where
//     its profile points. Without a profile nothing points anywhere, so the homepage is not a location page.
// A path with any other word (laser-fungus-removal-houston) is a treatment page.

const LOCATION_WORDS = new Set([
  'location', 'locations', 'med', 'medspa', 'spa', 'clinic', 'office', 'offices', 'studio', 'center', 'centre',
  'contact', 'contacts', 'us', 'visit', 'our', 'in', 'near', 'me', 'the', 'of', 'at', 'tx', 'texas', 'branch', 'store', 'shop',
])

export const tokens = (s: string): string[] => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

export function containsSeq(hay: string[], needle: string[]): boolean {
  if (!needle.length) return false
  for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((n, k) => hay[i + k] === n)) return true
  return false
}

function isLocationPath(path: string, loc: LocationRef): boolean {
  const pt = tokens(path.split('?')[0])
  const city = tokens(loc.city)
  if (!containsSeq(pt, city)) return false
  const region = new Set(tokens(loc.region ?? ''))
  const extra = pt.filter(t => !city.includes(t))
  return extra.every(t => LOCATION_WORDS.has(t) || region.has(t) || /^[a-z]{2}$/.test(t))
}

const normUrl = (u: string): string => {
  try {
    const x = new URL(u)
    return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}`.toLowerCase()
  } catch { return u }
}

const depth = (p: string): number => p.split('?')[0].split('/').filter(Boolean).length
const isRootPath = (p: string): boolean => p.split('?')[0].replace(/\/+$/, '') === ''

function bestByPath(loc: LocationRef, pages: PageFacts[]): PageFacts | null {
  // A trailing number ("houston-2") is a duplicate of the real page, never the page itself.
  const hits = pages.filter(p => isReadable(p) && isLocationPath(p.path, loc) && !/^\d+$/.test(tokens(p.path).pop() ?? ''))
  return hits.sort((a, b) => tokens(a.path).length - tokens(b.path).length || depth(a.path) - depth(b.path))[0] ?? null
}

export function findLocationPages(locations: LocationRef[], pages: PageFacts[], suppliedUrls: Record<string, string> = {}): LocationPages {
  const out: LocationPages = new Map()
  for (const loc of locations) {
    const supplied = suppliedUrls[loc.id]
    const byUrl = supplied ? pages.find(p => normUrl(p.url) === normUrl(supplied)) : undefined
    const home = locations.length === 1 && loc.hasProfile !== false ? pages.find(p => isReadable(p) && isRootPath(p.path)) : undefined
    out.set(loc.id, byUrl ?? bestByPath(loc, pages) ?? home ?? null)
  }
  return out
}
