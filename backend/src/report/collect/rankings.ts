import { z } from 'zod'
import { stamp, type CollectContext, type ResolvedLocation, type Treatment } from './context'
import { Standing, type Ok, type Provenance } from '../types'
import { plainReason } from './reason'
import { clientReason } from '../run/clientReason'
import { MAX_ATTEMPTS, attemptsFor, isFinalFailure } from '../run/limits'
import { doorPosition, parseDoorReply, parseSerpReads } from './rankParsers'
import type { SerpItem } from './rankParsers'
import { isListingDomain, isListingTitle } from './directories'
import { isDenseCity } from './denseCity'
import { isMissingName } from './placeholderName'

// Card R1.2: the `standing` section (page 3). Table A reads each clinic's front
// door (Google Maps, mobile, centred on the profile's coordinates); table B reads
// each city search (Google desktop SERP) and, for the website column, the best
// position over three reads that differ in device or depth (identical calls are
// cached for 12 h, so repeating one argument set would give one read).

type StandingT = z.infer<typeof Standing>
type StandingOk = Ok<StandingT>
export type DoorSearchRow = StandingOk['doorSearches'][number]
export type CitySearchRow = StandingOk['citySearches'][number]

export { doorPosition, parseDoorReply, parseDoorRows, parseSerpReads } from './rankParsers'
export type { DoorParse, DoorRow, SerpItem, SerpRead } from './rankParsers'

// A search that returns fewer results than this is sparse. Shared with the grid's sparsePoints (collect/grids.ts).
export const SPARSE_BELOW = 3
export const resultFields = (resultCount: number): { resultCount: number; sparse: boolean } => ({ resultCount, sparse: resultCount < SPARSE_BELOW })

export interface Brand { site: string; token: string | null; titles: string[]; places: string[] }

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const host = (d: string): string => d.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')
const onSite = (domain: string | null | undefined, site: string): boolean => {
  if (!domain) return false
  const h = host(domain)
  return h === site || h.endsWith(`.${site}`)
}
const SKIP_TOKENS = new Set(['the', 'an', 'my', 'dr'])

export function brandOf(ctx: CollectContext): Brand {
  const token = norm(ctx.company.name).split(' ').find(w => w.length >= 3 && !SKIP_TOKENS.has(w))
  return { site: host(ctx.company.domain), token: token ?? null, titles: ctx.locations.map(l => norm(l.profileTitle)), places: ctx.locations.flatMap(placeWords) }
}

// The words of a location's own city and state: a pack title may carry them after the name ("Glow Med Spa Houston").
const placeWords = (l: ResolvedLocation): string[] => norm(`${l.city} ${l.region ?? ''}`).split(' ').filter(Boolean)

// The same business: equal names, or one name is the other plus only place words (the city, the state, "TX"). A longer name
// with any other word ("Glow Med Spa Dallas" against "Glow Med Spa" in Houston) is another business, often a competitor.
function sameName(a: string, b: string, places: string[] = []): boolean {
  const [x, y] = [norm(a).split(' '), norm(b).split(' ')]
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  if (!short.every((w, i) => long[i] === w)) return false
  return long.slice(short.length).every(w => places.includes(w) || /^[a-z]{2}$/.test(w))
}
const isLookalike = (title: string, brand: Brand): boolean =>
  brand.token !== null && !brand.titles.some(t => sameName(t, title, brand.places)) && norm(title).split(' ').includes(brand.token)

// The map pack in order, three rows at most, paid rows ("My Ad Center") dropped.
export function mapPack(items: SerpItem[]): string[] {
  return items
    .filter(i => i.type === 'local_pack' && !isMissingName(i.title) && !/my ad center/i.test(i.title ?? ''))
    .map(i => (i.title ?? '').replace(/\s{2,}.*$/, '').trim())
    .slice(0, 3)
}

// Rule from the Spec: leading = no winners named; behind = only the leader; not in the pack = the whole pack.
export function mapOutcome(pack: string[], loc: ResolvedLocation, brand: Brand): Pick<CitySearchRow, 'mapPosition' | 'mapWinners'> {
  const idx = pack.findIndex(t => sameName(t, loc.profileTitle, placeWords(loc)))
  const named = (name: string, i: number) => ({ name, position: i + 1, lookalike: isLookalike(name, brand) })
  if (idx === 0) return { mapPosition: 1, mapWinners: [] }
  if (idx > 0) return { mapPosition: idx + 1, mapWinners: [named(pack[0], 0)] }
  // Two listings of one business would name it twice in the cell; the first keeps its pack position.
  const winners = pack.map(named).filter((w, i) => pack.findIndex(p => norm(p) === norm(w.name)) === i)
  return { mapPosition: null, mapWinners: winners.slice(0, 3) }
}

