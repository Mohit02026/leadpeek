import { z } from 'zod'
import type { RunConfig } from './config'
import { fold, namesMatch } from '../collect/nameMatch'
import { extraQueries, phoneKey, registrableOf } from './siteNames'
import type { SiteHints } from './siteNames'

// Finds a company's Google Business Profile from its website address: the Apify Google Maps
// actor is searched by the bare host, and by the business name and city only when the host
// search worked and found nothing. A place is taken only when its website is the company's own
// host (or, for a place with no website, the same name and city); a chain's branches are told
// apart by the entered city. Never throws: a failure, a missing token or no match is no business.

const API = 'https://api.apify.com/v2'
export const MAPS_ACTOR_PATH = 'acts/compass~crawler-google-places'
export const MAPS_TIMEOUT_MS = 150_000
export const MAPS_MAX_USD = 0.01
const TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'])

export interface MapsBusiness {
  name: string
  address: string | null
  city: string | null
  region: string | null
  postalCode: string | null
  phone: string | null
  website: string | null
  cid: string
  placeId: string | null
  category: string | null
  rating: number | null
  reviews: number | null
}

export type MapsRunResult = { ok: true; items: unknown[] } | { ok: false; reason: string }
export type MapsRunner = (query: string) => Promise<MapsRunResult>

export interface MapsOptions {
  token?: string
  run?: MapsRunner
  // The business name when one is known (entered, or read from the homepage).
  name?: string | null
  city?: string | null
  // Names and phones read from the home page; set only when neither a name nor a city was typed. Enables the extra searches.
  hints?: SiteHints
}

const Place = z.object({
  title: z.string().nullish(),
  website: z.string().nullish(),
  phone: z.string().nullish(),
  address: z.string().nullish(),
  city: z.string().nullish(),
  state: z.string().nullish(),
  postalCode: z.string().nullish(),
  cid: z.union([z.string(), z.number()]).nullish(),
  placeId: z.string().nullish(),
  categoryName: z.string().nullish(),
  totalScore: z.number().nullish(),
  reviewsCount: z.number().nullish(),
})
type Place = z.infer<typeof Place>

const RunEnvelope = z.object({
  data: z.object({
    id: z.string().min(1),
    status: z.string(),
    defaultDatasetId: z.string().min(1),
    usageTotalUsd: z.number().nullish(),
  }),
})
type Run = z.infer<typeof RunEnvelope>['data']

// Host of a URL or a bare domain: no protocol, www, path, port or case.
export function hostOf(s: string): string {
  return s.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0].replace(/\.$/, '')
}

// Most of the name's words appear in the title (or the names match with spaces removed). Google's search is fuzzy, so one shared word is not enough.
export const nameMatches = namesMatch

// True when the form gives no name or profile link: such a location can only be found by its website.
export const needsWebsiteLookup = (config: RunConfig): boolean =>
  config.locations.length === 0 || config.locations.some(l => !l.name && !l.profileUrl)

type Accept = (p: Place) => boolean

const websiteHost = (p: Place): string => (p.website ? hostOf(p.website) : '')

function toBusiness(p: Place): MapsBusiness | null {
  const cid = String(p.cid ?? '')
  const name = p.title?.trim() ?? ''
  if (!name || !cid) return null
  return {
    name, cid,
    address: p.address ?? null, city: p.city ?? null, region: p.state ?? null, postalCode: p.postalCode ?? null,
    phone: p.phone ?? null, website: p.website ?? null, placeId: p.placeId ?? null, category: p.categoryName ?? null,
    rating: p.totalScore ?? null, reviews: p.reviewsCount ?? null,
  }
}

// Every distinct business (by cid, in the order Google gave) that passes the test; items that do not parse are skipped.
function pickAll(items: unknown[], accept: Accept): MapsBusiness[] {
  const found = new Map<string, MapsBusiness>()
  for (const raw of items) {
    const parsed = Place.safeParse(raw)
    if (!parsed.success || !accept(parsed.data)) continue
    const business = toBusiness(parsed.data)
    if (business && !found.has(business.cid)) found.set(business.cid, business)
  }
  return [...found.values()]
}

type Found = { ok: true; places: MapsBusiness[] } | { ok: false; reason: string }

// A run that failed or errored is bought once more; one stopped for time or cost is not, it would only spend again.
const RETRYABLE = /FAILED|HTTP \d{3}|threw|fetch failed/i
const SPENT = /cost|limit|time/i

async function runOnce(run: MapsRunner, query: string): Promise<MapsRunResult> {
  return run(query).catch((): MapsRunResult => ({ ok: false, reason: 'the search threw' }))
}

async function search(run: MapsRunner, query: string, accept: Accept): Promise<Found> {
  let r = await runOnce(run, query)
  if (!r.ok && RETRYABLE.test(r.reason) && !SPENT.test(r.reason)) r = await runOnce(run, query)
  return r.ok ? { ok: true, places: pickAll(r.items, accept) } : { ok: false, reason: r.reason }
}

const sameCity = (a: string | null | undefined, b: string): boolean => fold(a ?? '').trim() === fold(b).trim()

// One business, or none. Chains share one website, so the entered city picks the branch; several distinct profiles
// left over cannot be told apart and none is chosen.
function choose(places: MapsBusiness[], city: string): { business: MapsBusiness | null; ambiguous: boolean } {
  const here = city ? places.filter(p => sameCity(p.city, city)) : []
  const pool = here.length ? here : places
  return pool.length > 1 ? { business: null, ambiguous: true } : { business: pool[0] ?? null, ambiguous: false }
}

