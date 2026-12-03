import { phoneDigits } from '../collect/website/phones'

// Compares a Google profile's street address and phone with the homepage. Pure: the same strings give the same answer.
// A null answer means the two cannot be compared (no number, no name, unparseable), so the caller makes no claim.

export type AddressVerdict = 'match' | 'number' | 'name'

export interface Street { number: string; name: string }

// Unit words end the street: "123 Main St, Suite 200" and "123 Main St #200" are both "123 main st".
const UNIT_WORDS = new Set(['suite', 'ste', 'unit', 'floor', 'fl', 'apt', 'apartment', 'bldg', 'building', 'room', 'rm'])

// Equal once abbreviated: St/Street, Rd/Road, N/North and so on.
const SAME_AS: Record<string, string> = {
  street: 'st', road: 'rd', avenue: 'ave', av: 'ave', boulevard: 'blvd', drive: 'dr', lane: 'ln', court: 'ct',
  highway: 'hwy', hw: 'hwy', parkway: 'pkwy', place: 'pl', circle: 'cir', expressway: 'expy', freeway: 'fwy', terrace: 'ter', trail: 'trl',
  north: 'n', south: 's', east: 'e', west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw',
}

function words(s: string): string[] {
  return s.toLowerCase().replace(/#/g, ' # ').replace(/[^a-z0-9#\s]/g, ' ').split(/\s+/).filter(Boolean)
}

// Profile addresses carry the city after a comma; the street is what comes before the first one.
export function parseStreet(raw: string): Street | null {
  const kept: string[] = []
  for (const w of words(raw.split(',')[0] ?? '')) {
    if (UNIT_WORDS.has(w) || w.startsWith('#')) break
    kept.push(w)
  }
  const [number, ...rest] = kept
  if (!number || !/^\d+[a-z]?$/.test(number) || !rest.length) return null
  return { number, name: rest.map(w => SAME_AS[w] ?? w).join(' ') }
}

export function addressVerdict(profileAddress: string, siteAddresses: string[]): AddressVerdict | null {
  const mine = parseStreet(profileAddress)
  const sites = siteAddresses.map(parseStreet).filter((s): s is Street => s !== null)
  if (!mine || !sites.length) return null
  if (sites.some(s => s.number === mine.number && s.name === mine.name)) return 'match'
  return sites.some(s => s.number === mine.number) ? 'name' : 'number'
}

// Phones are compared by their last ten digits; anything shorter cannot be judged.
export function phonesDiffer(profilePhone: string, sitePhone: string): boolean | null {
  const a = phoneDigits(profilePhone)
  const b = phoneDigits(sitePhone)
  if (a.length !== 10 || b.length !== 10) return null
  return a !== b
}
