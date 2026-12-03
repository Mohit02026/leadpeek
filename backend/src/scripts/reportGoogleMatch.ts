import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadGoogleCities, matchGoogleCity } from '../lib/googlePlaces'
import type { GoogleCity, GoogleMatch } from '../lib/googlePlaces'
import { stateName } from '../lib/usStates'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/reportGoogleMatch.ts [--out <dir>] [--selftest]   (run from backend/)
// Matches every bundled Census place to a Google location, so the real mismatch rate is known before any fallback is built.
// Needs src/data/googleCities.json, which buildGoogleCities.ts writes from the DataForSEO CSV.

export interface CensusPlace { state: string; name: string; lat: number; lon: number; cdp: boolean; alt?: string }
export type Status = 'exact' | 'municipal' | 'neighborhood' | 'ambiguous' | 'none'
export interface Outcome {
  place: CensusPlace
  status: Status
  google: string | null // Google name used when matched
  candidates: string[] // only when ambiguous
  type: string | null // Google location type when matched
  usedAlt: boolean // matched through the other name
}
export interface StateRow { state: string; total: number; matched: number; pct: number }
export interface Summary {
  total: number
  byStatus: Record<Status, number>
  byKind: Record<'incorporated' | 'cdp', Record<Status, number>>
  states: StateRow[] // lowest match rate first
  types: Record<string, number>
  outcomes: Outcome[]
}

// [name, latitude, longitude, 1 for a CDP, other name]
type Row = [string, number, number, number, string?]

const STATUSES: Status[] = ['exact', 'municipal', 'neighborhood', 'ambiguous', 'none']
const DEFAULT_OUT = join(__dirname, '../../../debug/google-match')
const zeroCounts = (): Record<Status, number> => ({ exact: 0, municipal: 0, neighborhood: 0, ambiguous: 0, none: 0 })
const isMatched = (o: Outcome): boolean => o.status === 'exact' || o.status === 'municipal' || o.status === 'neighborhood'

export function loadCensusPlaces(): CensusPlace[] {
  const data = JSON.parse(readFileSync(join(__dirname, '../data/usPlaces.json'), 'utf8')) as Record<string, Row[]>
  return Object.entries(data).flatMap(([state, rows]) =>
    rows.map(([name, lat, lon, cdp, alt]) => ({ state, name, lat, lon, cdp: cdp === 1, alt })))
}

// The other name is only tried when the first name finds nothing.
export function outcomeOf(place: CensusPlace, google: GoogleCity[]): Outcome {
  const region = stateName(place.state)
  let match: GoogleMatch = matchGoogleCity(place.name, region, google)
  let usedAlt = false
  if (match.status === 'none' && place.alt) {
    match = matchGoogleCity(place.alt, region, google)
    usedAlt = match.status !== 'none'
  }
  const base = { place, usedAlt, google: null, candidates: [], type: null }
  if (match.status === 'match') return { ...base, status: match.via, google: match.loc.name, type: match.type }
  if (match.status === 'ambiguous') return { ...base, status: 'ambiguous', candidates: match.names }
  return { ...base, status: 'none' }
}

function countStatuses(list: Outcome[]): Record<Status, number> {
  const out = zeroCounts()
  for (const o of list) out[o.status]++
  return out
}

function stateRows(outcomes: Outcome[]): StateRow[] {
  const groups = new Map<string, Outcome[]>()
  for (const o of outcomes) groups.set(o.place.state, [...(groups.get(o.place.state) ?? []), o])
  return [...groups].map(([state, list]) => {
    const matched = list.filter(isMatched).length
    return { state, total: list.length, matched, pct: (100 * matched) / list.length }
  }).sort((a, b) => a.pct - b.pct || a.state.localeCompare(b.state))
}

function typeCounts(outcomes: Outcome[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const o of outcomes) if (o.type) out[o.type] = (out[o.type] ?? 0) + 1
  return out
}

// Pure: no files, no printing. The selftest calls this directly.
export function summarise(places: CensusPlace[], google: GoogleCity[]): Summary {
  const outcomes = places.map(p => outcomeOf(p, google))
  return {
    total: outcomes.length,
    byStatus: countStatuses(outcomes),
    byKind: {
      incorporated: countStatuses(outcomes.filter(o => !o.place.cdp)),
      cdp: countStatuses(outcomes.filter(o => o.place.cdp)),
    },
    states: stateRows(outcomes),
    types: typeCounts(outcomes.filter(isMatched)),
    outcomes,
  }
}

export const csvLine = (fields: Array<string | number | boolean>): string =>
  fields.map(f => `"${String(f).replace(/"/g, '""')}"`).join(',')

const csvText = (header: string[], rows: Array<Array<string | number | boolean>>): string =>
  [csvLine(header), ...rows.map(csvLine)].join('\n') + '\n'

export function reportFiles(outcomes: Outcome[]): Array<{ file: string; text: string }> {
  const unmatched = outcomes.filter(o => o.status === 'none')
  const ambiguous = outcomes.filter(o => o.status === 'ambiguous')
  const municipal = outcomes.filter(o => o.status === 'municipal')
  return [
    {
      file: 'unmatched.csv',
      text: csvText(['state', 'place', 'cdp', 'lat', 'lon'],
        unmatched.map(o => [o.place.state, o.place.name, o.place.cdp, o.place.lat, o.place.lon])),
    },
    {
      file: 'ambiguous.csv',
      text: csvText(['state', 'place', 'google candidates'],
        ambiguous.map(o => [o.place.state, o.place.name, o.candidates.join(' | ')])),
    },
    {
      file: 'municipal-only.csv',
      text: csvText(['state', 'place', 'google name used'],
        municipal.map(o => [o.place.state, o.place.name, o.google ?? ''])),
    },
  ]
}

