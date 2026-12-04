import { z } from 'zod'
import type { CollectContext, ResolvedLocation } from './context'
import type { Location, Provenance } from '../types'
import { plainReason } from './reason'
import { hasOpeningHours } from './profileHours'
import { namesMatch, norm } from './nameMatch'
import { isMissingName } from './placeholderName'
import { placeOf, stateName } from '../../lib/usStates'
import { placeKey } from '../../lib/usPlaces'
import { chooseCity, judgeTypedCity } from './typedCity'
import type { CityChoice, TypedCity } from './typedCity'
import { pickCity } from './pickCity'
import type { SerpLoc } from './pickCity'
import { matchGoogleCity } from '../../lib/googlePlaces'
import type { GoogleCity } from '../../lib/googlePlaces'

export { pickCity }

// R1.1 part 1: input locations (name or Google profile link, optional address and
// phone) -> ResolvedLocation[]. Coordinates, cid and title always come from the
// profile's structuredContent. A location with no matching profile is returned
// in the 'no-profile' state with what the input gave: it keeps its Location
// (city searches still work through serpLocationName), but it cannot have door
// searches or a grid because ResolvedLocation needs latitude, longitude and cid.

export interface LocationInput {
  name?: string
  profileUrl?: string
  // Google cid of the exact business (from a website lookup): looked up by cid, never matched by name.
  cid?: string
  address?: string
  phone?: string
  city?: string
  region?: string
  // A place picked from Google's list: its name and code are the search location, with no matching and no lookup.
  google?: { name: string; code: number }
}
export interface ResolveInput {
  company: { name: string; url: string }
  locations: LocationInput[]
  countryCode?: string
}
// googleCities: tests and dry runs pass their own list; production leaves it out and the bundled file is read.
export type ResolveContext = Pick<CollectContext, 'session' | 'now'> & { googleCities?: GoogleCity[] }

export interface BusinessProfile {
  cid: string
  title: string
  address: string | null
  city: string | null
  region: string | null
  countryCode: string | null
  phone: string | null
  domain: string | null
  checkUrl: string | null
  // Optional so reports stored before these fields existed still parse.
  hasHours?: boolean; websiteUrl?: string | null
  categories: string[]
  reviews: number
  rating: number | null
  oneStar: number | null
  claimed: boolean | null
  latitude: number | null
  longitude: number | null
  source: Provenance
}

export type LocationResolution =
  | { state: 'resolved'; input: LocationInput; location: ResolvedLocation; profile: BusinessProfile }
  | { state: 'no-profile'; input: LocationInput; location: Location; serpLocationName: string | null; reason: string }
  | { state: 'unresolvable'; input: LocationInput; reason: string }

export interface Resolution {
  items: LocationResolution[]
  resolved: ResolvedLocation[]
  // Parsed profiles by cid, so profiles.ts does not pay for the same call twice.
  profiles: Map<string, BusinessProfile>
  warnings: string[]
}

const Str = z.string().nullish()
const RawProfile = z.object({
  title: z.string().min(1).refine(t => !isMissingName(t), 'title is a placeholder'),
  cid: z.string().min(1),
  address: Str,
  address_info: z.object({ city: Str, region: Str, country_code: Str }).nullish(),
  phone: Str,
  domain: Str,
  category: Str,
  additional_categories: z.array(z.string()).nullish(),
  rating: z.object({ value: z.number().nullish(), votes_count: z.number().nullish() }).nullish(),
  rating_distribution: z.record(z.number()).nullish(),
  is_claimed: z.boolean().nullish(),
  latitude: z.number().nullish(),
  longitude: z.number().nullish(),
  check_url: Str, url: Str, work_time: z.unknown(),
})
const ProfileReply = z.object({ profile: RawProfile.nullable() })
const SerpLocations = z.object({
  locations: z.array(z.object({ locationName: z.string(), locationCode: z.number(), locationType: z.string() })),
})

// stamp() needs a full CollectContext; resolution runs before one exists, and only `now` is read.
export const provenance = (ctx: Pick<CollectContext, 'now'>, tool: string, query?: string): Provenance =>
  ({ tool, ...(query === undefined ? {} : { query }), at: ctx.now() })

