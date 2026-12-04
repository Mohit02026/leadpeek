import { z } from 'zod'
import { stamp, type CollectContext, type ResolvedLocation } from './context'
import {
  attempt, bare, cleanName, coreTokens, cutSentence, dice, DICE_THRESHOLD, digits, domainResembles, fmtPhone, hostName, isFailure, isOwnHost, key,
  labelResembles, namesInAnswer, normAddr, ownDomainLabel, placeTokens, saysClosed, slug, street, streetKey, streetLine, suiteOf, tokens, union, validRank, type ReferringDomain,
} from './backlinks'
import { isBusinessName } from './lookalike'
import { isMissingName } from './placeholderName'
import { UNIVERSAL_WORDS, distinctWords, stemWord, vocabOf, wordsOf, type NameVocab } from './tradeWords'
import { OtherNames, Unavailable, type Provenance } from '../types'

// Page 5 collector: other names at the client's doors. Code only, and the hedge rule holds:
// every item leaves 'unconfirmed' and nothing here says who owns what. Routes: door rows that
// share the client's phone or suite or carry a similar name; phone-SERP packs backed by a row
// with the same phone; brand-SERP rows on a brand-like domain; suite-SERP rows that say closed
// AND match the suite; AI answers naming a similar business; brand-like referring domains.

type OtherNamesSection = z.infer<typeof OtherNames>
type Item = Extract<OtherNamesSection, { status: 'ok' }>['items'][number]
type Kind = Item['kind']
const unavailable = (reason: string): Unavailable => ({ status: 'unavailable', reason })
const MAX_ITEMS = 6, MAX_LOOKUPS = 2, MAX_QUERIES_PER_CALL = 10

export interface LocalRow { rank: number | null; title: string; address: string | null; phone: string | null; cid: string | null; reviews: number | null }
export interface DoorSerp { locationId: string; keyword: string; rows: LocalRow[] }
export interface Discovery { doors: DoorSerp[]; serps: SerpSet[]; profiles: LocalRow[] }
export interface AiAnswerInput { assistant: string; text: string; locationId?: string; prompt?: string }
export interface OtherNamesInputs {
  aiAnswers?: AiAnswerInput[]
  // null: the backlink check did not return its list, so no domain was checked (not the same as an empty list).
  referringDomains?: ReferringDomain[] | null
  // Searches that failed or were skipped, kept as notes so 'nothing found' is never read as 'nothing checked'.
  notes?: string[]
  doorSerps?: DoorSerp[] // page 3's door SERPs; when absent one is fetched per location
  citySerps?: SerpSet[] // page 3's desktop city SERPs (kind 'city'); read for map-pack appearances, never fetched
}

const num = z.number().nullable().default(null)
const str = z.string().nullable().default(null)
const RowRaw = z.object({
  rank_group: num, rank_absolute: num, title: str, address: str, phone: str, cid: str,
  rating: z.object({ votes_count: num }).nullable().default(null),
})
const SerpItemZ = z.object({ type: z.string(), rank: num, organicRank: num, title: str, domain: str, description: str })
const SerpReply = z.object({
  results: z.array(z.object({ keyword: z.string(), ok: z.boolean(), error: z.string().optional(), items: z.array(SerpItemZ).default([]) })),
})
export type SerpItem = z.infer<typeof SerpItemZ>
export interface SerpSet { locationId: string; kind: 'phone' | 'address' | 'brand' | 'city'; keyword: string; items: SerpItem[] }
export interface SerpMeta { locationId: string; kind: SerpSet['kind']; keyword: string; locationName: string }

const toRow = (r: z.infer<typeof RowRaw>): LocalRow | null => r.title && !isMissingName(r.title)
  ? { rank: r.rank_group ?? r.rank_absolute, title: r.title, address: r.address, phone: r.phone, cid: r.cid, reviews: r.rating?.votes_count ?? null }
  : null

export function parseLocalRows(structured: unknown): LocalRow[] | Unavailable {
  const p = z.object({ results: z.array(RowRaw) }).safeParse(structured)
  return p.success ? p.data.results.map(toRow).filter((r): r is LocalRow => r !== null) : unavailable('local SERP in an unreadable shape')
}

