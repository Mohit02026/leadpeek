import { z } from 'zod'
import { matchLocations } from '../report/collect/pickCity'
import type { CityMatch, SerpRow } from '../report/collect/pickCity'
import { norm } from '../report/collect/nameMatch'
import { stateName } from './usStates'

// The bundled list of Google's US locations (DataForSEO CSV, built by scripts/buildGoogleCities.ts). A city found here is named
// without a live search_serp_locations call; anything the list cannot settle goes to the live lookup as before. With no file, or
// an empty one, the list is empty and nothing changes.

export interface GoogleCity { name: string; county: string | null; state: string; code: number; type: string }
export type GoogleMatch = CityMatch
// [name, county or null, location code, location type]
const Row = z.tuple([z.string().min(1), z.string().min(1).nullable(), z.number().int(), z.string().min(1)])
export type GoogleRow = z.infer<typeof Row>
const Meta = z.object({ built: z.string().nullable(), source: z.string().nullable(), rows: z.number().int().min(0) })
const Bundle = z.object({ _meta: Meta }).passthrough()
const States = z.record(z.array(Row))
// A type-only reference makes tsc emit the JSON beside the compiled module (dist/data); the require below loads it on first use.
export type GoogleData = typeof import('../data/googleCities.json')

// Throws on a file that is there but malformed: a bad bundle must not quietly match nothing.
export function flattenBundle(raw: unknown): GoogleCity[] {
  const parsed = Bundle.parse(raw)
  const states = States.parse(Object.fromEntries(Object.entries(parsed).filter(([key]) => key !== '_meta')))
  return Object.entries(states).flatMap(([state, rows]) =>
    rows.map(([name, county, code, type]): GoogleCity => ({ name, county, state, code, type })))
}

// A missing file means the list is not built yet; any other failure to read it is an error.
function readBundled(): GoogleCity[] {
  let raw: unknown
  try { raw = require('../data/googleCities.json') } catch (e) {
    if (e instanceof Error && 'code' in e && e.code === 'MODULE_NOT_FOUND') return []
    throw e
  }
  return flattenBundle(raw)
}

let cached: GoogleCity[] | null = null
export function loadGoogleCities(): GoogleCity[] {
  if (!cached) cached = readBundled()
  return cached
}

export const toRow = (c: GoogleCity): SerpRow => ({
  locationName: [c.name, c.county, c.state, 'United States'].filter((p): p is string => p !== null).join(','),
  locationCode: c.code,
  locationType: c.type,
})

interface Index { all: SerpRow[]; byState: Map<string, SerpRow[]> }
// Built once per list: the list is a few tens of thousands of rows and a run asks for one city at a time.
const indexes = new WeakMap<GoogleCity[], Index>()

function indexOf(data: GoogleCity[]): Index {
  const hit = indexes.get(data)
  if (hit) return hit
  const byState = new Map<string, SerpRow[]>()
  const all: SerpRow[] = []
  for (const c of data) {
    const row = toRow(c)
    all.push(row)
    const key = norm(c.state)
    const list = byState.get(key)
    if (list) list.push(row)
    else byState.set(key, [row])
  }
  const index: Index = { all, byState }
  indexes.set(data, index)
  return index
}

// The state narrows the rows first; matchLocations applies the same ladder as the live lookup.
export function matchGoogleCity(city: string, region: string | null, data: GoogleCity[] = loadGoogleCities()): GoogleMatch {
  const index = indexOf(data)
  const rows = region ? (index.byState.get(norm(stateName(region))) ?? []) : index.all
  return matchLocations(rows, city, region)
}
