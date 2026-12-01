import { hardFacts } from '../../pitch/hardFacts'
import { stateName } from '../../lib/usStates'
import type { Getter } from '../collect/website/http'
import { bodyText, makeGetter } from '../collect/website/http'
import { factsFromResponse } from '../collect/website/pageFacts'
import { actorInput, apifyHttpRunner, APIFY_TIMEOUT_MS, crawlFromItems, htmlFromItems } from '../collect/website/apify'
import type { ActorRunner } from '../collect/website/apify'
import { hintsFromPage } from './siteNames'
import type { SiteHints } from './siteNames'

// The business's name, city and contact read from its own homepage (one page), used when the form gave none.
// Never invented: a field the page does not state comes back null.

export interface SiteIdentity {
  name: string | null
  city: string | null
  region: string | null
  address: string | null
  phone: string | null
  hints: SiteHints
  source: 'direct' | 'apify'
}

export interface IdentityOptions {
  get?: Getter
  apifyRun?: ActorRunner
  wrapRun?: (run: ActorRunner) => ActorRunner
  apifyToken?: string
  railway?: boolean
}

interface HomePage { url: string; html: string; title: string }

const DIRECT_TIMEOUT_MS = 20_000
const APIFY_MAX_USD = 1
const GENERIC = /^(home|homepage|home page|welcome|official (site|website)|main page|index)$/i
const STOP = new Set(['and', 'the', 'inc', 'llc'])
const TITLE_SPLIT = /\s*[|¦–—]\s*|\s+-\s+/
// "Juan & Only Plumber" is the brand, "Plumber in Round Rock, TX" is not.
const CITY_STATE = /(?:^|,)\s*([A-Za-z][A-Za-z .'-]*?),?\s+([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?\s*$/

const letters = (s: string): string => s.toLowerCase().replace(/[^a-z]+/g, '')
const hostOf = (url: string): string => new URL(url).hostname.replace(/^www\./, '').toLowerCase()
const stemOf = (host: string): string => host.split('.')[0]
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// True when the name is just the domain typed in (juanandonlyplumber, juanandonlyplumber.com): such a name is a default, not a business name.
export function looksLikeDomain(name: string, siteUrl: string): boolean {
  const host = hostOf(siteUrl)
  return !/\s/.test(name.trim()) && [letters(host), letters(stemOf(host))].includes(letters(name))
}

function validName(s: string, host: string): boolean {
  const t = s.trim()
  if (t.length < 2 || t.length > 80 || !/[a-z]/i.test(t) || GENERIC.test(t)) return false
  // "Your X" is the template text of a placeholder JSON-LD name, not the business.
  if (/^your\s/i.test(t) || /^https?:/i.test(t) || /^www\./i.test(t) || /\.[a-z]{2,}(\/|$)/i.test(t)) return false
  // A single word equal to the domain is the domain, not the business; "Conway Electric" is fine.
  const l = letters(t)
  return /\s/.test(t) || (l !== letters(host) && l !== letters(stemOf(host)))
}

function tokensOf(s: string): string[] {
  return s.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 3 && !STOP.has(w))
}

function stripCity(seg: string, city: string | null): string {
  const s = seg.trim()
  if (!city) return s
  if (letters(s) === letters(city)) return ''
  return s.replace(new RegExp(`,?\\s+(?:in\\s+)?${escapeRe(city)}(?:,?\\s*[A-Za-z]{2})?$`, 'i'), '').trim()
}

// The segment that shares the most words with the domain is the brand ("Triangle Chiropractic - North Raleigh NC").
// A title (needShare) with no such segment gives nothing: its other segments are services or places.
export function bestSegment(text: string, host: string, city: string | null, needShare: boolean): string | null {
  const hostLetters = letters(host)
  let best: { name: string; score: number } | null = null
  for (const raw of text.split(TITLE_SPLIT)) {
    const name = stripCity(raw, city)
    if (!validName(name, host)) continue
    const score = tokensOf(name).filter(w => hostLetters.includes(w)).length
    if (!best || score > best.score) best = { name, score }
  }
  if (!best || (needShare && best.score === 0)) return null
  return best.name
}

function cityStateOf(line: string | undefined): { city: string; region: string } | null {
  const m = CITY_STATE.exec(line ?? '')
  return m ? { city: m[1].trim(), region: m[2] } : null
}

// Facts from one page. Name: JSON-LD, then og:site_name, then the title's brand. Address and phone come from hardFacts.
export function identityFromPage(page: HomePage): Omit<SiteIdentity, 'source'> {
  const host = hostOf(page.url)
  const facts = hardFacts([{ url: page.url, html: page.html }])
  const addr = facts.address?.value
  const parsed = addr && !addr.city ? cityStateOf(addr.line) : null
  const city = addr?.city ?? parsed?.city ?? null
  const region = addr?.region ?? parsed?.region ?? null
  const named = [facts.name?.value, facts.ogSiteName?.value].map(n => (n ? bestSegment(n, host, city, false) : null)).find((n): n is string => !!n)
  return {
    name: named ?? bestSegment(page.title, host, city, true),
    city,
    region: region ? stateName(region) : null,
    address: addr?.line ?? null,
    phone: facts.phone?.value ?? null,
    hints: hintsFromPage(page, facts),
  }
}

async function readDirect(home: string, get: Getter): Promise<HomePage | null> {
  const f = await get(home)
  if (f.failure || f.httpStatus === null || f.httpStatus >= 400) return null
  const html = bodyText(f)
  const facts = factsFromResponse(home, f.finalUrl, f.httpStatus, f.contentType, html)
  return facts.status === 'ok' || facts.status === 'needs-js' ? { url: home, html, title: facts.title } : null
}

// The hosted read of the homepage only. A bot wall or a failed run gives no page: nothing is worked around.
// The page must be readable like a direct read: a hosted 404 or error page is not the homepage.
async function readHosted(home: string, run: ActorRunner): Promise<HomePage | null> {
  const r = await run(actorInput(home, 1))
  if (!r.ok || r.usd > APIFY_MAX_USD) return null
  const page = htmlFromItems(r.items)
  const first = crawlFromItems(r.items).pages[0]
  const readable = first?.status === 'ok' || first?.status === 'needs-js'
  return page && first && readable ? { url: home, html: page.html, title: first.title } : null
}

async function tryRead<T>(read: () => Promise<T | null>): Promise<T | null> {
  try { return await read() } catch { return null }
}

// On Railway our address is often refused, so the hosted read goes first (when a token is set); the direct read is the fallback,
// and runs when the hosted read fails, finds no page or throws. A page that cannot be parsed gives no identity; the run then
// asks for the name and city instead.
export async function readSiteIdentity(siteUrl: string, opts: IdentityOptions = {}): Promise<SiteIdentity | null> {
  const home = `${new URL(siteUrl).origin}/`
  const railway = opts.railway ?? Boolean(process.env.RAILWAY_ENVIRONMENT)
  const token = opts.apifyToken ?? process.env.APIFY_API_TOKEN ?? ''
  if (railway && token) {
    const base = opts.apifyRun ?? apifyHttpRunner(token, { maxUsd: APIFY_MAX_USD, timeoutMs: APIFY_TIMEOUT_MS })
    const run = opts.wrapRun ? opts.wrapRun(base) : base
    const hosted = await tryRead(() => readHosted(home, run))
    const named = hosted && tryIdentity(hosted)
    if (named) return { ...named, source: 'apify' }
  }
  const direct = await tryRead(() => readDirect(home, opts.get ?? makeGetter(DIRECT_TIMEOUT_MS)))
  const identity = direct && tryIdentity(direct)
  return identity ? { ...identity, source: 'direct' } : null
}

function tryIdentity(page: HomePage): Omit<SiteIdentity, 'source'> | null {
  try { return identityFromPage(page) } catch { return null }
}