export function parseProfile(structured: unknown): LocalRow | null {
  const p = z.object({ profile: RowRaw }).safeParse(structured)
  return p.success ? toRow(p.data.profile) : null
}

// Results come back in query order; a keyword that does not line up is dropped, not guessed.
export function parseSerpSets(structured: unknown, metas: SerpMeta[]): { sets: SerpSet[]; failures: string[] } | Unavailable {
  const p = SerpReply.safeParse(structured)
  if (!p.success) return unavailable('web SERP in an unreadable shape')
  const sets: SerpSet[] = []
  const failures: string[] = []
  metas.forEach((m, i) => {
    const r = p.data.results[i]
    if (!r || r.keyword !== m.keyword) failures.push(`no result for "${m.keyword}"`)
    else if (!r.ok) failures.push(`"${m.keyword}": ${r.error ?? 'failed'}`)
    else sets.push({ locationId: m.locationId, kind: m.kind, keyword: m.keyword, items: r.items })
  })
  return { sets, failures }
}

const rowKey = (r: LocalRow): string => key(r.title)
const packTitles = (s: SerpSet): string[] => s.items.filter(i => i.type === 'local_pack' && !isMissingName(i.title)).map(i => i.title ?? '')
export interface Rules { places: string[]; own: string; brandCore: string[]; vocab: NameVocab; isOwn(n: string): boolean; similar(n: string): boolean; isOwnHost(h: string): boolean; resemblesBrand(host: string): boolean }

// The search results each name list came from: a word found in 3 or more of one search's names is common to the trade.
const searchNames = (d: Discovery): string[][] => [...d.doors.map(x => x.rows.map(r => r.title)), ...d.serps.map(packTitles)]
const rawWords = (s: string): string[] => wordsOf(s).filter(w => !UNIVERSAL_WORDS.has(stemWord(w)))

// Not another business: the client's own name or a short form of it ("Bloomfield Pointe" for "Bloomfield Pointe Animal Clinic East"),
// or a plain place name ("Bloomfield Hills").
function makeRules(ctx: CollectContext, d: Discovery): Rules {
  const places = placeTokens(ctx.locations)
  const vocab = vocabOf(ctx, searchNames(d))
  const names = [ctx.company.name, ...ctx.locations.map(l => l.profileTitle)]
  const owned = names.map(n => coreTokens(n, places, vocab).join(' '))
  const full = names.map(rawWords)
  const brandCore = coreTokens(ctx.company.name, places, vocab)
  const own = bare(ctx.company.domain)
  // A name that runs into a sentence is compared by its first sentence, so "Client Name. It has" is the client.
  const isOwn = (n: string): boolean => owned.includes(coreTokens(cutSentence(n), places, vocab).join(' '))
  const brandLabels = [ctx.company.name, ownDomainLabel(ctx.company.domain)]
  const resemblesBrand = (host: string): boolean => brandLabels.some(b => domainResembles(host, b, places, vocab))
  const isShortForm = (n: string): boolean => { const w = rawWords(n); return w.length > 0 && full.some(c => w.length <= c.length && w.every((x, i) => c[i] === x)) }
  const common = (n: string): string[] => distinctWords(coreTokens(n, places, vocab, 'common'), vocab)
  const similar = (n: string): boolean => {
    const core = coreTokens(n, places, vocab)
    if (!core.length || !brandCore.length || isOwn(n) || isShortForm(n) || vocab.isPlaceName(n)) return false
    const [a, b] = [common(n), common(ctx.company.name)]
    return a.length > 0 && b.length > 0 && (a[0] === b[0] || dice(a.join(''), b.join('')) >= DICE_THRESHOLD)
  }
  return { places, own, brandCore, vocab, isOwn, similar, isOwnHost: h => isOwnHost(h, own), resemblesBrand }
}

interface Ours { cid: string; phone: string; street: string; suite: string | null; title: string; rank: number | null }
function oursFor(loc: ResolvedLocation, rows: LocalRow[]): Ours {
  const mine = rows.find(r => r.cid === loc.cid)
  const addr = loc.address ?? mine?.address ?? ''
  return { cid: loc.cid, phone: digits(loc.phone) || digits(mine?.phone ?? null), street: streetKey(addr), suite: suiteOf(addr), title: key(loc.profileTitle), rank: mine?.rank ?? null }
}