export const slug = (s: string): string => norm(s).replace(/ /g, '-')
const host = (s: string): string => s.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]
const last10 = (s: string): string => s.replace(/\D/g, '').slice(-10)

export function formatPhone(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null
  const d = raw.replace(/\D/g, '')
  const n = d.length === 11 && d.startsWith('1') ? d.slice(1) : d
  return n.length === 10 ? `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}` : raw.trim()
}

// Google names a primary category "Laser hair removal service"; the Spec prints "Laser hair removal".
export const categoryName = (c: string): string => c.trim().replace(/\s+services?$/i, '')

export async function attempt<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try { return { ok: true, value: await fn() } } catch (e) {
    return { ok: false, error: plainReason(e) }
  }
}

export function parseBusinessProfile(structured: unknown, source: Provenance): BusinessProfile | null {
  const { profile: p } = ProfileReply.parse(structured)
  if (!p) return null
  const reviews = p.rating?.votes_count ?? 0
  const stars = p.rating_distribution
  const cats = [p.category, ...(p.additional_categories ?? [])].filter((c): c is string => !!c?.trim()).map(categoryName)
  return {
    cid: p.cid, title: p.title, address: p.address ?? null,
    city: p.address_info?.city ?? null, region: p.address_info?.region ?? null,
    countryCode: p.address_info?.country_code?.toLowerCase() ?? null,
    phone: formatPhone(p.phone), domain: p.domain ? host(p.domain) : null, checkUrl: p.check_url ?? null,
    categories: [...new Set(cats)].slice(0, 10), reviews, rating: p.rating?.value ?? null,
    // Distribution present: a missing "1" key means no one-star reviews. Absent with reviews: unknown.
    oneStar: stars ? (stars['1'] ?? 0) : reviews === 0 ? 0 : null,
    claimed: p.is_claimed ?? null, latitude: p.latitude ?? null, longitude: p.longitude ?? null, source,
    hasHours: hasOpeningHours(p.work_time), websiteUrl: p.url?.trim() || null,
  }
}

export function cidFromLink(link: string): string | null {
  const direct = /[?&]cid=(\d{5,})/.exec(link)
  if (direct) return direct[1]
  const hex = /0x[0-9a-f]+:0x([0-9a-f]+)/i.exec(link)
  return hex ? BigInt(`0x${hex[1]}`).toString() : null
}

// "/maps/place/Glow+Med+Spa/@29.7,-95.4,17z" names the business even when the link carries no cid. A short link names nothing.
export function nameFromLink(link: string): string | null {
  const m = /\/maps\/place\/([^/@?]+)/.exec(link)
  if (!m) return null
  try { return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim() || null } catch { return null }
}

const streetKey = (a: string): string | null => {
  const m = /^\s*(\d+)\s+([a-z0-9]+)/i.exec(a)
  return m ? `${m[1]} ${m[2].toLowerCase()}` : null
}

// Returns null when the profile is accepted, else the reason it was rejected. The
// name search is fuzzy, so a profile for a different business must never be adopted:
// with an address or phone in the input one of them has to match; without, the
// profile's website must be the company's, or most of the searched name's words
// must appear in the profile title. A profile in another city than the entered one
// is another branch (chains share a website and a name): only a phone match overrides it.
export function judgeMatch(input: LocationInput, wanted: string, p: BusinessProfile, companyHost: string): string | null {
  const hasPhone = !!input.phone && last10(input.phone).length === 10
  const wantStreet = input.address ? streetKey(input.address) : null
  const phoneOk = hasPhone && !!p.phone && last10(p.phone) === last10(input.phone ?? '')
  if (!phoneOk && input.city && p.city && norm(input.city) !== norm(p.city) && placeKey(input.city) !== placeKey(p.city)) {
    return `profile "${p.title}" found, but it is in ${p.city}, not ${input.city}`
  }
  if (hasPhone || wantStreet) {
    const addrOk = !!wantStreet && !!p.address && streetKey(p.address) === wantStreet
    return phoneOk || addrOk ? null : `profile "${p.title}" found, but its address and phone do not match the input`
  }
  if (p.domain && p.domain === companyHost) return null
  return namesMatch(p.title, wanted) ? null : `profile "${p.title}" found, but its name and website do not match "${wanted}"`
}

