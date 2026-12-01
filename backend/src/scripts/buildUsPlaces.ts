import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { placeKey } from '../lib/usPlaces'
import { STATE_CODES } from '../lib/usStates'

// Usage: npx tsx src/scripts/buildUsPlaces.ts <2023_Gaz_place_national.txt> [output.json]   (run from backend/)
// Turns the Census Gazetteer places file (tab separated, not kept in the repo) into src/data/usPlaces.json: one row per place with
// the Census suffix removed. Run it once when the list is refreshed; the JSON is what the backend ships.

export interface Cleaned { name: string; alias?: string; cdp: boolean; govt: boolean }

const GOVERNMENT = ['metropolitan government', 'metro government', 'consolidated government', 'unified government', 'urban county']
// Longest first, so "city and borough" is not read as "borough". Matched in lower case only: "Carson City" and "Howard City" are names.
const SUFFIXES = [...GOVERNMENT, 'city and borough', 'metro township', 'zona urbana', 'municipality', 'corporation', 'comunidad', 'plantation', 'township', 'borough', 'village', 'town', 'city', 'urbana', 'CDP']
// Census lists these under the formal name; Google and everyone else use the second one.
const COMMON_NAME = new Set(['San Buenaventura', 'El Paso de Robles'])

const endsWith = (s: string, suffix: string): boolean => s.endsWith(` ${suffix}`)

export function cleanPlaceName(raw: string): Cleaned {
  let s = raw.trim()
  const balance = endsWith(s, '(balance)')
  if (balance) s = s.slice(0, -' (balance)'.length)
  const suffix = SUFFIXES.find(x => endsWith(s, x))
  if (suffix) s = s.slice(0, -(suffix.length + 1))
  const govt = balance || (!!suffix && GOVERNMENT.includes(suffix))
  const cdp = suffix === 'CDP'
  const paren = /^(.*?) \(([^)]+)\)$/.exec(s)
  if (paren) {
    const swap = !cdp && COMMON_NAME.has(paren[1])
    return { name: swap ? paren[2] : paren[1], alias: swap ? paren[1] : paren[2], cdp, govt }
  }
  // "Nashville-Davidson", "Louisville/Jefferson County", "Macon-Bibb County": the consolidated city is known by its first name.
  if (govt || !suffix) {
    const comma = s.indexOf(',')
    const compound = /^(.+?)[-/](.+)$/.exec(s)
    if (comma > 0) return { name: s.slice(0, comma), cdp, govt }
    if (compound) return { name: compound[1], alias: s, cdp, govt }
  }
  // Census books the state's largest city as a CDP under a descriptive name.
  if (s === 'Urban Honolulu') return { name: 'Honolulu', alias: s, cdp, govt }
  return { name: s, cdp, govt }
}

interface Place { st: string; name: string; alias?: string; lat: number; lon: number; cdp: boolean; govt: boolean; sqmi: number }

function parse(text: string): Place[] {
  const states = new Set(STATE_CODES)
  const places: Place[] = []
  for (const line of text.split('\n').slice(1)) {
    const f = line.replace(/\r$/, '').split('\t')
    if (f.length < 12 || !states.has(f[0].trim())) continue
    const c = cleanPlaceName(f[3])
    places.push({ st: f[0].trim(), ...c, lat: Number(f[10]), lon: Number(f[11]), sqmi: Number(f[8]) })
  }
  return places
}

const KM_PER_DEGREE = 111
const close = (a: Place, b: Place): boolean => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * KM_PER_DEGREE < 30

// Louisville is listed twice in Kentucky (the old city and the consolidated government); the plain city is kept so a name never
// looks ambiguous within one state because of how Census books a merger.
function dedupe(places: Place[]): Place[] {
  const kept = new Map<string, Place[]>()
  for (const p of places) {
    const key = `${p.st}|${placeKey(p.name)}|${p.cdp}`
    const same = kept.get(key) ?? []
    const twin = same.findIndex(q => (q.govt || p.govt) && close(p, q))
    if (twin < 0) same.push(p)
    else if (same[twin].govt && !p.govt) same[twin] = p
    kept.set(key, same)
  }
  return [...kept.values()].flat()
}

export function buildData(text: string): Record<string, Array<[string, number, number, number, string?]>> {
  const out: Record<string, Array<[string, number, number, number, string?]>> = {}
  for (const p of dedupe(parse(text)).sort((a, b) => a.st.localeCompare(b.st) || a.name.localeCompare(b.name))) {
    const row: [string, number, number, number, string?] = [p.name, Math.round(p.lat * 1e4) / 1e4, Math.round(p.lon * 1e4) / 1e4, p.cdp ? 1 : 0]
    if (p.alias) row.push(p.alias)
    ;(out[p.st] ??= []).push(row)
  }
  return out
}

function main(): void {
  const [source, target = join(__dirname, '../data/usPlaces.json')] = process.argv.slice(2)
  if (!source) throw new Error('Usage: buildUsPlaces.ts <2023_Gaz_place_national.txt> [output.json]')
  const data = buildData(readFileSync(source, 'utf8'))
  // One state per line keeps the file readable in a diff without paying a line break per place.
  writeFileSync(target, `{\r\n${Object.entries(data).map(([st, rows]) => `${JSON.stringify(st)}:${JSON.stringify(rows)}`).join(',\r\n')}\r\n}\r\n`)
  process.stdout.write(`wrote ${Object.values(data).reduce((n, r) => n + r.length, 0)} places in ${Object.keys(data).length} states to ${target}\n`)
}

if (require.main === module) main()