const fmtCounts = (c: Record<Status, number>): string => STATUSES.map(s => `${s} ${c[s]}`).join(', ')

function printSummary(s: Summary): void {
  const matched = s.byStatus.exact + s.byStatus.municipal
  console.log(`Census places: ${s.total}, matched ${matched} (${((100 * matched) / s.total).toFixed(1)}%)`)
  console.log(`All: ${fmtCounts(s.byStatus)}`)
  console.log(`Incorporated: ${fmtCounts(s.byKind.incorporated)}`)
  console.log(`CDP: ${fmtCounts(s.byKind.cdp)}`)
  console.log('\nWorst 15 states by match rate:')
  console.log(`${'state'.padEnd(6)}${'total'.padStart(7)}${'matched'.padStart(9)}${'pct'.padStart(8)}`)
  for (const r of s.states.slice(0, 15)) {
    console.log(`${r.state.padEnd(6)}${String(r.total).padStart(7)}${String(r.matched).padStart(9)}${r.pct.toFixed(1).padStart(7)}%`)
  }
  console.log('\nGoogle location types (matched rows):')
  for (const [t, n] of Object.entries(s.types).sort((a, b) => b[1] - a[1])) console.log(`  ${t}: ${n}`)
}

// Pure check of the matcher against hand-written rows; returns true when every case passes.
const SELF_PLACES: CensusPlace[] = [
  { state: 'TX', name: 'Austin', lat: 30.27, lon: -97.74, cdp: false },
  { state: 'OH', name: 'Madison', lat: 41.79, lon: -81.05, cdp: false },
  { state: 'IL', name: 'Springfield', lat: 39.8, lon: -89.65, cdp: false },
  { state: 'TX', name: 'Nowhere Ville', lat: 31, lon: -99, cdp: false },
  { state: 'AZ', name: 'Paradise Valley', lat: 33.53, lon: -111.94, cdp: true },
  { state: 'PA', name: 'Newtown Square', lat: 39.98, lon: -75.4, cdp: false, alt: 'Newtown' },
]

const SELF_GOOGLE: GoogleCity[] = [
  { name: 'Austin', county: 'Travis County', state: 'Texas', code: 1, type: 'City' },
  { name: 'Madison Township', county: 'Lake County', state: 'Ohio', code: 2, type: 'Municipality' },
  { name: 'Springfield', county: 'Sangamon County', state: 'Illinois', code: 3, type: 'City' },
  { name: 'Springfield', county: 'Clark County', state: 'Illinois', code: 4, type: 'City' },
  { name: 'Paradise Valley', county: 'Maricopa County', state: 'Arizona', code: 5, type: 'City' },
  { name: 'Newtown', county: 'Bucks County', state: 'Pennsylvania', code: 6, type: 'Municipality' },
]

const SELF_CASES: Array<{ label: string; name: string; want: Status; usedAlt: boolean; cdp: boolean }> = [
  { label: 'exact', name: 'Austin', want: 'exact', usedAlt: false, cdp: false },
  { label: 'municipal', name: 'Madison', want: 'municipal', usedAlt: false, cdp: false },
  { label: 'ambiguous', name: 'Springfield', want: 'ambiguous', usedAlt: false, cdp: false },
  { label: 'none', name: 'Nowhere Ville', want: 'none', usedAlt: false, cdp: false },
  { label: 'CDP', name: 'Paradise Valley', want: 'exact', usedAlt: false, cdp: true },
  { label: 'alt-name match', name: 'Newtown Square', want: 'exact', usedAlt: true, cdp: false },
]

function runSelftest(): boolean {
  const { outcomes } = summarise(SELF_PLACES, SELF_GOOGLE)
  let allPass = true
  for (const c of SELF_CASES) {
    const o = outcomes.find(x => x.place.name === c.name)
    const pass = !!o && o.status === c.want && o.usedAlt === c.usedAlt && o.place.cdp === c.cdp
    if (!pass) allPass = false
    console.log(`${pass ? 'PASS' : 'FAIL'} ${c.label}: ${c.name} -> ${o?.status ?? 'missing'} (want ${c.want})`)
  }
  console.log(allPass ? 'Selftest passed' : 'Selftest FAILED')
  return allPass
}

function writeReports(dir: string, outcomes: Outcome[]): void {
  mkdirSync(dir, { recursive: true })
  for (const f of reportFiles(outcomes)) writeFileSync(join(dir, f.file), f.text, 'utf8')
}

function argValue(name: string): string | null {
  const i = process.argv.indexOf(name)
  return i >= 0 ? process.argv[i + 1] ?? null : null
}

function main(): void {
  if (process.argv.includes('--selftest')) process.exit(runSelftest() ? 0 : 1)
  const google = loadGoogleCities()
  if (google.length === 0) {
    console.error('No Google locations loaded: run buildGoogleCities.ts with the DataForSEO CSV first.')
    process.exit(2)
  }
  const summary = summarise(loadCensusPlaces(), google)
  printSummary(summary)
  const dir = argValue('--out') ?? DEFAULT_OUT
  writeReports(dir, summary.outcomes)
  console.log(`\nFull lists written to ${dir}`)
}

main()
