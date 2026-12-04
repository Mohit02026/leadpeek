import { z } from 'zod'
import { stamp, type CollectContext, type ResolvedLocation } from './context'
import { Backlinks, Unavailable, type Provenance } from '../types'
import { plainReason } from './reason'
import { clientReason } from '../run/clientReason'
import { DEFAULT_VOCAB, coreWords, vocabOf, type NameVocab } from './tradeWords'

// Page 7 (backlinks) collector, and the name/domain similarity rules that page 5 reuses.
// One get_backlinks_overview call: scope "subdomains" (the Spec's numbers) and hideSpam true.
// The tool returns only the top 100 referring domains by link count, so a lookalike
// domain with a handful of links can be missed; that is a known limit, not a clean result.

type BacklinksSection = z.infer<typeof Backlinks>
const unavailable = (reason: string): Unavailable => ({ status: 'unavailable', reason })
export const isFailure = (x: object): x is Unavailable => 'status' in x && (x as { status: unknown }).status === 'unavailable'

const Summary = z.object({
  rank: z.number().min(0).max(100),
  backlinks: z.number().int().nonnegative(),
  referringDomains: z.number().int().nonnegative(),
})

// The rows are read one by one below, so one odd row cannot cost the whole overview.
const OverviewReply = z.object({
  overview: z.object({ overview: z.object({ summary: Summary }) }),
  referringDomains: z.object({ rows: z.unknown() }).partial().optional(),
})

export interface ReferringDomain { domain: string; links: number; rank: number | null; spam: number | null; since: number | null }
// domainsRead false: the list of referring domains is absent or unreadable while domains were counted, so "no lookalike" cannot be said.
export interface ParsedBacklinks { referringDomains: number; totalLinks: number; authorityScore: number; domains: ReferringDomain[]; domainsRead: boolean; droppedRows: number }
export interface NameRef { id: string | null; name: string }

// The spam score and rank arrive as numbers, sometimes as numeric strings; anything else is unknown, never zero.
const numberOf = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}

const yearOf = (s: unknown): number | null => {
  const y = Number(String(s ?? '').slice(0, 4))
  return Number.isInteger(y) && y >= 1990 && y <= 2100 ? y : null
}

function readRow(raw: unknown): ReferringDomain | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const links = numberOf(r.backlinks)
  if (typeof r.domain !== 'string' || !r.domain.trim() || links === null || !Number.isInteger(links) || links < 0) return null
  return { domain: r.domain.trim().toLowerCase(), links, rank: numberOf(r.rank), spam: numberOf(r.spamScore), since: yearOf(r.firstSeen) }
}

export function parseBacklinks(structured: unknown): ParsedBacklinks | Unavailable {
  const parsed = OverviewReply.safeParse(structured)
  if (!parsed.success) return unavailable('the backlinks overview came back in a shape we could not read')
  const { summary } = parsed.data.overview.overview
  const rawRows = parsed.data.referringDomains?.rows
  const list = Array.isArray(rawRows) ? rawRows : []
  const domains = list.flatMap(r => readRow(r) ?? [])
  // A list that is missing or empty while domains were counted was not read; only "none counted" makes an empty list a fact.
  const domainsRead = summary.referringDomains === 0 || domains.length > 0
  return { referringDomains: summary.referringDomains, totalLinks: summary.backlinks, authorityScore: summary.rank, domains, domainsRead, droppedRows: list.length - domains.length }
}

// An overview worth keeping between runs: readable, with its list, and not all zeros (a blank is bought again, since asking again may fill it).
export function overviewWorthKeeping(structured: unknown): boolean {
  const p = parseBacklinks(structured)
  return !isFailure(p) && p.domainsRead && (p.totalLinks > 0 || p.referringDomains > 0)
}

// ---- similarity rules (documented in research/seo-report/log.md, card R1.5) ----

// Words with no brand identity come from the business's own categories and services (tradeWords.ts), not a fixed list.
export const DICE_THRESHOLD = 0.7

export const tokens = (s: string): string[] =>
  s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)

export const placeTokens = (locations: ResolvedLocation[]): string[] =>
  locations.flatMap(l => [...tokens(l.city), ...tokens(l.region ?? '')])

// 'common' also drops words found in 3 or more names of one search; it is for matching text, never for deciding who is the client.
export const coreTokens = (name: string, places: string[], vocab: NameVocab = DEFAULT_VOCAB, drop: 'generic' | 'common' = 'generic'): string[] => {
  const skip = new Set(places)
  const generic = drop === 'common' ? vocab.isCommon : vocab.isGeneric
  return coreWords(name, { ...vocab, isGeneric: generic }).filter(t => !skip.has(t))
}