// Same phone, or same street and the same suite. Same building alone proves nothing.
const sharesDoor = (r: LocalRow, o: Ours): boolean =>
  (o.phone !== '' && digits(r.phone) === o.phone) || (!!r.address && o.suite !== null && streetKey(r.address) === o.street && suiteOf(r.address) === o.suite)

interface Cand {
  name: string; kind: Kind; locationId: string; surfaces: string[]; address: string | null; phone: string | null; reviews: number | null
  closed: boolean; rankings: Item['rankings']; ai: string[]; domain: string | null; source: Provenance
}
const KIND_ORDER: Kind[] = ['duplicate-profile', 'closed-listing', 'different-business']
const blank = (name: string, kind: Kind, locationId: string, source: Provenance, surface: string): Cand =>
  ({ name, kind, locationId, surfaces: [surface], address: null, phone: null, reviews: null, closed: false, rankings: [], ai: [], domain: null, source })

function merge(into: Map<string, Cand>, c: Cand): void {
  const old = into.get(slug(c.name))
  if (!old) { into.set(slug(c.name), c); return }
  const fresh = c.rankings.filter(r => !old.rankings.some(o => o.search === r.search && o.surface === r.surface))
  into.set(slug(c.name), {
    ...old, kind: KIND_ORDER.indexOf(c.kind) < KIND_ORDER.indexOf(old.kind) ? c.kind : old.kind,
    surfaces: union(old.surfaces, c.surfaces), ai: union(old.ai, c.ai), rankings: [...old.rankings, ...fresh],
    closed: old.closed || c.closed, domain: old.domain ?? c.domain, address: old.address ?? c.address, phone: old.phone ?? c.phone, reviews: old.reviews ?? c.reviews,
  })
}

function fromRow(r: LocalRow, kind: Kind, loc: ResolvedLocation, keyword: string, o: Ours, source: Provenance): Cand {
  const ranked = validRank(r.rank) ? [{ search: keyword, surface: 'maps' as const, theirPosition: r.rank, yourPosition: validRank(o.rank) ? o.rank : null }] : []
  return { ...blank(r.title, kind, loc.id, source, 'Google Maps'), address: street(r.address), phone: fmtPhone(r.phone), reviews: r.reviews, rankings: ranked }
}

const locOf = (ctx: CollectContext, id: string): ResolvedLocation | undefined => ctx.locations.find(l => l.id === id)

// Every one of the client's own listings: a sibling location that shares a phone is the client, not a second profile.
const ownCids = (ctx: CollectContext): Set<string> => new Set(ctx.locations.map(l => l.cid))

function doorCands(ctx: CollectContext, rules: Rules, door: DoorSerp, out: Map<string, Cand>): void {
  const loc = locOf(ctx, door.locationId)
  if (!loc) return
  const o = oursFor(loc, door.rows)
  const source = stamp(ctx, 'get_local_serp_results', door.keyword)
  const mine = ownCids(ctx)
  for (const r of door.rows.filter(x => x.cid === null || !mine.has(x.cid))) {
    const kind: Kind | null = sharesDoor(r, o) ? 'duplicate-profile' : rules.similar(r.title) ? 'different-business' : null
    if (kind) merge(out, fromRow(r, kind, loc, door.keyword, o, source))
  }
}

// Phone-SERP pack titles that no door row explains and that are not one of the client's own listings.
function lookupCandidates(ctx: CollectContext, doors: DoorSerp[], serps: SerpSet[]): Array<{ loc: ResolvedLocation; title: string }> {
  const out: Array<{ loc: ResolvedLocation; title: string }> = []
  const mine = ctx.locations.map(l => key(l.profileTitle))
  for (const s of serps.filter(x => x.kind === 'phone')) {
    const loc = locOf(ctx, s.locationId)
    const known = doors.filter(d => d.locationId === s.locationId).flatMap(d => d.rows.map(rowKey))
    for (const t of packTitles(s)) if (loc && !mine.includes(key(t)) && !known.includes(key(t))) out.push({ loc, title: t })
  }
  return out
}