// "Not ranked" means not in the top 20 of a read, so a depth-30 read cannot place the site at 25.
export function websiteRank(items: SerpItem[], site: string): number | null {
  const ranks = items.filter(i => i.type === 'organic' && i.organicRank && onSite(i.domain, site)).map(i => i.organicRank ?? 0)
  const best = Math.min(...ranks)
  return ranks.length && best <= 20 ? best : null
}

const titleCase = (s: string): string => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : s)

// Heuristic name from a page title: the first segment that is not about the treatment or a "City, ST" tag.
// When none is left the bare domain is returned, never an invented name; the wording step or a person confirms it.
function businessName(title: string, treatment: string, domain: string): string {
  const words = norm(treatment).split(' ').filter(w => w.length >= 3)
  const parts = title.split(/\s+[|\-–—:·]\s+/).map(p => p.trim()).filter(Boolean)
  const name = parts.find(p => !words.some(w => norm(p).includes(w)) && !/,\s*[A-Z]{2}$/.test(p))
  return name ?? host(domain)
}

// Only a business site or a closed listing is a finding; a directory or list article leading is not, as in the Spec.
export function organicLeader(items: SerpItem[], treatment: string, site: string): CitySearchRow['organicLeader'] {
  const top = items.filter(i => i.type === 'organic' && i.organicRank && !isMissingName(i.title) && i.domain)
    .sort((a, b) => (a.organicRank ?? 0) - (b.organicRank ?? 0))[0]
  if (!top?.title || !top.domain || onSite(top.domain, site)) return null
  if (isListingDomain(top.domain)) {
    return /\bclosed\b/i.test(top.title) ? { name: titleCase(top.title.split(/\s+[-–—|]\s+/)[0]), kind: 'closed-listing' } : null
  }
  if (isListingTitle(top.title)) return null
  return { name: businessName(top.title, treatment, top.domain), kind: 'business' }
}

export interface CityInput {
  location: ResolvedLocation
  treatment: Treatment
  query: string
  // [desktop 20, mobile 20, desktop 30]; null = that read failed. The first one that came back feeds the pack and the leader.
  reads: Array<SerpItem[] | null>
  brand: Brand
  source: Provenance
}

// The read the map pack and the leader come from: the first one that came back, preferring one that shows a map pack
// (the reads differ in device and depth, and a pack seen in one proves there is one).
function primaryRead(reads: Array<SerpItem[] | null>): SerpItem[] | null {
  const live = reads.filter((r): r is SerpItem[] => r !== null)
  return live.find(r => mapPack(r).length > 0) ?? live[0] ?? null
}

export function buildCityRow(i: CityInput): CitySearchRow | null {
  const primary = primaryRead(i.reads)
  if (!primary) return null
  const ranks = i.reads.map(r => (r ? websiteRank(r, i.brand.site) : null))
  const found = ranks.filter((r): r is number => r !== null)
  // primaryRead prefers a read with a pack, so an empty pack here means no read that came back showed one.
  const pack = mapPack(primary)
  const results = primary.filter(r => r.type === 'organic' || r.type === 'local_pack').length
  return {
    locationId: i.location.id, treatment: i.treatment.keyword, query: i.query,
    ...mapOutcome(pack, i.location, i.brand), noMapPack: pack.length === 0, ...resultFields(results),
    websiteBest: found.length ? Math.min(...found) : null,
    websiteReads: ranks,
    organicLeader: organicLeader(primary, i.treatment.keyword, i.brand.site),
    source: i.source,
  }
}

const NO_CITY_RESULT = 'no city search returned usable results'

// Door searches that came back are kept even when no city search did: the section is ok with an empty city part and
// cityNotRun says why. With neither half there is nothing to show.
export function buildStanding(doors: DoorSearchRow[], cities: CitySearchRow[], locationIds: string[], cityNotRun?: string): StandingT {
  if (!cities.length && !doors.length) return { status: 'unavailable', reason: 'No city search returned usable results.' }
  const top3 = (p: number | null): boolean => p !== null && p <= 3
  const city = locationIds.map(id => {
    const rows = cities.filter(c => c.locationId === id)
    return { locationId: id, searches: rows.length, inTop3: rows.filter(r => top3(r.mapPosition)).length, noPack: rows.filter(r => r.noMapPack).length }
  }).filter(c => c.searches > 0)
  const tallies = {
    doorSearches: doors.length, doorNumberOne: doors.filter(d => d.position === 1).length,
    doorTop3: doors.filter(d => top3(d.position)).length, city,
  }
  const gap = cities.length ? {} : { cityNotRun: (cityNotRun ?? NO_CITY_RESULT).slice(0, 240) }
  const parsed = Standing.safeParse({ status: 'ok', doorSearches: doors, citySearches: cities, ...gap, tallies })
  return parsed.success ? parsed.data : { status: 'unavailable', reason: 'Standing rows did not fit the report contract.' }
}