function bigrams(s: string): string[] {
  return Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2))
}

export function dice(a: string, b: string): number {
  const ba = bigrams(a)
  const bb = bigrams(b)
  if (!ba.length || !bb.length) return a === b ? 1 : 0
  const pool = new Map<string, number>()
  bb.forEach(g => pool.set(g, (pool.get(g) ?? 0) + 1))
  let hits = 0
  for (const g of ba) {
    const n = pool.get(g) ?? 0
    if (n > 0) { hits += 1; pool.set(g, n - 1) }
  }
  return (2 * hits) / (ba.length + bb.length)
}

const TWO_PART_SUFFIX = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac'])

// Compact name labels of a host, public suffix removed, so "cutehairlengths.blogspot.com"
// offers both "cutehairlengths" and "blogspot".
export function domainLabels(host: string): string[] {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.')
  const last = parts[parts.length - 1] ?? ''
  const two = parts.length > 2 && last.length === 2 && TWO_PART_SUFFIX.has(parts[parts.length - 2] ?? '')
  return parts.slice(0, Math.max(1, parts.length - (two ? 2 : 1))).filter(p => p !== 'www' && p !== 'm').map(p => p.replace(/[^a-z0-9]/g, ''))
}

function stripWords(label: string, words: string[]): string {
  return [...words].sort((a, b) => b.length - a.length).reduce((s, w) => (w ? s.split(w).join('') : s), label)
}

// A name resembles a domain label when (1) the label contains the whole compact name,
// (2) after dropping generic and place words the label equals the name's core, or is a
// prefix of it at least 6 characters long ("newlook" in "newlookhouston"), or (3) the
// bigram Dice score between label and compact name is at least DICE_THRESHOLD.
export function labelResembles(label: string, name: string, places: string[], vocab: NameVocab = DEFAULT_VOCAB): boolean {
  const full = tokens(name).join('')
  const core = coreTokens(name, places, vocab, 'common').join('')
  if (label.length < 4 || !full) return false
  if (full.length >= 6 && label.includes(full)) return true
  const residual = stripWords(label, [...vocab.longWords(), ...places])
  if (core && residual.length >= 4 && (residual === core || (residual.length >= 6 && core.startsWith(residual)))) return true
  return dice(label, full) >= DICE_THRESHOLD
}

export const domainResembles = (host: string, name: string, places: string[], vocab: NameVocab = DEFAULT_VOCAB): boolean =>
  domainLabels(host).some(l => labelResembles(l, name, places, vocab))

export const bare = (d: string): string => d.toLowerCase().replace(/^www\./, '')
export const isOwnHost = (host: string, own: string): boolean => bare(host) === own || bare(host).endsWith(`.${own}`)

export interface LookalikeHit { domain: ReferringDomain; itemId: string | null }

// The referring domain with the most links that resembles the brand or another known name.
export function findLookalike(domains: ReferringDomain[], names: NameRef[], own: string, places: string[], vocab: NameVocab = DEFAULT_VOCAB): LookalikeHit | null {
  let best: LookalikeHit | null = null
  // Names that belong to a known other-name item come first so itemId links to it.
  const ordered = [...names].sort((a, b) => Number(b.id !== null) - Number(a.id !== null))
  for (const d of domains) {
    if (isOwnHost(d.domain, own)) continue
    const ref = ordered.find(n => domainResembles(d.domain, n.name, places, vocab))
    if (ref && (!best || d.links > best.domain.links)) best = { domain: d, itemId: ref.id }
  }
  return best
}

// ---- text rules shared with the other-names collector (files are capped, so they live here) ----

export const key = (s: string): string => tokens(s).join(' ')
export const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
export const digits = (s: string | null): string => (s ?? '').replace(/\D/g, '').slice(-10)

export function fmtPhone(s: string | null): string | null {
  const d = digits(s)
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : s
}