// Their profiles are looked up, capped (each lookup is a paid call).
export const lookupTitles = (ctx: CollectContext, doors: DoorSerp[], serps: SerpSet[]): Array<{ loc: ResolvedLocation; title: string }> =>
  lookupCandidates(ctx, doors, serps).slice(0, MAX_LOOKUPS)

function phoneCands(ctx: CollectContext, d: Discovery, out: Map<string, Cand>): void {
  for (const s of d.serps.filter(x => x.kind === 'phone')) {
    const loc = locOf(ctx, s.locationId)
    if (!loc) continue
    const rows = [...d.doors.filter(x => x.locationId === loc.id).flatMap(x => x.rows), ...d.profiles]
    const o = oursFor(loc, rows)
    const mine = ownCids(ctx)
    for (const t of packTitles(s).filter(x => key(x) !== o.title)) {
      const row = rows.find(r => (r.cid === null || !mine.has(r.cid)) && rowKey(r) === key(t))
      if (row && sharesDoor(row, o)) merge(out, fromRow({ ...row, rank: null }, 'duplicate-profile', loc, s.keyword, o, stamp(ctx, 'get_serp_results', s.keyword)))
    }
  }
}

// Brand-name and city SERPs: a domain that resembles the brand but is not the client's, named by
// the first title segment that reads like the brand; or a map-pack title with a similar name.
function brandCands(ctx: CollectContext, rules: Rules, s: SerpSet, out: Map<string, Cand>): void {
  const loc = locOf(ctx, s.locationId)
  if (!loc) return
  const source = stamp(ctx, 'get_serp_results', s.keyword)
  const hosts = new Map<string, string[]>()
  for (const i of s.items.filter(x => x.type === 'organic' && x.domain && x.title)) {
    const host = i.domain ?? ''
    if (rules.isOwnHost(host) || !rules.resemblesBrand(host)) continue
    hosts.set(host, [...(hosts.get(host) ?? []), ...(i.title ?? '').split(/\s[-–|·]\s|:\s/).map(x => x.trim()).filter(Boolean)])
  }
  for (const [host, segs] of hosts) {
    if (segs.some(rules.isOwn)) continue
    const name = segs.find(rules.similar) ?? segs.find(x => labelResembles(tokens(x).join(''), ctx.company.name, rules.places, rules.vocab)) ?? host
    merge(out, { ...blank(cleanName(name), 'different-business', loc.id, source, 'Google results'), domain: host })
  }
  for (const t of packTitles(s).filter(rules.similar)) merge(out, blank(t, 'different-business', loc.id, source, 'Google Maps'))
}

// Whole words only: "1 main st" is not inside "21 main st".
const hasStreet = (text: string, st: string): boolean => ` ${text} `.includes(` ${st} `)

function closedCands(ctx: CollectContext, rules: Rules, s: SerpSet, out: Map<string, Cand>): void {
  const loc = locOf(ctx, s.locationId)
  if (!loc?.address) return
  const [st, suite] = [streetKey(loc.address), suiteOf(loc.address)]
  if (!st) return
  const mine = s.items.find(i => i.type === 'organic' && i.domain && rules.isOwnHost(i.domain))?.organicRank ?? null
  for (const i of s.items.filter(x => x.type === 'organic' && x.title)) {
    const text = `${i.title ?? ''} ${i.description ?? ''}`
    const there = suiteOf(text)
    if (!saysClosed(i.title ?? '', i.description ?? '') || !hasStreet(normAddr(text), st) || (suite && there && there !== suite)) continue
    const name = cleanName(i.title ?? '')
    if (!name || rules.isOwn(name)) continue
    const ranked = validRank(i.organicRank) ? [{ search: s.keyword, surface: 'google' as const, theirPosition: i.organicRank, yourPosition: validRank(mine) ? mine : null }] : []
    merge(out, { ...blank(name, 'closed-listing', loc.id, stamp(ctx, 'get_serp_results', s.keyword), hostName(i.domain)), address: streetLine(loc.address, loc.city), closed: true, rankings: ranked })
  }
}

