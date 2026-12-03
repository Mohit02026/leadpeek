import { z } from 'zod'
import type { CollectContext, Treatment } from './context'
import { attempt, provenance, slug } from './locations'
import type { Provenance } from '../types'
import { placeOf } from '../../lib/usStates'
import { junkReason } from './termFilter'

// R1.1 part 2: the treatment/search list. The rule is deterministic and written
// down in research/seo-report/log.md (R1.1 entries). In short:
//  1. Candidates: the primary Google category of each location first (the "head
//     terms", e.g. "med spa"; the category most locations share ranks first), then
//     the site's service names, in the order given. Names are normalised (see
//     normalizeService) and de-duplicated; at most 20.
//  2. Every candidate is turned into a city phrase "<treatment> <city>" for every
//     location and one get_keyword_metrics call (national market, as the Spec's
//     volumes) measures them all. A service phrase with no row, a null volume or 0
//     is dead and dropped for that location; nothing is guessed. A primary category
//     is never dropped for a missing volume: the provider withholds some, and it is
//     still searched as "not measured".
//  3. Pair budget 8 clinic-and-search pairs. Every location gets its 2 best live
//     treatments by volume; the rest of the budget goes to the location with the
//     most live volume until it holds 4 (8 when the company has one location),
//     then to the next. 3 locations: 4+2+2, as the Spec.
//  4. Each chosen pair is searched from the front door (Maps) and across the city.
//     The contract's Treatment has no location, so `pairs` is the authoritative list;
//     `treatments` is the union, head terms first, then by total volume.
// An override list skips the volume gate and is used at every location (8 max).

export interface TreatmentInput {
  services: string[]
  // Primary Google category of each location (profile.categories[0]); not the extras.
  categories?: string[]
  override?: string[]
  // Cost control for a list nobody typed: the primary category and the first services in order, up to this many. A typed list is never capped.
  maxTreatments?: number
}

// The most treatments a run searches when the user typed none; every one costs door searches, city searches and AI questions.
export const MAX_DERIVED_TREATMENTS = 6

export type TreatmentContext = Pick<CollectContext, 'locations' | 'session' | 'now'>

export interface SearchPair { locationId: string; treatmentKey: string; keyword: string; cityQuery: string; volume: number | null }
export interface CityVolume { locationId: string; keyword: string; query: string; volume: number | null }
export interface TreatmentPlan {
  mode: 'derived' | 'override'
  treatments: Treatment[]
  pairs: SearchPair[]
  // Phrases that returned no volume; R1.6 can still list them as "no volume, left out".
  dropped: CityVolume[]
  volumes: CityVolume[]
  // The location with the most live volume (the Spec's "Houston"); null when volumes were not measured.
  focusLocationId: string | null
  volumeChecked: boolean
  source: Provenance | null
  warnings: string[]
}

const BUDGET = 8
const BASE = 2
const MAX_CANDIDATES = 20
// The keyword tool refuses a phrase over 80 characters (volumes.ts filters at the same length) and refuses the whole batch for one.
const MAX_SERVICE_CHARS = 60
const MAX_QUERY_CHARS = 80
const NAV_WORDS = new Set(['home', 'about', 'about us', 'contact', 'contact us', 'blog', 'faq', 'faqs', 'pricing', 'prices', 'specials',
  'gallery', 'before and after', 'reviews', 'testimonials', 'team', 'our team', 'services', 'locations', 'book now', 'book online',
  'appointments', 'schedule', 'careers', 'privacy policy', 'terms', 'shop', 'memberships', 'news', 'resources', 'login', 'sitemap'])
const SYNONYMS: Record<string, string> = { 'medical spa': 'med spa', medspa: 'med spa', 'medi spa': 'med spa' }

// "Laser Hair Removal Treatments" -> "laser hair removal"; null for navigation words,
// prices, and anything longer than 5 words or 60 characters.
export function normalizeService(raw: string): string | null {
  if (/[\d$%]/.test(raw)) return null
  // Accents are stripped first: "médical" must stay one word, not become "m dical".
  let s = raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim()
  s = s.replace(/^(our|all|the)\s+/, '').replace(/\s+(services?|treatments?|procedures?|options?)$/, '').trim()
  s = SYNONYMS[s] ?? s
  return s.length < 3 || s.length > MAX_SERVICE_CHARS || s.split(' ').length > 5 || NAV_WORDS.has(s) ? null : s
}

// headRank: 0 for the category most locations share, 1 for the next, null for a service name.
interface Candidate { keyword: string; headRank: number | null }

