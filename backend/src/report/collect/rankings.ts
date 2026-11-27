import { z } from 'zod'
import { stamp, type CollectContext, type ResolvedLocation, type Treatment } from './context'
import { Standing, type Ok, type Provenance } from '../types'
import { plainReason } from './reason'

// Card R1.2: the `standing` section (page 3). Table A reads each clinic's front
// door (Google Maps, mobile, centred on the profile's coordinates); table B reads
// each city search (Google desktop SERP) and, for the website column, the best
// position over three reads that differ in device or depth (identical calls are
// cached for 12 h, so repeating one argument set would give one read).

type StandingT = z.infer<typeof Standing>
type StandingOk = Ok<StandingT>
export type DoorSearchRow = StandingOk['doorSearches'][number]
export type CitySearchRow = StandingOk['citySearches'][number]

// ---------- door rows (reused by R1.1 and R1.4) ----------

const DoorRowRaw = z.object({
  rank_group: z.number().int().positive().nullish(),
  rank_absolute: z.number().int().positive().nullish(),
  title: z.string(),
  cid: z.string().nullish(),
  domain: z.string().nullish(),
  phone: z.string().nullish(),
  address: z.string().nullish(),
  category: z.string().nullish(),
  additional_categories: z.array(z.string()).nullish(),
  is_claimed: z.boolean().nullish(),
  latitude: z.number().nullish(),
  longitude: z.number().nullish(),
  rating: z.object({ value: z.number().nullish(), votes_count: z.number().nullish() }).nullish(),
  rating_distribution: z.record(z.number()).nullish(),
})
const DoorReply = z.object({ results: z.array(DoorRowRaw) })

export interface DoorRow {
  rank: number
  title: string
  cid: string | null
  rating: number | null
  reviews: number | null
  ratingDistribution: Record<string, number> | null
  phone: string | null
  address: string | null
  domain: string | null
  category: string | null
  additionalCategories: string[]
  isClaimed: boolean | null
  latitude: number | null
  longitude: number | null
}

// structuredContent of get_local_serp_results to rows. Throws on a shape the schema rejects.
export function parseDoorRows(structured: unknown): DoorRow[] {
  return DoorReply.parse(structured).results.map((r, i) => ({
    rank: r.rank_group ?? r.rank_absolute ?? i + 1,
    title: r.title,
    cid: r.cid ?? null,
    rating: r.rating?.value ?? null,
    reviews: r.rating?.votes_count ?? null,
    ratingDistribution: r.rating_distribution ?? null,
    phone: r.phone ?? null,
    address: r.address ?? null,
    domain: r.domain ?? null,
    category: r.category ?? null,
    additionalCategories: r.additional_categories ?? [],
    isClaimed: r.is_claimed ?? null,
    latitude: r.latitude ?? null,
    longitude: r.longitude ?? null,
  }))
}

// null = the clinic is not among the rows the search returned.
export const doorPosition = (rows: DoorRow[], cid: string): number | null =>
  rows.find(r => r.cid === cid)?.rank ?? null

const SerpItem = z.object({
  type: z.string().nullish(),
  organicRank: z.number().int().positive().nullish(),
  title: z.string().nullish(),
  domain: z.string().nullish(),
})
export type SerpItem = z.infer<typeof SerpItem>
const SerpEntry = z.discriminatedUnion('ok', [
  z.object({ keyword: z.string(), ok: z.literal(true), items: z.array(SerpItem) }),
  z.object({ keyword: z.string(), ok: z.literal(false), error: z.string() }),
])
const SerpReply = z.object({ results: z.array(SerpEntry) })

export interface SerpRead { keyword: string; items: SerpItem[] | null; error: string | null }
export function parseSerpReads(structured: unknown): SerpRead[] {
  return SerpReply.parse(structured).results.map(e =>
    e.ok ? { keyword: e.keyword, items: e.items, error: null } : { keyword: e.keyword, items: null, error: e.error })
}

export interface Brand { site: string; token: string | null; titles: string[] }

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
  return { site: host(ctx.company.domain), token: token ?? null, titles: ctx.locations.map(l => norm(l.profileTitle)) }
}

const sameName = (a: string, b: string): boolean => {
  const [x, y] = [norm(a), norm(b)]
  return x === y || (Math.min(x.length, y.length) >= 8 && (x.startsWith(y) || y.startsWith(x)))
}
const isLookalike = (title: string, brand: Brand): boolean =>
  brand.token !== null && !brand.titles.some(t => sameName(t, title)) && norm(title).split(' ').includes(brand.token)