function aiCands(ctx: CollectContext, rules: Rules, answers: AiAnswerInput[], out: Map<string, Cand>): void {
  const first = rules.brandCore[0]
  const isBusiness = (n: string): boolean => isBusinessName(n, [ctx.company.name, ...ctx.locations.map(l => l.profileTitle)], [...out.values()].map(c => c.name), rules.vocab)
  for (const a of first ? answers : []) {
    const at = locOf(ctx, a.locationId ?? '') ?? ctx.locations.find(l => a.text.toLowerCase().includes(l.city.toLowerCase())) ?? ctx.locations[0]
    for (const n of at ? namesInAnswer(a.text, first ?? '').filter(n => rules.similar(n) && isBusiness(n)) : []) {
      merge(out, { ...blank(n, 'different-business', at?.id ?? '', stamp(ctx, 'explore_prompt', a.prompt), 'AI'), ai: [a.assistant] })
    }
  }
}

// A referring domain that resembles the brand and is not already explained by a found name.
function domainCands(ctx: CollectContext, rules: Rules, domains: ReferringDomain[], out: Map<string, Cand>): void {
  const seen = [...out.values()]
  const loc = ctx.locations[0]
  for (const d of domains) {
    const explained = seen.some(c => c.domain === d.domain || domainResembles(d.domain, c.name, rules.places, rules.vocab))
    if (loc && !rules.isOwnHost(d.domain) && !explained && rules.resemblesBrand(d.domain)) {
      merge(out, { ...blank(d.domain, 'different-business', loc.id, stamp(ctx, 'get_backlinks_overview', ctx.company.domain), 'Backlinks'), domain: d.domain })
    }
  }
}

const order = (c: Cand): number => KIND_ORDER.indexOf(c.kind) * 10 - c.surfaces.length
export function buildOtherNames(d: Discovery, ctx: CollectContext, inputs: OtherNamesInputs = {}): OtherNamesSection | Unavailable {
  const rules = makeRules(ctx, d)
  const found = new Map<string, Cand>()
  d.doors.forEach(x => doorCands(ctx, rules, x, found))
  phoneCands(ctx, d, found)
  d.serps.filter(s => s.kind === 'brand' || s.kind === 'city').forEach(s => brandCands(ctx, rules, s, found))
  d.serps.filter(s => s.kind === 'address').forEach(s => closedCands(ctx, rules, s, found))
  aiCands(ctx, rules, inputs.aiAnswers ?? [], found)
  domainCands(ctx, rules, inputs.referringDomains ?? [], found)
  const hidden = found.size - MAX_ITEMS
  const packs = d.serps.filter(s => s.kind === 'city')
  const items: Item[] = [...found.values()].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)).slice(0, MAX_ITEMS).map(c => ({
    id: slug(c.name), name: c.name, kind: c.kind, locationId: c.locationId, surfaces: c.surfaces, address: c.address, phone: c.phone, reviews: c.reviews,
    listedAsClosed: c.closed, rankings: c.rankings.slice(0, 6), aiNamedBy: c.ai.slice(0, 4), ownership: 'unconfirmed', source: c.source,
    mapPackSearches: packs.filter(s => packTitles(s).some(t => key(t) === key(c.name))).map(s => s.keyword).slice(0, 6),
  }))
  const notes = [
    ...(inputs.notes ?? []),
    ...(inputs.referringDomains === null ? ['the backlink check did not return its list of referring domains, so no lookalike domain was searched for'] : []),
    ...(hidden > 0 ? [`${hidden} more possible ${hidden === 1 ? 'name was' : 'names were'} found and not shown`] : []),
  ].slice(0, 6)
  const checked = OtherNames.safeParse({ status: 'ok', brandSearch: `${ctx.company.name} ${ctx.locations[0]?.city ?? ''}`.trim().toLowerCase(), items, ...(notes.length ? { notes } : {}) })
  return checked.success ? checked.data : unavailable(`the other-names result failed the report schema: ${checked.error.issues[0]?.message ?? 'unknown'}`)
}

async function fetchDoors(ctx: CollectContext, failures: string[]): Promise<DoorSerp[]> {
  const keyword = ctx.treatments.find(t => t.perDoor)?.keyword
  const out: DoorSerp[] = []
  for (const l of keyword ? ctx.locations : []) {
    const res = await attempt(`${l.id} door search`, failures, () => ctx.session.callStructured('get_local_serp_results', { keyword, near: { latitude: l.latitude, longitude: l.longitude }, depth: 20 }))
    const rows = res ? parseLocalRows(res.structured) : null
    if (rows && isFailure(rows)) failures.push(`${l.id} door search: ${rows.reason}`)
    else if (rows) out.push({ locationId: l.id, keyword: keyword ?? '', rows })
  }
  return out
}

