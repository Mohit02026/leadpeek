import { STATE_CODES, placeOf, stateAbbr, stateName } from './usStates'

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
export function distance(a: string, b: string, max: number): number {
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

// ---- Suggestions while typing ----
// The list has no population, so the order is deliberately simple and never claims a "most likely" city: exact name, then names
// that start with the text, then names with a later word that starts with it, then (room permitting, 4+ letters) one typo away.
// Inside each group: incorporated places before census areas, shorter names first, then state A-Z.

export interface Suggestion { name: string; state: string; stateName: string; label: string }

type States = Set<string> | null
interface SuggestIndex { keys: string[]; words: Array<{ s: string; key: string }> }
let suggestCache: SuggestIndex | null = null

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

// Built once, on the first keystroke: every name key sorted, and every "later word onward" of a multi-word key sorted.
function suggestIndex(): SuggestIndex {
  if (suggestCache) return suggestCache
  const keys = [...load().byKey.keys()].sort(byText)
  const words: SuggestIndex['words'] = []
  for (const key of keys) {
    const parts = key.split(' ')
    for (let i = 1; i < parts.length; i++) words.push({ s: parts.slice(i).join(' '), key })
  }
  words.sort((a, b) => byText(a.s, b.s))
  suggestCache = { keys, words }
  return suggestCache
}

// Binary search for the first entry not below the text, then the run of entries that start with it.
function prefixRun<T>(list: T[], text: (t: T) => string, q: string): T[] {
  let lo = 0
  let hi = list.length
  while (lo < hi) { const mid = (lo + hi) >> 1; if (text(list[mid]) < q) lo = mid + 1; else hi = mid }
  const run: T[] = []
  for (let i = lo; i < list.length && text(list[i]).startsWith(q); i++) run.push(list[i])
  return run
}

// True when b is a with one letter changed, added, removed or swapped with its neighbour; an equal text is no typo.
function oneEdit(a: string, b: string): boolean {
  const d = a.length - b.length
  if (d > 1 || d < -1 || a === b) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  const rest = (x: number, y: number): boolean => a.length - x === b.length - y && a.slice(x) === b.slice(y)
  if (d === 0) return rest(i + 1, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(i + 2, i + 2))
  return d > 0 ? rest(i + 1, i) : rest(i, i + 1)
}

function placesOf(idx: Index, keys: string[], states: States, seen: Set<number>): PlaceHit[] {
  const out: PlaceHit[] = []
  for (const k of keys) {
    for (const i of idx.byKey.get(k) ?? []) {
      if ((states && !states.has(idx.places[i].state)) || seen.has(i)) continue
      seen.add(i)
      out.push(idx.places[i])
    }
  }
  return out.sort((a, b) => Number(a.cdp) - Number(b.cdp) || a.name.length - b.name.length || byText(a.state, b.state) || byText(a.name, b.name))
}

// "T" or "Tenn" after a comma: the states it could be the start of; a whole abbreviation or name means just that state.
function statesStarting(text: string): Set<string> {
  const t = text.toLowerCase().replace(/[.']/g, '').replace(/\s+/g, ' ').trim()
  const whole = stateAbbr(t)
  if (whole) return new Set([whole])
  return new Set(STATE_CODES.filter(c => c.toLowerCase().startsWith(t) || stateName(c).toLowerCase().startsWith(t)))
}

// The ways a typed text can be read, most literal first; a state at the end of a text without a comma only counts when the text
// as typed matches nothing, so "Port Washington" is never read as Port in Washington.
function readings(query: string): Array<{ key: string; states: States }> {
  const parts = query.split(',').map(p => p.trim())
  if (parts.length > 1) {
    const states = parts[1] ? statesStarting(parts[1]) : null
    return states && states.size === 0 ? [] : [{ key: placeKey(parts[0]), states }]
  }
  const key = placeKey(query)
  return [{ key, states: null }, ...tailStates(key.split(' ')).map(t => ({ key: t.rest, states: new Set([t.st]) }))]
}

export function suggestPlaces(query: string, limit = 8): Suggestion[] {
  const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0
  if (query.trim().length < 2 || max === 0) return []
  const idx = load()
  const s = suggestIndex()
  const options = readings(query).filter(o => o.key.length >= 2)
  const seen = new Set<number>()
  const found: PlaceHit[] = []
  const used = options.find(o => {
    const before = found.length
    found.push(...placesOf(idx, [o.key], o.states, seen), ...placesOf(idx, prefixRun(s.keys, k => k, o.key), o.states, seen), ...placesOf(idx, prefixRun(s.words, w => w.s, o.key).map(w => w.key), o.states, seen))
    return found.length > before
  })
  for (const o of used ? [used] : options) {
    if (found.length >= max || (o.key.match(/[a-z]/g) ?? []).length < 4) continue
    found.push(...placesOf(idx, s.keys.filter(k => oneEdit(o.key, k)), o.states, seen))
  }
  return distinctLabels(found, max)
}

function distinctLabels(places: PlaceHit[], max: number): Suggestion[] {
  const out = new Map<string, Suggestion>()
  for (const p of places) {
    const label = `${p.name}, ${p.state}`
    if (out.size < max && !out.has(label)) out.set(label, { name: p.name, state: p.state, stateName: p.stateName, label })
  }
  return [...out.values()]
}