function candidates(input: TreatmentInput): Candidate[] {
  const count = new Map<string, number>()
  for (const c of input.categories ?? []) {
    const k = normalizeService(c.replace(/\s+services?$/i, ''))
    // "Service establishment" is Google's catch-all, not a trade anyone searches for.
    if (k && junkReason(k, { listed: true }) === null) count.set(k, (count.get(k) ?? 0) + 1)
  }
  // Ties keep the order the categories were given in (Map keeps insertion order).
  const heads = [...count.keys()].sort((a, b) => (count.get(b) ?? 0) - (count.get(a) ?? 0))
  const out: Candidate[] = heads.map((keyword, i) => ({ keyword, headRank: i }))
  for (const s of input.services) {
    const k = normalizeService(s)
    if (k && !out.some(c => c.keyword === k)) out.push({ keyword: k, headRank: null })
  }
  return out.slice(0, Math.min(MAX_CANDIDATES, input.maxTreatments ?? MAX_CANDIDATES))
}

const Metrics = z.object({ keywords: z.array(z.object({ keyword: z.string(), search_volume: z.number().nullish() })) })

export function parseVolumes(structured: unknown): Map<string, number> {
  const out = new Map<string, number>()
  for (const k of Metrics.parse(structured).keywords) if (k.search_volume) out.set(k.keyword.toLowerCase(), k.search_volume)
  return out
}

// The bare city: "knoxville, tn" has no search volume where "knoxville tn" has thousands, so a state tail never joins the phrase.
const cityQuery = (keyword: string, city: string): string => `${keyword} ${(placeOf(city).city ?? city).toLowerCase()}`

// A city search is sent with a Google location name and the tool refuses an empty one for the whole call, so a run where any
// location has none sends no city search at all; door searches and grids do not need the name.
function cityGate(ctx: TreatmentContext): { perCity: boolean; warnings: string[] } {
  const unnamed = ctx.locations.filter(l => !l.serpLocationName).map(l => l.city)
  return unnamed.length ? { perCity: false, warnings: [`city searches were not run: no Google location name was found for ${unnamed.join(', ')}`] } : { perCity: true, warnings: [] }
}

// A phrase the tool would refuse is never sent: it has no volume, so it is a dead phrase, not a reason to lose the whole measurement.
async function measure(ctx: TreatmentContext, all: string[]): Promise<{ volumes: Map<string, number>; source: Provenance }> {
  const queries = all.filter(q => q.length <= MAX_QUERY_CHARS)
  if (!queries.length) return { volumes: new Map(), source: provenance(ctx, 'get_keyword_metrics', '0 city phrases') }
  const r = await ctx.session.callStructured('get_keyword_metrics', { keywords: queries, locationCode: 2840, languageCode: 'en', includeMonthlyTrends: false })
  if (r.structured === undefined) throw new Error('the tool returned no structuredContent')
  return { volumes: parseVolumes(r.structured), source: provenance(ctx, 'get_keyword_metrics', `${queries.length} city phrases`) }
}

type Live = Array<{ c: Candidate; volume: number | null }>

// How many treatments each location gets: the allocation in point 3 of the rule.
export function allocate(live: Live[], totals: number[]): number[] {
  const cap = live.length === 1 ? BUDGET : 4
  const take = live.map(l => Math.min(BASE, l.length))
  let budget = BUDGET - take.reduce((a, b) => a + b, 0)
  const order = live.map((_, i) => i).sort((a, b) => totals[b] - totals[a] || a - b)
  for (const i of order) {
    const add = Math.max(0, Math.min(budget, cap - take[i], live[i].length - take[i]))
    take[i] += add
    budget -= add
  }
  return take
}

function pairsFor(ctx: TreatmentContext, live: Live[], take: number[]): SearchPair[] {
  return ctx.locations.flatMap((loc, i) => live[i].slice(0, take[i])
    .sort((a, b) => (a.c.headRank ?? 99) - (b.c.headRank ?? 99))
    .map(({ c, volume }) => ({ locationId: loc.id, treatmentKey: slug(c.keyword), keyword: c.keyword, cityQuery: cityQuery(c.keyword, loc.city), volume })))
}

function unionOf(pairs: SearchPair[], heads: Map<string, number>, perCity: boolean): Treatment[] {
  const total = new Map<string, number>()
  pairs.forEach(p => total.set(p.keyword, (total.get(p.keyword) ?? 0) + (p.volume ?? 0)))
  const keys = [...total.keys()].sort((a, b) => (heads.get(a) ?? 99) - (heads.get(b) ?? 99) || (total.get(b) ?? 0) - (total.get(a) ?? 0))
  return keys.map(keyword => ({ key: slug(keyword), keyword, perDoor: true, perCity }))
}