// One phone, one suite and one brand-name search per location, all desktop in the city.
export function serpMetas(ctx: CollectContext): SerpMeta[] {
  return ctx.locations.flatMap(l => {
    const m = (kind: SerpSet['kind'], keyword: string): SerpMeta => ({ locationId: l.id, kind, keyword, locationName: l.serpLocationName })
    return [
      ...(l.phone ? [m('phone', fmtPhone(l.phone) ?? l.phone)] : []),
      ...(l.address ? [m('address', streetLine(l.address, l.city))] : []),
      m('brand', `${ctx.company.name} ${l.city}`),
    ]
  })
}

const sameSearch = (m: SerpMeta, s: SerpSet): boolean => m.locationId === s.locationId && m.kind === s.kind && m.keyword === s.keyword

// One call can answer some rows and fail others (a provider error on a single query). Only the failed rows are asked again, once:
// the rows that answered are kept and not bought twice.
async function fetchSerpChunk(ctx: CollectContext, metas: SerpMeta[], failures: string[], retry = true): Promise<SerpSet[]> {
  const res = await attempt('web SERP', failures, () => ctx.session.callStructured('get_serp_results', {
    depth: 20, queries: metas.map(m => ({ keyword: m.keyword, locationName: m.locationName, device: 'desktop' })),
  }))
  const parsed = res ? parseSerpSets(res.structured, metas) : null
  if (!parsed) return []
  if (isFailure(parsed)) { failures.push(parsed.reason); return [] }
  const failed = metas.filter(m => !parsed.sets.some(s => sameSearch(m, s)))
  if (!retry || failed.length === 0 || failed.length === metas.length) { failures.push(...parsed.failures); return parsed.sets }
  const again = await fetchSerpChunk(ctx, failed, failures, false)
  return [...parsed.sets, ...again]
}

async function fetchProfiles(ctx: CollectContext, doors: DoorSerp[], serps: SerpSet[], failures: string[]): Promise<LocalRow[]> {
  const out: LocalRow[] = []
  const skipped = lookupCandidates(ctx, doors, serps).length - MAX_LOOKUPS
  if (skipped > 0) failures.push(`${skipped} phone-search ${skipped === 1 ? 'listing was' : 'listings were'} not looked up`)
  for (const { loc, title } of lookupTitles(ctx, doors, serps)) {
    const res = await attempt(`profile "${title}"`, failures, () => ctx.session.callStructured('get_business_profile', { businessName: title, near: { latitude: loc.latitude, longitude: loc.longitude, radiusKm: 2 } }))
    const row = res ? parseProfile(res.structured) : null
    if (row) out.push(row)
  }
  return out
}

export async function collectOtherNames(ctx: CollectContext, inputs: OtherNamesInputs = {}): Promise<OtherNamesSection | Unavailable> {
  const failures: string[] = []
  const doors = inputs.doorSerps ?? await fetchDoors(ctx, failures)
  // The tool refuses a blank location name, so a location without one gets no web search.
  const metas = serpMetas(ctx).filter(m => m.locationName.trim() !== '')
  for (const l of ctx.locations.filter(x => !x.serpLocationName.trim())) failures.push(`web searches for ${l.id} not run: it has no Google search location name`)
  const serps: SerpSet[] = []
  for (let i = 0; i < metas.length; i += MAX_QUERIES_PER_CALL) serps.push(...await fetchSerpChunk(ctx, metas.slice(i, i + MAX_QUERIES_PER_CALL), failures))
  if (!doors.length && !serps.length) return unavailable(`no search discovery succeeded: ${failures[0] ?? 'nothing to search'}`)
  const profiles = await fetchProfiles(ctx, doors, serps, failures)
  return buildOtherNames({ doors, serps: [...serps, ...(inputs.citySerps ?? [])], profiles }, ctx, { ...inputs, notes: [...(inputs.notes ?? []), ...failures] })
}