const ABBR: Record<string, string> = { boulevard: 'blvd', street: 'st', avenue: 'ave', road: 'rd', lane: 'ln', drive: 'dr', parkway: 'pkwy', highway: 'hwy' }
const SUITE = /(?:#|\bste\.?|\bsuite|\bunit)\s*([a-z0-9-]+)/i
export const suiteOf = (a: string): string | null => SUITE.exec(a)?.[1]?.toLowerCase() ?? null
export const normAddr = (s: string): string =>
  s.toLowerCase().replace(new RegExp(SUITE.source, 'gi'), ' ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).map(w => ABBR[w] ?? w).join(' ')
export const streetKey = (a: string): string => normAddr(a.split(',')[0] ?? '')

export const validRank = (n: number | null): n is number => n !== null && n >= 1 && n <= 200
export const street = (a: string | null): string | null => a?.split(',')[0]?.trim() ?? null
// "7153 Colleyville Blvd Ste 102, Colleyville, TX 76034" -> "7153 Colleyville Blvd Ste 102"
export function streetLine(address: string, city: string): string {
  const parts = address.split(',').map(p => p.trim()).filter(Boolean)
  const at = parts.findIndex(p => p.toLowerCase() === city.toLowerCase())
  return (at > 0 ? parts.slice(0, at) : parts.slice(0, 2)).join(' ')
}
export const union = (a: string[], b: string[]): string[] => [...new Set([...a, ...b])]
const errMsg = (e: unknown): string => clientReason(plainReason(e))

// Runs one tool call; a throw becomes a recorded failure and null, never a made-up result.
export async function attempt<T>(label: string, failures: string[], fn: () => Promise<T>): Promise<T | null> {
  try { return await fn() } catch (e) { failures.push(`${label}: ${errMsg(e)}`); return null }
}

const HOSTS: Record<string, string> = { 'yelp.com': 'Yelp', 'mapquest.com': 'MapQuest', 'bbb.org': 'BBB', 'yellowpages.com': 'Yellow Pages' }
export const hostName = (d: string | null): string => (d ? HOSTS[d.replace(/^(www|m)\./, '')] ?? d : 'Google results')

// A sentence that runs on into a name ("Newtown Termite & Pest Control. It has ...") ends the name there.
// Abbreviations that end in a dot ("Inc.", "Co.") do not end a sentence, so those names stay whole.
const ABBREVIATION = /\b(inc|co|corp|ltd|llc|st|dr|mr|mrs|ms|jr|sr)$/i
export function cutSentence(name: string): string {
  for (const m of name.matchAll(/[.!?](?=\s+[A-Z0-9])/g)) {
    const before = name.slice(0, m.index ?? 0)
    if (!ABBREVIATION.test(before)) return before.trim()
  }
  return name.trim()
}

// "Clear Image Laser Studio - CLOSED - 7153 ..." -> "Clear Image Laser Studio"
export function cleanName(title: string): string {
  const head = cutSentence(title.split(/\s[-–|·]\s|:\s/)[0] ?? title).replace(/\bclosed\b/gi, '').trim()
  return /[a-z]/.test(head) ? head : head.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase())
}

// Permanent-closure wording only. "Closed . Opens 9 AM" and "Closed until Thu" are today's hours.
const PERMANENT = /permanently closed|closed permanently|\bclosed down\b/i
const CLOSED_TITLE = /(^|[\s,(–-])CLOSED($|[\s,)–-])|\s[–-]\s*[Cc]losed\b(?!\s*[·•⋅])/
export const saysClosed = (title: string, desc: string): boolean => PERMANENT.test(`${title} ${desc}`) || CLOSED_TITLE.test(title)

// Names in an answer that begin with the brand's first word, as a run of capitalised words.
const STOP = new Set(['Rated', 'Offers', 'Is', 'Has', 'Located', 'Known', 'Provides', 'Specializes', 'Features', 'Highlights'])
export function namesInAnswer(text: string, brandFirst: string): string[] {
  // Only the first word is case-insensitive; the words after it must be capitalised.
  const first = brandFirst.split('').map(c => `[${c.toUpperCase()}${c.toLowerCase()}]`).join('')
  const re = new RegExp(`\\b${first}(?:[ \\t]+(?:&[ \\t]+)?[A-Z][\\w'’&.]*){0,4}`, 'g')
  return [...text.replace(/[*_`#]/g, '').matchAll(re)].map(m => {
    const words = m[0].split(/\s+/)
    const stop = words.findIndex((w, i) => i > 0 && STOP.has(w))
    return cutSentence((stop > 0 ? words.slice(0, stop) : words).join(' ')).replace(/[.'’&]+$/, '')
  })
}

// ---- directories ----

// A directory is (1) a domain whose label is one of these known review and listing platforms, or (2) a
// listing/aggregator name: the label is a descriptive word plus "reviews", "directory", "listings" or
// "compass" (medicalspareviews, thecliniccompass). Keyword-stuffed local names ("...nearby"), ranking lists
// ("threebestrated"), and names that start with the client's own brand word (glowupfinder, glowcompass:
// brand lookalikes, judged by the lookalike rules, not directories) are not directories.
const KNOWN_DIRECTORIES = new Set(['yelp', 'yellowpages', 'superpages', 'bbb', 'mapquest', 'healthgrades', 'realself', 'zocdoc', 'birdeye', 'tripadvisor', 'angi', 'homeadvisor', 'thumbtack', 'manta'])
const LISTING_NAME = /^.{4,}(reviews|directory|listings|compass)$/
const MAX_SPAM = 10

function isDirectoryLabel(label: string, brand: string[]): boolean {
  if (KNOWN_DIRECTORIES.has(label)) return true
  return LISTING_NAME.test(label) && !brand.some(b => b.length >= 3 && label.startsWith(b))
}

// brand: the client's brand words (first core word of the company name), never read as a directory prefix.
// A pattern-matched name needs a known low spam score; a national directory on the known list does not.
const isClean = (d: ReferringDomain, brand: string[]): boolean => {
  const labels = domainLabels(d.domain)
  if (labels.some(l => KNOWN_DIRECTORIES.has(l))) return true
  return d.spam !== null && d.spam <= MAX_SPAM && labels.some(l => isDirectoryLabel(l, brand))
}

export function classifyDirectories(domains: ReferringDomain[], own: string, brand: string[] = []): string[] {
  return domains
    .filter(d => !isOwnHost(d.domain, own) && (d.spam === null || d.spam <= MAX_SPAM) && isClean(d, brand))
    .sort((a, b) => b.links - a.links)
    .slice(0, 20)
    .map(d => d.domain)
}

// ---- section ----

// The registrable domain of a host: "book.glowmedspa.com" -> "glowmedspa.com". A subdomain target must not make its own apex a lookalike.
export function apexOf(host: string): string {
  const parts = bare(host).split('.')
  const last = parts[parts.length - 1] ?? ''
  const two = parts.length > 2 && last.length === 2 && TWO_PART_SUFFIX.has(parts[parts.length - 2] ?? '')
  return parts.slice(-(two ? 3 : 2)).join('.')
}

const HIDE_SPAM = true

// The summary numbers are kept even when the list of referring domains did not come back. listRead false tells every reader that
// the empty lookalike and directories are "not searched", not "none found" (an unread list has no rows, so both fall out empty).
export function buildBacklinks(parsed: ParsedBacklinks, source: Provenance, names: NameRef[], ctx: CollectContext): BacklinksSection | Unavailable {
  const places = placeTokens(ctx.locations)
  const own = apexOf(ctx.company.domain)
  const vocab = vocabOf(ctx)
  const hit = findLookalike(parsed.domains, names, own, places, vocab)
  const section: BacklinksSection = {
    status: 'ok',
    overview: { referringDomains: parsed.referringDomains, totalLinks: parsed.totalLinks, authorityScore: parsed.authorityScore, spamFiltered: HIDE_SPAM, source },
    listRead: parsed.domainsRead,
    lookalikeDomain: hit ? { domain: hit.domain.domain, links: hit.domain.links, since: hit.domain.since, itemId: hit.itemId, source } : null,
    directories: { domains: classifyDirectories(parsed.domains, own, coreTokens(ctx.company.name, places, vocab).slice(0, 1)), source },
  }
  const checked = Backlinks.safeParse(section)
  return checked.success ? checked.data : unavailable(`the backlinks result failed the report schema: ${checked.error.issues[0]?.message ?? 'unknown'}`)
}

export interface FetchedBacklinks { parsed: ParsedBacklinks; source: Provenance }

// Split from collectBacklinks so the orchestrator can hand the referring domains to the
// otherNames collector and then build this section with the other names it found.
export async function fetchBacklinks(ctx: CollectContext): Promise<FetchedBacklinks | Unavailable> {
  const tool = 'get_backlinks_overview'
  try {
    const res = await ctx.session.callStructured(tool, { target: ctx.company.domain, scope: 'subdomains', hideSpam: HIDE_SPAM })
    const parsed = parseBacklinks(res.structured)
    return isFailure(parsed) ? parsed : { parsed, source: stamp(ctx, tool, ctx.company.domain) }
  } catch (e) {
    return unavailable(`the backlinks overview call failed: ${plainReason(e)}`)
  }
}

// The client's domain label counts as a brand name too: "nepapestcontrol.com" resembles "newtownpestcontrol" even when the business name is longer.
export const ownDomainLabel = (domain: string): string => apexOf(domain).split('.')[0] ?? ''

export const brandNames = (ctx: CollectContext): NameRef[] =>
  [{ id: null, name: ctx.company.name }, { id: null, name: ownDomainLabel(ctx.company.domain) }, ...ctx.locations.map(l => ({ id: null, name: l.profileTitle }))]

export async function collectBacklinks(ctx: CollectContext, opts: { otherNames?: NameRef[] } = {}): Promise<BacklinksSection | Unavailable> {
  const fetched = await fetchBacklinks(ctx)
  if (isFailure(fetched)) return fetched
  return buildBacklinks(fetched.parsed, fetched.source, [...brandNames(ctx), ...(opts.otherNames ?? [])], ctx)
}
