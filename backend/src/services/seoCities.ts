import { z } from 'zod'
import { matchGoogleCity } from '../lib/googlePlaces'
import { labelOfGoogleName, suggestGooglePlaces } from '../lib/googleSuggest'
import type { GoogleSuggestion } from '../lib/googleSuggest'

// The city box of the report form: suggestions while typing, and what a typed city will be read as when the estimate is made.
// Both use Google's own location list, the one a run names a city with; neither makes any paid call.

export const DEFAULT_SUGGESTIONS = 8
export const MAX_SUGGESTIONS = 10

export const CitiesQuery = z.object({
  q: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(MAX_SUGGESTIONS).optional(),
})

export type CitiesResult = { status: 200; body: { suggestions: GoogleSuggestion[] } } | { status: 400; body: { error: string } }

// Handler logic of GET /seo/cities, kept free of Express so it can be tested directly. The error text never echoes the input or the schema.
export function citySuggestions(query: unknown): CitiesResult {
  const parsed = CitiesQuery.safeParse(query)
  if (!parsed.success) return { status: 400, body: { error: 'Enter 1 to 80 characters for the city' } }
  return { status: 200, body: { suggestions: suggestGooglePlaces(parsed.data.q, parsed.data.limit ?? DEFAULT_SUGGESTIONS) } }
}

export interface CityReading {
  typed: string
  status: 'exact' | 'fuzzy' | 'ambiguous' | 'unknown' | 'none'
  place?: string
  states?: string[]
  note?: string
}

// A location as the run keeps it: the typed city and region, and the Google pick when the form made one.
export interface CityLocation { city?: string; region?: string; google?: { name: string; code: number } }

const NOT_IN_LIST = "Not in Google's list: pick a place from the suggestions"

// A pick from the form is read as that Google place, with no matching. A typed city is read the way the run reads it (the bundled list,
// one City row or none); a name that is not on the list is not searched as if it were.
export function readCity(typed: string, loc: CityLocation): CityReading {
  const text = typed.trim()
  if (loc.google) {
    const place = labelOfGoogleName(loc.google.name)
    return { typed: text, status: 'exact', place, note: `Searching in: ${place}` }
  }
  if (!loc.city?.trim()) return { typed: '', status: 'none' }
  const m = matchGoogleCity(loc.city, loc.region ?? null)
  if (m.status === 'match') {
    const place = labelOfGoogleName(m.loc.name)
    return { typed: text, status: 'exact', place, note: `Searching in: ${place}` }
  }
  if (m.status === 'ambiguous') {
    const states = [...new Set(m.names.map(n => n.split(',').slice(-2)[0]))].sort()
    return { typed: text, status: 'ambiguous', states, note: `${loc.city.trim()} matches ${m.names.length} places in Google's list: pick one from the suggestions` }
  }
  return { typed: text, status: 'unknown', note: NOT_IN_LIST }
}

export const readCities = (typed: string[], locations: CityLocation[]): CityReading[] =>
  locations.map((l, i) => readCity(typed[i] ?? '', l))