// ---------- collection ----------

// final: asking again cannot help (the cap, a validation error, a failure the transport already gave up on).
export type Attempt<T> = { ok: true; value: T } | { ok: false; reason: string; capped?: true; final?: true }

// The run's call cap refuses further calls; asking again only repeats the refusal. Matched by name: this module never imports the session.
const isCapped = (e: unknown): boolean => e instanceof Error && e.name === 'CapExceeded'

// One tool call plus its parse. A thrown call or a rejected shape is retried up to `tries - 1` times (never past the shared limit), then reported;
// a call refused for the cap and a failure that cannot change are not retried.
// fresh: the call is a poll of an earlier one, so it skips the answer-from-memory rule (when the session has one).
export async function attempt<T>(ctx: CollectContext, tool: string, args: Record<string, unknown>, parse: (s: unknown) => T, tries = 2, fresh = false): Promise<Attempt<T>> {
  let reason = 'not attempted'
  for (let n = 0; n < Math.min(tries, MAX_ATTEMPTS); n++) {
    try {
      const send = fresh && ctx.session.callFresh ? ctx.session.callFresh.bind(ctx.session) : ctx.session.callStructured.bind(ctx.session)
      return { ok: true, value: parse((await send(tool, args)).structured) }
    } catch (e) {
      reason = clientReason(plainReason(e))
      if (isCapped(e)) return { ok: false, reason, capped: true, final: true }
      if (isFinalFailure(e)) return { ok: false, reason, final: true }
    }
  }
  return { ok: false, reason }
}

export interface StandingOptions {
  // Which clinic-and-search pairs to check; the default is every location x every treatment flagged for it.
  pairs?: Array<{ locationId: string; treatment: string }>
  warn?: (message: string) => void
}

const pairsFor = (ctx: CollectContext, o: StandingOptions, flag: 'perDoor' | 'perCity') =>
  ctx.locations.flatMap(location => ctx.treatments
    .filter(t => t[flag] && (!o.pairs || o.pairs.some(p => p.locationId === location.id && p.treatment === t.key)))
    .map(treatment => ({ location, treatment })))

async function collectDoors(ctx: CollectContext, o: StandingOptions, warn: (m: string) => void): Promise<DoorSearchRow[]> {
  const rows: DoorSearchRow[] = []
  for (const { location: l, treatment: t } of pairsFor(ctx, o, 'perDoor')) {
    if (!t.keyword.trim()) { warn(`front door ${l.id}: not run, the search has no phrase`); continue }
    // Zoom 14 shows the nearby map pack in dense cities; 13 covers the wider area elsewhere.
    const zoom = isDenseCity(l.city) ? 14 : 13
    const args = { keyword: t.keyword, near: { latitude: l.latitude, longitude: l.longitude, zoom }, depth: 20, device: 'mobile' }
    const res = await attempt(ctx, 'get_local_serp_results', args, parseDoorReply)
    if (!res.ok) { warn(`front door ${l.id} / ${t.keyword}: ${res.reason}`); if (res.capped) break; continue }
    const position = doorPosition(res.value.rows, l.cid)
    // Rows we could not read may have been the clinic's own: "not found" cannot be claimed from the rest.
    if (position === null && res.value.unreadable) warn(`front door ${l.id} / ${t.keyword}: ${res.value.unreadable} rows could not be read and the clinic is not among the others, so its position is unknown`)
    else rows.push({ locationId: l.id, treatment: t.keyword, position, ...resultFields(res.value.rows.length + res.value.unreadable), source: stamp(ctx, 'get_local_serp_results', t.keyword) })
  }
  return rows
}

// Three reads that differ in an argument; positions past 20 are dropped in websiteRank.
const READS = [{ device: 'desktop', depth: 20 }, { device: 'mobile', depth: 20 }, { device: 'desktop', depth: 30 }] as const
interface Target { keyword: string; locationName: string }
const keyOf = (t: Target): string => `${t.keyword}|${t.locationName}`