function emptyPlan(mode: TreatmentPlan['mode'], warning: string): TreatmentPlan {
  return { mode, treatments: [], pairs: [], dropped: [], volumes: [], focusLocationId: null, volumeChecked: false, source: null, warnings: [warning] }
}

function overridePlan(ctx: TreatmentContext, list: string[]): TreatmentPlan {
  const keywords = [...new Set(list.map(normalizeService).filter((k): k is string => k !== null))].slice(0, BUDGET)
  if (!keywords.length) return emptyPlan('override', 'the override list held no usable treatment names')
  const pairs = ctx.locations.flatMap(l => keywords.map(keyword => ({ locationId: l.id, treatmentKey: slug(keyword), keyword, cityQuery: cityQuery(keyword, l.city), volume: null })))
  const gate = cityGate(ctx)
  const treatments = keywords.map(keyword => ({ key: slug(keyword), keyword, perDoor: true, perCity: gate.perCity }))
  return { mode: 'override', treatments, pairs, dropped: [], volumes: [], focusLocationId: null, volumeChecked: false, source: null, warnings: gate.warnings }
}

// Heads first in rank order (a head's volume may be null), then service phrases by volume, best first.
function bestFirst(a: Live[number], b: Live[number]): number {
  if (a.c.headRank !== null || b.c.headRank !== null) return (a.c.headRank ?? 99) - (b.c.headRank ?? 99)
  return (b.volume ?? 0) - (a.volume ?? 0)
}

function liveFor(ctx: TreatmentContext, cands: Candidate[], volumes: CityVolume[], checked: boolean): Live[] {
  return ctx.locations.map(l => {
    const rows = cands.map(c => ({ c, volume: volumes.find(v => v.locationId === l.id && v.keyword === c.keyword)?.volume ?? null }))
    // Unmeasured: keep every candidate in the order given. Measured: a primary category stays even with no volume, because
    // dropping it would search the wrong service; a service with no volume is dead.
    return checked ? rows.filter(r => r.volume !== null || r.c.headRank !== null).sort(bestFirst) : rows
  })
}

export async function collectTreatments(ctx: TreatmentContext, input: TreatmentInput): Promise<TreatmentPlan> {
  if (input.override?.length) return overridePlan(ctx, input.override)
  const cands = candidates(input)
  if (!ctx.locations.length || !cands.length) return emptyPlan('derived', 'no treatment names to search: no services on the site and no profile category')
  const asks = ctx.locations.flatMap(l => cands.map(c => ({ locationId: l.id, keyword: c.keyword, query: cityQuery(c.keyword, l.city) })))
  const got = await attempt(() => measure(ctx, asks.map(a => a.query)))
  const volumes: CityVolume[] = asks.map(a => ({ ...a, volume: got.ok ? (got.value.volumes.get(a.query) ?? null) : null }))
  // The tool answered but not one city phrase has an estimate (a small town, a niche trade): dropping every dead phrase would leave no
  // search at all and take the rankings, grids and AI check down with it. That is the unmeasured case, so the candidates stay in order.
  const measuredNothing = got.ok && !volumes.some(v => v.volume !== null)
  const checked = got.ok && !measuredNothing
  const live = liveFor(ctx, cands, volumes, checked)
  const totals = live.map(l => l.reduce((a, x) => a + (x.volume ?? 0), 0))
  const pairs = pairsFor(ctx, live, allocate(live, totals))
  const best = Math.max(...totals)
  const gate = cityGate(ctx)
  const headKeys = new Set(cands.filter(c => c.headRank !== null).map(c => c.keyword))
  return {
    mode: 'derived', treatments: unionOf(pairs, new Map(cands.flatMap(c => (c.headRank === null ? [] : [[c.keyword, c.headRank] as const]))), gate.perCity), pairs,
    dropped: checked ? volumes.filter(v => v.volume === null && !headKeys.has(v.keyword)) : [], volumes,
    focusLocationId: checked && best > 0 ? ctx.locations[totals.indexOf(best)].id : null,
    volumeChecked: checked, source: got.ok ? got.value.source : null,
    warnings: !got.ok ? [`keyword volumes failed (${got.error}); the list is the candidates in order, not checked for dead phrases`, ...gate.warnings]
      : [...(measuredNothing ? ['no city phrase had a measured search volume; the list is the candidates in order (primary category first, then the site\'s services), not checked for demand'] : []), ...gate.warnings],
  }
}
