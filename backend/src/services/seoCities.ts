import { z } from 'zod'
import { resolvePlace, suggestPlaces } from '../lib/usPlaces'
import type { Suggestion } from '../lib/usPlaces'

// The city box of the report form: suggestions while typing, and what a typed city will be read as when the estimate is made.
// Both use the bundled US place list the run itself uses; neither makes any paid call.

export const DEFAULT_SUGGESTIONS = 8
export const MAX_SUGGESTIONS = 10

export const CitiesQuery = z.object({
  q: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(MAX_SUGGESTIONS).optional(),
})

export type CitiesResult = { status: 200; body: { suggestions: Suggestion[] } } | { status: 400; body: { error: string } }

// Handler logic of GET /seo/cities, kept free of Express so it can be tested directly. The error text never echoes the input or the schema.
export function citySuggestions(query: unknown): CitiesResult {
  const parsed = CitiesQuery.safeParse(query)
  if (!parsed.success) return { status: 400, body: { error: 'Enter 1 to 80 characters for the city' } }
  return { status: 200, body: { suggestions: suggestPlaces(parsed.data.q, parsed.data.limit ?? DEFAULT_SUGGESTIONS) } }
}

export interface CityReading {
  typed: string
  status: 'exact' | 'fuzzy' | 'ambiguous' | 'unknown' | 'none'
  place?: string
  states?: string[]
  note?: string
}

const SHOWN_STATES = 6

// Same judgement as report/collect/typedCity: a name shared by two or more states is ambiguous; one state with several places of the
// name is left to Google's own list, so it is "unknown" here (the city goes through as typed).
export function readCity(typed: string, city: string | undefined, region: string | undefined): CityReading {
  const text = typed.trim()
  if (!city?.trim()) return { typed: '', status: 'none' }
  const r = resolvePlace(city, region ?? null)
  if (r.status === 'exact' || r.status === 'fuzzy') {
    const place = `${r.place.name}, ${r.place.stateName}`
    return { typed: text, status: r.status, place, note: r.status === 'fuzzy' ? `Read '${text}' as ${place}` : `Searching in: ${place}` }
  }
  if (r.status === 'ambiguous') {
    const states = [...new Set(r.candidates.map(c => c.state))].sort()
    if (states.length > 1) {
      const names = new Set(r.candidates.map(c => c.name))
      const shown = states.slice(0, SHOWN_STATES).join(', ') + (states.length > SHOWN_STATES ? ', ...' : '')
      return { typed: text, status: 'ambiguous', states, note: `${names.size === 1 ? [...names][0] : text} exists in ${states.length} states (${shown}). Add the state for an accurate market.` }
    }
  }
  return { typed: text, status: 'unknown', note: `Searching in: ${text || city} (used as typed)` }
}

export const readCities = (typed: string[], locations: Array<{ city?: string; region?: string }>): CityReading[] =>
  locations.map((l, i) => readCity(typed[i] ?? '', l.city, l.region))
