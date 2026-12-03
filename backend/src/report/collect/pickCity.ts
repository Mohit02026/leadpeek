import { placeKey } from '../../lib/usPlaces'
import { stateName } from '../../lib/usStates'
import { norm } from './nameMatch'

// Google names a US place several ways: "Warminster Township,Pennsylvania", "Shelby Township,Macomb County,Michigan", or under the
// type "Municipality" instead of "City". The profile and the typed city say the bare name, so a match is tried in this order and the
// first rung with a candidate in the wanted state decides; two candidates on that rung are never guessed between. The same ladder
// serves the live search_serp_locations reply and the bundled Google list (lib/googlePlaces.ts), so the two cannot disagree.

export interface SerpRow { locationName: string; locationCode: number; locationType: string }
export interface SerpLoc { name: string; code: number }
export type CityMatch =
  | { status: 'match'; loc: SerpLoc; via: 'exact' | 'municipal' | 'neighborhood'; type: string }
  | { status: 'ambiguous'; names: string[] }
  | { status: 'none' }
type Via = 'exact' | 'municipal' | 'neighborhood'

const MUNICIPAL = /\b(charter township|township|twp|town of|village of|city of|borough of|borough)\b/g
const NYC_BOROUGHS = new Set(['brooklyn', 'queens', 'the bronx', 'bronx', 'manhattan', 'staten island'])
// OpenSEO's city search rejects Borough rows (tested 3 Dec 2026: Brooklyn failed, Lower Merion Township as a Municipality worked), so they are never picked.
const PLACE_TYPES = new Set(['City', 'Municipality'])
// Census says "Boise City" and "Kenneth City"; Google may drop the word. Tried only after the full name found nothing.
// Off: a Neighborhood row is a part of some city, so a same-name match is not proof it is the town. Flip only after checking the matches.
const ALLOW_NEIGHBORHOOD = false
const TRAILING = /\s+(city|town|village|borough|township)$/i
const first = (l: SerpRow): string => l.locationName.split(',')[0]

// Null when the rung has no candidate at all, so the next rung is tried.
function decide(cands: SerpRow[], via: Via): CityMatch | null {
  if (!cands.length) return null
  const cities = cands.filter(l => l.locationType === 'City')
  const lone = cities.length === 1 ? cities[0] : cities.length === 0 && cands.length === 1 ? cands[0] : undefined
  if (lone) return { status: 'match', loc: { name: lone.locationName, code: lone.locationCode }, via, type: lone.locationType }
  return { status: 'ambiguous', names: cands.map(l => l.locationName) }
}

// A state that was given is a filter, not a hint: a lone city of another state would put the report in the wrong market.
// The state must be a whole part of the name, so "West Virginia" is not Virginia.
export function matchLocations(list: SerpRow[], city: string, region: string | null): CityMatch {
  const state = region ? norm(stateName(region)) : ''
  const wantedCity = NYC_BOROUGHS.has(norm(city)) && state === 'new york' ? 'New York' : city
  // Census says "St. Louis", Google says "Saint Louis": both spellings of one name count.
  const same = (name: string): boolean => norm(name) === norm(wantedCity) || placeKey(name) === placeKey(wantedCity)
  const bare = (name: string): string => norm(name).replace(MUNICIPAL, ' ').replace(/\s+/g, ' ').trim()
  const inState = (l: SerpRow): boolean => !state || l.locationName.split(',').some(p => norm(p) === state)
  const places = list.filter(l => PLACE_TYPES.has(l.locationType) && inState(l))
  const exact = places.filter(l => same(first(l)))
  const municipal = places.filter(l => !same(first(l)) && bare(first(l)) === bare(wantedCity))
  const trimmed = wantedCity.replace(TRAILING, '')
  const trailing = trimmed === wantedCity ? [] : places.filter(l => norm(first(l)) === norm(trimmed))
  // Last rung: Google lists many small towns only as a Neighborhood; never preferred over a City, Municipality or Borough.
  const hoods = !ALLOW_NEIGHBORHOOD ? [] : list.filter(l => l.locationType === 'Neighborhood' && inState(l) && (same(first(l)) || bare(first(l)) === bare(wantedCity)))
  return decide(exact, 'exact') ?? decide(municipal, 'municipal') ?? decide(trailing, 'municipal') ?? decide(hoods, 'neighborhood') ?? { status: 'none' }
}

export function pickCity(list: SerpRow[], city: string, region: string | null): SerpLoc | null {
  const m = matchLocations(list, city, region)
  return m.status === 'match' ? m.loc : null
}