// The map pack in order, three rows at most, paid rows ("My Ad Center") dropped.
export function mapPack(items: SerpItem[]): string[] {
  return items
    .filter(i => i.type === 'local_pack' && i.title && !/my ad center/i.test(i.title))
    .map(i => (i.title ?? '').replace(/\s{2,}.*$/, '').trim())
    .slice(0, 3)
}

// Rule from the Spec: leading = no winners named; behind = only the leader; not in the pack = the whole pack.
export function mapOutcome(pack: string[], loc: ResolvedLocation, brand: Brand): Pick<CitySearchRow, 'mapPosition' | 'mapWinners'> {
  const idx = pack.findIndex(t => sameName(t, loc.profileTitle))
  const named = (name: string, i: number) => ({ name, position: i + 1, lookalike: isLookalike(name, brand) })
  if (idx === 0) return { mapPosition: 1, mapWinners: [] }
  if (idx > 0) return { mapPosition: idx + 1, mapWinners: [named(pack[0], 0)] }
  return { mapPosition: null, mapWinners: pack.map(named) }
}

// "Not ranked" means not in the top 20 of a read, so a depth-30 read cannot place the site at 25.
export function websiteRank(items: SerpItem[], site: string): number | null {
  const ranks = items.filter(i => i.type === 'organic' && i.organicRank && onSite(i.domain, site)).map(i => i.organicRank ?? 0)
  const best = Math.min(...ranks)
  return ranks.length && best <= 20 ? best : null
}

const DIRECTORY_STEMS = new Set(['yelp', 'facebook', 'instagram', 'tiktok', 'youtube', 'reddit', 'pinterest', 'linkedin', 'mapquest', 'yellowpages', 'groupon', 'fresha', 'tripadvisor', 'bbb', 'healthgrades', 'realself', 'nextdoor', 'angi', 'thumbtack', 'wikipedia', 'vagaro', 'booksy', 'styleseat', 'zocdoc', 'twitter', 'x', 'carecredit', 'campsite', 'wellnessliving', 'practo', 'trustanalytica'])
const LISTICLE = /^(the )?(top |best )?\d+\b|\b(best|top)\b|near me|directory|guide/i
const stemOf = (domain: string): string => host(domain).split('.').slice(-2, -1)[0] ?? ''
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
  const top = items.filter(i => i.type === 'organic' && i.organicRank && i.title && i.domain)
    .sort((a, b) => (a.organicRank ?? 0) - (b.organicRank ?? 0))[0]
  if (!top?.title || !top.domain || onSite(top.domain, site)) return null
  if (DIRECTORY_STEMS.has(stemOf(top.domain))) {
    return /\bclosed\b/i.test(top.title) ? { name: titleCase(top.title.split(/\s+[-–—|]\s+/)[0]), kind: 'closed-listing' } : null
  }
  if (LISTICLE.test(top.title)) return null
  return { name: businessName(top.title, treatment, top.domain), kind: 'business' }
}

export interface CityInput {
  location: ResolvedLocation
  treatment: Treatment
  query: string
  // [desktop 20, mobile 20, desktop 30]; null = that read failed. The first one feeds the pack and the leader.
  reads: Array<SerpItem[] | null>
  brand: Brand
  source: Provenance
}

export function buildCityRow(i: CityInput): CitySearchRow | null {
  const primary = i.reads[0]
  if (!primary) return null
  const ranks = i.reads.map(r => (r ? websiteRank(r, i.brand.site) : null))
  const found = ranks.filter((r): r is number => r !== null)
  return {
    locationId: i.location.id, treatment: i.treatment.keyword, query: i.query,
    ...mapOutcome(mapPack(primary), i.location, i.brand),
    websiteBest: found.length ? Math.min(...found) : null,
    websiteReads: ranks,
    organicLeader: organicLeader(primary, i.treatment.keyword, i.brand.site),
    source: i.source,
  }
}

export function buildStanding(doors: DoorSearchRow[], cities: CitySearchRow[], locationIds: string[]): StandingT {
  if (!cities.length) return { status: 'unavailable', reason: 'No city search returned usable results.' }
  const top3 = (p: number | null): boolean => p !== null && p <= 3
  const city = locationIds.map(id => {
    const rows = cities.filter(c => c.locationId === id)
    return { locationId: id, searches: rows.length, inTop3: rows.filter(r => top3(r.mapPosition)).length }
  }).filter(c => c.searches > 0)
  const tallies = {
    doorSearches: doors.length, doorNumberOne: doors.filter(d => d.position === 1).length,
    doorTop3: doors.filter(d => top3(d.position)).length, city,
  }
  const parsed = Standing.safeParse({ status: 'ok', doorSearches: doors, citySearches: cities, tallies })
  return parsed.success ? parsed.data : { status: 'unavailable', reason: 'Standing rows did not fit the report contract.' }
}

