import { placeOf, stateAbbr, stateName } from './usStates'

// A bundled list of US places (Census places: cities, towns, villages, boroughs and CDPs of the 50 states and DC) so the targeted
// city is read the same way every time: no new paid call, and a wrong state is never accepted for a lone name.

export interface PlaceHit { name: string; state: string; stateName: string; lat: number; lon: number; cdp: boolean }
export type NearPlace = PlaceHit & { km: number }
export type PlaceResolution =
  | { status: 'exact' | 'fuzzy'; place: PlaceHit }
  | { status: 'ambiguous'; candidates: PlaceHit[] }
  | { status: 'unknown' }

// [name, latitude, longitude, 1 for a CDP, other name the place is known by]
type Row = [string, number, number, number, string?]
// A type-only reference makes tsc emit the JSON beside the compiled module (dist/data); the require below is what loads it, once, on first use.
export type PlaceData = typeof import('../data/usPlaces.json')

interface Index { places: PlaceHit[]; byKey: Map<string, number[]>; keysByState: Map<string, string[]>; allKeys: string[] }

const strip = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
const WORDS: Record<string, string> = { st: 'saint', ste: 'sainte', ft: 'fort', mt: 'mount' }

// One spelling for a place name on both sides: case, accents, punctuation, Saint/Fort/Mount abbreviations and "Mc Allen" spacing.
export function placeKey(s: string): string {
  const words = strip(s).toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
  const out: string[] = []
  for (let i = 0; i < words.length; i++) {
    const w = WORDS[words[i]] ?? words[i]
    if ((w === 'mc' || w === 'mac') && i + 1 < words.length) { out.push(w + (WORDS[words[i + 1]] ?? words[i + 1])); i++ } else out.push(w)
  }
  return out.join(' ')
}

let cached: Index | null = null

function load(): Index {
  if (cached) return cached
  const data = require('../data/usPlaces.json') as Record<string, Row[]>
  const places: PlaceHit[] = []
  const byKey = new Map<string, number[]>()
  const stateKeys = new Map<string, Set<string>>()
  const add = (key: string, i: number, st: string): void => {
    const hit = byKey.get(key)
    if (hit) { if (!hit.includes(i)) hit.push(i) } else byKey.set(key, [i])
    const keys = stateKeys.get(st)
    if (keys) keys.add(key)
    else stateKeys.set(st, new Set([key]))
  }
  for (const [st, rows] of Object.entries(data)) {
    const full = stateName(st)
    for (const [name, lat, lon, cdp, alias] of rows) {
      places.push({ name, state: st, stateName: full, lat, lon, cdp: cdp === 1 })
      add(placeKey(name), places.length - 1, st)
      if (alias) add(placeKey(alias), places.length - 1, st)
    }
  }
  const keysByState = new Map([...stateKeys].map(([st, keys]): [string, string[]] => [st, [...keys]]))
  const built: Index = { places, byKey, keysByState, allKeys: [...byKey.keys()] }
  cached = built
  return built
}

export const placeCount = (): number => load().places.length

// Edit distance with an adjacent swap counted as one edit; returns max + 1 as soon as the distance is certainly above max.
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev2: number[] = []
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1)
      row.push(v)
    }
    if (Math.min(...row) > max) return max + 1
    prev2 = prev
    prev = row
  }
  return prev[b.length]
}

// A name that exists as a CDP and as an incorporated place in the same state means the incorporated one.
function reduce(idx: Index, found: number[]): PlaceHit[] {
  const byState = new Map<string, PlaceHit[]>()
  for (const i of found) byState.set(idx.places[i].state, [...(byState.get(idx.places[i].state) ?? []), idx.places[i]])
  return [...byState.values()].flatMap(list => (list.some(p => !p.cdp) ? list.filter(p => !p.cdp) : list))
    .sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name))
}

function verdict(list: PlaceHit[], status: 'exact' | 'fuzzy'): PlaceResolution {
  if (list.length === 0) return { status: 'unknown' }
  return list.length === 1 ? { status, place: list[0] } : { status: 'ambiguous', candidates: list }
}

const inState = (idx: Index, ids: number[], st: string | null): number[] => (st ? ids.filter(i => idx.places[i].state === st) : ids)

// Names of up to 7 letters may be one edit away, longer ones two; a name under 4 letters must be exact. Only a single best match counts.
function fuzzy(idx: Index, key: string, st: string | null): PlaceResolution {
  if (key.length < 4) return { status: 'unknown' }
  const max = key.length <= 7 ? 1 : 2
  let best = max + 1
  let keys: string[] = []
  for (const k of st ? idx.keysByState.get(st) ?? [] : idx.allKeys) {
    const d = distance(key, k, Math.min(max, best))
    if (d < best) { best = d; keys = [k] } else if (d === best && d <= max) keys.push(k)
  }
  if (best > max) return { status: 'unknown' }
  return verdict(reduce(idx, inState(idx, [...new Set(keys.flatMap(k => idx.byKey.get(k) ?? []))], st)), 'fuzzy')
}

function match(idx: Index, key: string, st: string | null): PlaceResolution {
  const exact = inState(idx, idx.byKey.get(key) ?? [], st)
  return exact.length ? verdict(reduce(idx, exact), 'exact') : fuzzy(idx, key, st)
}

// "knoxville tn" / "chapel hill north carolina": the state words at the end of a name typed without a comma.
function tailStates(words: string[]): Array<{ rest: string; st: string }> {
  const out: Array<{ rest: string; st: string }> = []
  for (let n = 1; n <= 3 && n < words.length; n++) {
    const st = stateAbbr(words.slice(-n).join(' '))
    if (st) out.push({ rest: words.slice(0, -n).join(' '), st })
  }
  return out
}

function readTyped(typed: string, state: string | null | undefined): { city: string; st: string | null } | null {
  const p = placeOf(typed, state)
  const st = p.region ? stateAbbr(p.region) : null
  if (!p.city?.trim() || (p.region && !st)) return null
  return { city: p.city, st }
}

export function resolvePlace(typed: string, state?: string | null): PlaceResolution {
  const read = readTyped(typed, state)
  const key = read ? placeKey(read.city) : ''
  if (!read || !key) return { status: 'unknown' }
  const idx = load()
  const whole = match(idx, key, read.st)
  if (whole.status === 'exact' || read.st || typed.includes(',')) return whole
  for (const t of tailStates(key.split(' '))) {
    const hit = match(idx, t.rest, t.st)
    if (hit.status !== 'unknown') return hit
  }
  return whole
}

const RAD = Math.PI / 180
function km(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)))
}

// The listed place nearest to a map point, or null beyond maxKm. A CDP is only the answer when no incorporated place lies
// within 5 km of the CDP's own distance, because Google names a business after the city, not after a census area.
export function nearestPlace(lat: number, lon: number, maxKm = 40): NearPlace | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const near: NearPlace[] = []
  const box = maxKm / 111
  for (const p of load().places) {
    if (Math.abs(p.lat - lat) > box) continue
    const d = km(lat, lon, p.lat, p.lon)
    if (d <= maxKm) near.push({ ...p, km: d })
  }
  near.sort((a, b) => a.km - b.km)
  const first = near[0]
  if (!first || !first.cdp) return first ?? null
  return near.find(p => !p.cdp && p.km <= first.km + 5) ?? first
}