interface Run { ctx: ResolveContext; input: ResolveInput; cc: string; cities: Map<string, SerpLoc | null>; warnings: string[] }

// The bundled Google list names a US city without a paid call; only a city it cannot settle (no match, or two candidates) is asked live.
async function serpLocation(run: Run, city: string, region: string | null, cc: string): Promise<SerpLoc | null> {
  const key = `${norm(city)}|${norm(region ?? '')}|${cc}`
  if (run.cities.has(key)) return run.cities.get(key) ?? null
  const bundled = cc === 'us' ? matchGoogleCity(city, region, run.ctx.googleCities) : null
  if (bundled?.status === 'match') { run.cities.set(key, bundled.loc); return bundled.loc }
  const query = region ? `${city}, ${stateName(region)}` : city
  const ask = async (): Promise<z.infer<typeof SerpLocations>> =>
    SerpLocations.parse((await run.ctx.session.callStructured('search_serp_locations', { query, countryCode: cc })).structured)
  let got = await attempt(ask)
  if (!got.ok) got = await attempt(ask)
  const found = got.ok ? pickCity(got.value.locations, city, region) : null
  if (!found) run.warnings.push(`no Google location name for "${query}"${got.ok ? '' : `: ${got.error}`}`)
  run.cities.set(key, found)
  return found
}

interface Draft { input: LocationInput; profile: BusinessProfile | null; reason: string | null; city: string | null; region: string | null; typed: TypedCity | null }

async function fetchProfile(run: Run, args: Record<string, unknown>): Promise<BusinessProfile | null> {
  const r = await run.ctx.session.callStructured('get_business_profile', args)
  if (r.structured === undefined) throw new Error('the tool returned no structuredContent')
  return parseBusinessProfile(r.structured, provenance(run.ctx, 'get_business_profile', String(args.cid ?? args.businessName)))
}

// A link with no cid ("maps.app.goo.gl/..." or a plain /maps/place/ link) is searched by the name in it, else by the company name.
async function lookup(run: Run, wanted0: LocationInput, typedText: string): Promise<Draft> {
  const typed = wanted0.city ? judgeTypedCity(wanted0.city, wanted0.region ?? null, run.cc, typedText) : null
  const li = typed?.use === 'canonical' ? { ...wanted0, city: typed.city, region: typed.region } : wanted0
  const base = { input: li, city: li.city ?? null, region: li.region ?? null, typed }
  const cid = li.cid ?? (li.profileUrl ? cidFromLink(li.profileUrl) : null)
  let args: Record<string, unknown> = { cid }
  const wanted = li.name ?? (li.profileUrl && !cid ? nameFromLink(li.profileUrl) : null) ?? run.input.company.name
  if (!cid) {
    const named = li.city && !norm(wanted).includes(norm(li.city)) ? `${wanted} ${li.city}` : wanted
    const loc = li.google ?? (li.city && typed?.use !== 'skip' ? await serpLocation(run, li.city, li.region ?? null, run.cc) : null)
    args = { businessName: named, ...(loc ? { locationCode: loc.code } : {}) }
  }
  // The data provider sometimes answers a temporary 500; one more try costs one call and saves a run that would fail at its first step.
  let got = await attempt(() => fetchProfile(run, args))
  if (!got.ok) got = await attempt(() => fetchProfile(run, args))
  if (!got.ok) return { ...base, profile: null, reason: `profile lookup failed: ${got.error}` }
  if (!got.value) return { ...base, profile: null, reason: li.profileUrl && !cid ? 'the profile link has no cid and no profile matched its name' : 'no Google Business Profile matched' }
  const why = cid ? null : judgeMatch(li, wanted, got.value, host(run.input.company.url))
  if (why) return { ...base, profile: null, reason: why }
  return { ...base, profile: got.value, reason: null }
}

function cityFromAddress(address: string | null | undefined): string | null {
  const parts = (address ?? '').split(',')
  return parts.length >= 3 ? parts[parts.length - 2].trim() || null : null
}