// ---------- collection ----------

export type Attempt<T> = { ok: true; value: T } | { ok: false; reason: string }

// One tool call plus its parse. A thrown call or a rejected shape is retried `tries - 1` times, then reported.
// fresh: the call is a poll of an earlier one, so it skips the answer-from-memory rule (when the session has one).
export async function attempt<T>(ctx: CollectContext, tool: string, args: Record<string, unknown>, parse: (s: unknown) => T, tries = 2, fresh = false): Promise<Attempt<T>> {
  let reason = 'not attempted'
  for (let n = 0; n < tries; n++) {
    try {
      const send = fresh && ctx.session.callFresh ? ctx.session.callFresh.bind(ctx.session) : ctx.session.callStructured.bind(ctx.session)
      return { ok: true, value: parse((await send(tool, args)).structured) }
    } catch (e) {
      reason = plainReason(e)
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
    const args = { keyword: t.keyword, near: { latitude: l.latitude, longitude: l.longitude }, depth: 20, device: 'mobile' }
    const res = await attempt(ctx, 'get_local_serp_results', args, parseDoorRows)
    if (res.ok) rows.push({ locationId: l.id, treatment: t.keyword, position: doorPosition(res.value, l.cid), source: stamp(ctx, 'get_local_serp_results', t.keyword) })
    else warn(`front door ${l.id} / ${t.keyword}: ${res.reason}`)
  }
  return rows
}

// Three reads that differ in an argument; positions past 20 are dropped in websiteRank.
const READS = [{ device: 'desktop', depth: 20 }, { device: 'mobile', depth: 20 }, { device: 'desktop', depth: 30 }] as const
interface Target { keyword: string; locationName: string }
const keyOf = (t: Target): string => `${t.keyword}|${t.locationName}`

// Per-keyword errors come back uncharged, so a second pass over the missing keywords is free.
async function fetchRead(ctx: CollectContext, targets: Target[], cfg: (typeof READS)[number]): Promise<Map<string, SerpItem[]>> {
  const got = new Map<string, SerpItem[]>()
  for (let pass = 0; pass < 2; pass++) {
    const todo = targets.filter(t => !got.has(keyOf(t)))
    for (let from = 0; from < todo.length; from += 10) {
      const chunk = todo.slice(from, from + 10)
      const queries = chunk.map(t => ({ ...t, device: cfg.device }))
      const res = await attempt(ctx, 'get_serp_results', { queries, depth: cfg.depth }, parseSerpReads, 1)
      if (!res.ok) continue
      for (const r of res.value) {
        const t = chunk.find(c => c.keyword === r.keyword)
        if (t && r.items) got.set(keyOf(t), r.items)
      }
    }
  }
  return got
}

async function collectCities(ctx: CollectContext, o: StandingOptions, warn: (m: string) => void): Promise<CitySearchRow[]> {
  const wanted = pairsFor(ctx, o, 'perCity').map(p => ({
    ...p, query: `${p.treatment.keyword} ${p.location.city.toLowerCase()}`,
    target: { keyword: `${p.treatment.keyword} ${p.location.city.toLowerCase()}`, locationName: p.location.serpLocationName },
  }))
  const unique = [...new Map(wanted.map(w => [keyOf(w.target), w.target])).values()]
  const reads: Array<Map<string, SerpItem[]>> = []
  for (const cfg of READS) reads.push(await fetchRead(ctx, unique, cfg))
  const brand = brandOf(ctx)
  const rows: CitySearchRow[] = []
  for (const w of wanted) {
    const got = reads.map(m => m.get(keyOf(w.target)) ?? null)
    const row = buildCityRow({ location: w.location, treatment: w.treatment, query: w.query, reads: got, brand, source: stamp(ctx, 'get_serp_results', w.query) })
    if (!row) warn(`city search "${w.query}": the primary read failed`)
    else if (got.some(g => g === null)) warn(`city search "${w.query}": ${got.filter(g => g === null).length} of ${got.length} reads missing, website column uses the rest`)
    if (row) rows.push(row)
  }
  return rows
}

export async function collectStanding(ctx: CollectContext, o: StandingOptions = {}): Promise<StandingT> {
  const warn = o.warn ?? (() => undefined)
  const doors = await collectDoors(ctx, o, warn)
  const cities = await collectCities(ctx, o, warn)
  return buildStanding(doors, cities, ctx.locations.map(l => l.id))
}