// searched: every query run, set only when the home-page searches ran. viaSite: the business came from them.
export interface MapsLookup { business: MapsBusiness | null; failure: string | null; ambiguous: boolean; searched?: string[]; viaSite?: boolean }
const NOTHING: MapsLookup = { business: null, failure: null, ambiguous: false }

// A place with no website is adopted only on its name and the entered city: without a city any namesake would do.
async function byName(run: MapsRunner, host: string, name: string, city: string): Promise<MapsLookup> {
  const r = await search(run, nameQuery(name, city), p => websiteHost(p) === host
    || (!p.website && !!city && nameMatches(p.title ?? '', name) && sameCity(p.city, city)))
  return r.ok ? { ...choose(r.places, city), failure: null } : { ...NOTHING, failure: r.reason }
}

const nameQuery = (name: string, city: string): string => (city ? `${name} ${city}` : name)

// The home-page searches: each name and phone read from the site, one at a time, no retries, at most MAX_EXTRA_SEARCHES in all.
// A place counts only when it lists the site's own registrable domain or one of the site's phone numbers.
async function bySiteHints(run: MapsRunner, host: string, hints: SiteHints, city: string, searched: string[]): Promise<MapsLookup> {
  const accept: Accept = p => (!!p.website && registrableOf(hostOf(p.website)) === registrableOf(host)) || (!!p.phone && hints.phones.includes(phoneKey(p.phone)))
  let read = 0
  let failure: string | null = null
  for (const q of extraQueries(hints, city, searched)) {
    const r = await runOnce(run, q.text)
    searched.push(q.text)
    if (!r.ok) { failure = r.reason; if (SPENT.test(r.reason)) break; continue }
    read++
    const found = choose(pickAll(r.items, accept), city)
    if (found.business || found.ambiguous) return { ...found, failure: null, searched, viaSite: true }
  }
  return { ...NOTHING, failure: read === 0 ? failure : null, searched }
}

// failure: why the search could not be read (a failed run is not "no match"). The name search runs only after a host search that worked
// and found nothing; the home-page searches only after both, and only when hints were given.
export async function lookupBusinessByUrl(url: string, opts: MapsOptions = {}): Promise<MapsLookup> {
  const token = opts.token ?? process.env.APIFY_API_TOKEN ?? ''
  const host = hostOf(url)
  if (!token || !host) return NOTHING
  const run = opts.run ?? apifyMapsRunner(token)
  const city = opts.city?.trim() ?? ''
  const name = opts.name?.trim() ?? ''
  const byHost = await search(run, host, p => websiteHost(p) === host)
  if (!byHost.ok) return { ...NOTHING, failure: byHost.reason }
  const first = choose(byHost.places, city)
  if (first.business || first.ambiguous || (!name && !opts.hints)) return { ...first, failure: null }
  const named = name ? await byName(run, host, name, city) : NOTHING
  if (named.business || named.ambiguous || named.failure || !opts.hints) return named
  return bySiteHints(run, host, opts.hints, city, [host, ...(name ? [nameQuery(name, city)] : [])])
}

export async function findBusinessByUrl(url: string, opts: MapsOptions = {}): Promise<MapsBusiness | null> {
  return (await lookupBusinessByUrl(url, opts)).business
}

// The real runner. The token lives only in the Authorization header of this closure.
export function apifyMapsRunner(token: string): MapsRunner {
  return async query => {
    const deadline = Date.now() + MAPS_TIMEOUT_MS
    try {
      return await searchOnce(token, query, deadline)
    } catch (e) {
      return { ok: false, reason: `the Apify request failed (${(e instanceof Error ? e.message : 'unknown error').slice(0, 120)})` }
    }
  }
}

async function call(token: string, method: 'GET' | 'POST', url: string, deadline: number, body?: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())),
  })
  if (!res.ok) throw new Error(`Apify answered HTTP ${res.status}`)
  return res.json()
}

// Waits for the run to finish; a run past the time or cost limit is aborted (best effort).
async function settle(token: string, first: Run, deadline: number): Promise<{ run: Run; stop: string | null }> {
  let run = first
  while (!TERMINAL.has(run.status)) {
    if (Date.now() > deadline || (run.usageTotalUsd ?? 0) > MAPS_MAX_USD) {
      await call(token, 'POST', `${API}/actor-runs/${run.id}/abort`, deadline).catch(() => undefined)
      return { run, stop: 'the run passed its time or cost limit and was stopped' }
    }
    run = RunEnvelope.parse(await call(token, 'GET', `${API}/actor-runs/${run.id}?waitForFinish=60`, deadline)).data
  }
  return { run, stop: null }
}

async function searchOnce(token: string, query: string, deadline: number): Promise<MapsRunResult> {
  const input = { searchStringsArray: [query], maxCrawledPlacesPerSearch: 3, language: 'en', skipClosedPlaces: false }
  const url = `${API}/${MAPS_ACTOR_PATH}/runs?waitForFinish=150&timeout=${Math.ceil(MAPS_TIMEOUT_MS / 1000)}`
  const start = RunEnvelope.parse(await call(token, 'POST', url, deadline, input)).data
  const { run, stop } = await settle(token, start, deadline)
  if (stop) return { ok: false, reason: stop }
  if (run.status !== 'SUCCEEDED') return { ok: false, reason: `the run ended as ${run.status}` }
  if ((run.usageTotalUsd ?? 0) > MAPS_MAX_USD) return { ok: false, reason: 'the run cost more than the cap' }
  const items = await call(token, 'GET', `${API}/datasets/${run.defaultDatasetId}/items?format=json`, deadline)
  return Array.isArray(items) ? { ok: true, items } : { ok: false, reason: 'the dataset was not a list of items' }
}