const asUrl = (s: string | null | undefined): string | null => (s && z.string().url().safeParse(s).success ? s : null)

function locationOf(d: Draft, id: string, label: string, city: string, region: string | null): Location {
  const p = d.profile
  return {
    id, label, city, region, address: p?.address ?? d.input.address ?? null,
    phone: p?.phone ?? formatPhone(d.input.phone), profileUrl: asUrl(p?.checkUrl) ?? asUrl(d.input.profileUrl),
  }
}

async function entryFor(run: Run, d: Draft, id: string, label: string, pick: CityChoice & { city: string }, dup: boolean): Promise<LocationResolution> {
  const p = d.profile
  const { city } = pick
  const loc = d.input.google ?? (pick.skip ? null : await serpLocation(run, city, pick.region, p?.countryCode ?? run.cc))
  const location = locationOf(d, id, label, city, pick.region)
  if (!p || dup || p.latitude === null || p.longitude === null) {
    const reason = dup ? 'resolved to the same profile as an earlier location' : (d.reason ?? 'the profile has no coordinates')
    return { state: 'no-profile', input: d.input, location, serpLocationName: loc?.name ?? null, reason }
  }
  // Never built from city + state: McKinney's valid name is "McKinney,Collin County,Texas,United States".
  // '' means search_serp_locations found nothing (a warning says so); city SERPs for this location must be skipped.
  const serpLocationName = loc?.name ?? ''
  return { state: 'resolved', input: d.input, profile: p, location: { ...location, latitude: p.latitude, longitude: p.longitude, cid: p.cid, profileTitle: p.title, categories: p.categories, serpLocationName } }
}

async function finalize(run: Run, drafts: Draft[]): Promise<LocationResolution[]> {
  const seen = new Map<string, number>()
  const used = new Set<string>()
  const out: LocationResolution[] = []
  for (const d of drafts) {
    const pick = chooseCity({ typed: d.typed, city: d.city, region: d.region, addressCity: cityFromAddress(d.profile?.address ?? d.input.address), profile: d.profile }, run.cc)
    const city = pick.city
    if (!city) { out.push({ state: 'unresolvable', input: d.input, reason: d.reason ?? 'no city could be determined' }); continue }
    const n = (seen.get(slug(city)) ?? 0) + 1
    seen.set(slug(city), n)
    const dup = !!d.profile && used.has(d.profile.cid)
    if (d.profile) used.add(d.profile.cid)
    run.warnings.push(...pick.notes)
    out.push(await entryFor(run, d, `${slug(city) || 'location'}${n > 1 ? `-${n}` : ''}`, n > 1 ? `${city} ${n}` : city, { ...pick, city }, dup))
  }
  return out
}

export async function resolveLocations(ctx: ResolveContext, input: ResolveInput): Promise<Resolution> {
  const run: Run = { ctx, input, cc: (input.countryCode ?? 'us').toLowerCase(), cities: new Map(), warnings: [] }
  // A "City, ST" that reached this point unsplit (a lead, a saved config) must not become a search phrase or a location query.
  const given = input.locations.length ? input.locations : [{}]
  const wanted = given.map((l: LocationInput) => (l.city ? { ...l, ...placeOf(l.city, l.region) } : l))
  // What was typed, for the note that says a typo was corrected.
  const typedText = given.map((l: LocationInput) => (l.city && l.region && !l.city.includes(',') ? `${l.city}, ${l.region}` : l.city ?? ''))
  if (wanted.length > 4) run.warnings.push(`${wanted.length} locations given; the report covers the first 4`)
  const drafts: Draft[] = []
  for (const [i, li] of wanted.slice(0, 4).entries()) drafts.push(await lookup(run, li, typedText[i]))
  const items = await finalize(run, drafts)
  const resolved = items.flatMap(i => (i.state === 'resolved' ? [i.location] : []))
  const profiles = new Map(items.flatMap(i => (i.state === 'resolved' ? [[i.profile.cid, i.profile] as const] : [])))
  items.forEach((i, n) => { if (i.state !== 'resolved') run.warnings.push(`location ${n + 1}: ${i.state}, ${i.reason}`) })
  return { items, resolved, profiles, warnings: run.warnings }
}