// Per-keyword errors come back uncharged, so a second pass over the missing keywords is free. A call that failed for good
// (a validation error, the transport giving up) is not sent again in the second pass.
async function fetchRead(ctx: CollectContext, targets: Target[], cfg: (typeof READS)[number], warn: (m: string) => void): Promise<Map<string, SerpItem[]>> {
  const got = new Map<string, SerpItem[]>()
  const stopped = new Set<string>()
  for (let pass = 0; pass < attemptsFor(1); pass++) {
    const todo = targets.filter(t => !got.has(keyOf(t)) && !stopped.has(keyOf(t)))
    for (let from = 0; from < todo.length; from += 10) {
      const chunk = todo.slice(from, from + 10)
      const queries = chunk.map(t => ({ ...t, device: cfg.device }))
      const res = await attempt(ctx, 'get_serp_results', { queries, depth: cfg.depth }, parseSerpReads, 1)
      if (!res.ok && res.capped) return got
      if (!res.ok) {
        if (res.final) chunk.forEach(t => stopped.add(keyOf(t)))
        if (pass === 0 || res.final) warn(`city searches (${cfg.device}, depth ${cfg.depth}): ${res.reason}`)
        continue
      }
      for (const r of res.value) {
        const t = chunk.find(c => c.keyword === r.keyword)
        if (t && r.items) got.set(keyOf(t), r.items)
        if (t && r.dropped) warn(`city search "${r.keyword}": ${r.dropped} results of the wrong shape were left out of one read`)
      }
    }
  }
  return got
}

// The tool refuses a blank phrase or location name, so a search without one is not sent.
const missingPart = (treatment: Treatment, locationName: string): string | null =>
  !treatment.keyword.trim() ? 'the search has no phrase' : !locationName.trim() ? 'the location has no Google search location name' : null

// Why no city row exists, in plain words for the page ("City searches were not run: <this>").
function cityGap(planned: number, skipped: string[]): string {
  const parts = [...new Set(skipped)]
  if (planned > skipped.length) parts.push('the search results for the city could not be read')
  return parts.length ? parts.join('; ') : 'no city search was planned for this run'
}

interface CityCollection { rows: CitySearchRow[]; skipped: number; gap: string }

async function collectCities(ctx: CollectContext, o: StandingOptions, warn: (m: string) => void): Promise<CityCollection> {
  const all = pairsFor(ctx, o, 'perCity').map(p => ({
    ...p, query: `${p.treatment.keyword} ${p.location.city.toLowerCase()}`,
    target: { keyword: `${p.treatment.keyword} ${p.location.city.toLowerCase()}`, locationName: p.location.serpLocationName },
  }))
  const wanted = all.filter(w => missingPart(w.treatment, w.location.serpLocationName) === null)
  const why = all.flatMap(w => { const m = missingPart(w.treatment, w.location.serpLocationName); if (m) warn(`city search "${w.query.trim()}" in ${w.location.id}: not run, ${m}`); return m ? [m] : [] })
  const unique = [...new Map(wanted.map(w => [keyOf(w.target), w.target])).values()]
  const reads: Array<Map<string, SerpItem[]>> = []
  for (const cfg of READS) reads.push(await fetchRead(ctx, unique, cfg, warn))
  const brand = brandOf(ctx)
  const rows: CitySearchRow[] = []
  for (const w of wanted) {
    const got = reads.map(m => m.get(keyOf(w.target)) ?? null)
    const row = buildCityRow({ location: w.location, treatment: w.treatment, query: w.query, reads: got, brand, source: stamp(ctx, 'get_serp_results', w.query) })
    if (!row) warn(`city search "${w.query}": the primary read failed`)
    else if (got.some(g => g === null)) warn(`city search "${w.query}": ${got.filter(g => g === null).length} of ${got.length} reads missing, website column uses the rest`)
    if (row) rows.push(row)
  }
  // The treatment gate drops every city search when a location has no Google name, so nothing was "planned": say that reason instead.
  const unnamed = ctx.locations.filter(l => !l.serpLocationName?.trim()).map(l => l.city)
  const gateReason = !all.length && unnamed.length ? [`no Google search location name was found for ${unnamed.join(', ')}`] : why
  return { rows, skipped: all.length - wanted.length, gap: cityGap(all.length, gateReason) }
}

export async function collectStanding(ctx: CollectContext, o: StandingOptions = {}): Promise<StandingT> {
  const warn = o.warn ?? (() => undefined)
  const doors = await collectDoors(ctx, o, warn)
  const { rows: cities, skipped, gap } = await collectCities(ctx, o, warn)
  if (!cities.length && !doors.length && skipped) return { status: 'unavailable', reason: `No city search could be sent: ${skipped} had no Google search location name or phrase.` }
  return buildStanding(doors, cities, ctx.locations.map(l => l.id), gap)
}
