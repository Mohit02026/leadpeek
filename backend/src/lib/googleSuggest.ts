import { loadGoogleCities, toRow } from './googlePlaces'
import type { GoogleCity } from './googlePlaces'
import { placeKey } from './usPlaces'
import { STATE_CODES, stateAbbr, stateName } from './usStates'

// Suggestions for the report form's city box, taken only from Google's own location list: every row offered is one a run can name
// without a lookup. Neighborhoods, postal codes and counties are left out, because a run searches a city, not a part of one.

export interface GoogleSuggestion {
  label: string
  city: string
  region: string
  county: string | null
  googleName: string
  googleCode: number
  type: string
}

// The pair the form sends back for a picked suggestion: Google's name for the place and its location code.
export interface GooglePick { name: string; code: number }

// Borough rows are left out: the city search behind a run rejects them (a Municipality of the same name works).
const TYPE_RANK = new Map<string, number>([['City', 0], ['Municipality', 1]])
const MIN_KEY = 2

interface Entry { city: GoogleCity; key: string; tails: string[]; state: string | null; rank: number }
interface Reading { key: string; states: Set<string> | null }
interface Hit { entry: Entry; tier: number }

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

function entryOf(city: GoogleCity): Entry {
  const parts = placeKey(city.name).split(' ')
  return {
    city,
    key: parts.join(' '),
    tails: parts.slice(1).map((_, i) => parts.slice(i + 1).join(' ')),
    state: stateAbbr(city.state),
    rank: TYPE_RANK.get(city.type) ?? TYPE_RANK.size,
  }
}

// Built once, on the first keystroke: the list is about 24,000 rows of the suggested types.
let index: Entry[] | null = null
function entries(): Entry[] {
  if (!index) index = loadGoogleCities().filter(c => TYPE_RANK.has(c.type)).map(entryOf)
  return index
}

// Every state whose code or name starts with the text; a whole code or name means just that state.
function statesStarting(text: string): Set<string> {
  const t = text.toLowerCase().replace(/[.']/g, '').replace(/\s+/g, ' ').trim()
  const whole = stateAbbr(t)
  if (whole) return new Set([whole])
  return new Set(STATE_CODES.filter(c => c.toLowerCase().startsWith(t) || stateName(c).toLowerCase().startsWith(t)))
}

// "warminster, pa", "warminster, penn" or "warminster pa": a state after a comma, or a state as the last word or two. The text as
// typed is always read first, so "Port Washington" is never read as Port in Washington state.
function readings(query: string): Reading[] {
  const comma = query.split(',')
  if (comma.length > 1) {
    const text = comma[1].trim()
    const states = text ? statesStarting(text) : null
    return states && states.size === 0 ? [] : [{ key: placeKey(comma[0]), states }]
  }
  const words = placeKey(query).split(' ')
  const tails = [1, 2].flatMap((n): Reading[] => {
    const st = words.length > n ? stateAbbr(words.slice(-n).join(' ')) : null
    return st ? [{ key: words.slice(0, -n).join(' '), states: new Set([st]) }] : []
  })
  return [{ key: placeKey(query), states: null }, ...tails]
}

// 0 exact name, 1 name starts with the text, 2 a later word starts with it, 3 name contains it, -1 no match.
function tierOf(e: Entry, key: string): number {
  if (e.key === key) return 0
  if (e.key.startsWith(key)) return 1
  if (e.tails.some(t => t.startsWith(key))) return 2
  return e.key.includes(key) ? 3 : -1
}

function hitsOf(r: Reading): Hit[] {
  const hits: Hit[] = []
  for (const entry of entries()) {
    if (r.states && (!entry.state || !r.states.has(entry.state))) continue
    const tier = tierOf(entry, r.key)
    if (tier >= 0) hits.push({ entry, tier })
  }
  return hits
}

// Inside a tier: City before Municipality, then by name, state and county, so the order never depends on the list's.
const order = (a: Hit, b: Hit): number =>
  a.tier - b.tier || a.entry.rank - b.entry.rank || byText(a.entry.key, b.entry.key) || byText(a.entry.city.state, b.entry.city.state)
  || byText(a.entry.city.county ?? '', b.entry.city.county ?? '') || a.entry.city.code - b.entry.city.code

const suggestionOf = (c: GoogleCity): GoogleSuggestion => ({
  label: [c.name, c.county, c.state].filter((p): p is string => !!p).join(', '),
  city: c.name,
  region: c.state,
  county: c.county,
  googleName: toRow(c).locationName,
  googleCode: c.code,
  type: c.type,
})

export function suggestGooglePlaces(q: string, limit: number): GoogleSuggestion[] {
  const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0
  if (max === 0) return []
  for (const r of readings(q)) {
    if (r.key.length < MIN_KEY) continue
    const hits = hitsOf(r)
    if (hits.length) return hits.sort(order).slice(0, max).map(h => suggestionOf(h.entry.city))
  }
  return []
}

// "Warminster Township,Pennsylvania,United States" -> "Warminster Township, Pennsylvania" (the label a suggestion shows).
export const labelOfGoogleName = (name: string): string => name.replace(/,United States$/, '').split(',').join(', ')

let byCode: Map<number, GoogleCity> | null = null

// A form's pick is accepted only when the name and code are a row of Google's list as written: a code alone is a row's id, not proof.
export function googleCityOf(pick: GooglePick): GoogleCity | null {
  if (!byCode) byCode = new Map(loadGoogleCities().map(c => [c.code, c] as const))
  const c = byCode.get(pick.code)
  return c && toRow(c).locationName === pick.name ? c : null
}
