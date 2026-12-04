import { z } from 'zod'
import { stamp } from './context'
import type { CollectContext } from './context'
import { Website } from '../types'
import type { Provenance } from '../types'
import type { SiteAudit } from '../types/website'
import { buildDefects, homepageOf, toLocationRefs, treatmentWordRange } from './website/assemble'
import { chromeOpener } from './website/browser'
import { fetchOpener } from './website/fetchOpener'
import { apifyFetchSite, apifyHttpRunner, apifyRenderedPage, APIFY_TIMEOUT_MS } from './website/apify'
import type { ActorRunner, HostedCrawl } from './website/apify'
import { needsRenderedRead, withRenderedHomepage } from './website/renderedFallback'
import type { RenderedRead } from './website/renderedRead'
import { crawlUrls, smallestGapMs } from './website/crawl'
import type { CrawlResult } from './website/crawl'
import { pickBookingLinks } from './website/defects/bookingLinks'
import type { SitemapEntry } from './website/defects/testPages'
import { discover } from './website/discover'
import { bodyText, makeGetter } from './website/http'
import type { Getter } from './website/http'
import { crawlAuditOf } from './website/crawlAudit'
import { factsFromResponse, pathOf } from './website/pageFacts'
import { isReadable } from './website/types'
import type { Defects, LinkOpener, LinkResult, PageFacts } from './website/types'

// The `website` section (Spec page 9): the whole sitemap fetched politely, six
// defect checks over the pages, and a real browser open of the booking links.
// Anything that stops the crawl is reported as `unavailable` with the honest
// reason; a host that cannot be read is never "clean".

export type WebsiteSection = z.infer<typeof Website>

export interface WebsiteOptions {
  // The company's own contact or booking URL (from its Google profile), opened with the booking links.
  contactUrl?: string | null
  // Per location id: the URL its Google profile links to, when known.
  locationUrls?: Record<string, string>
  cap?: number
  concurrency?: number
  budgetMs?: number
  get?: Getter
  // Replaces the DNS check (tests).
  isPublic?: (host: string) => Promise<boolean>
  // The OpenSEO audit read by the audit stage: recorded in sitemap.audit (it never feeds the six checks).
  audit?: SiteAudit
  // null: never open a browser (booking check is then "unchecked").
  openLinks?: LinkOpener | null
  // direct: our own crawl. apify: the hosted read only. auto: direct, then the hosted read on a refusal (Railway only).
  // Defaults to WEBSITE_FETCH.
  fetcher?: FetchMode
  // Defaults to APIFY_API_TOKEN. Empty: the hosted read is never attempted.
  apifyToken?: string
  // Replaces the Apify HTTP runner (tests).
  apifyRun?: ActorRunner
  // Wraps the runner in use (the call cache). Applied to the real runner and to apifyRun alike.
  wrapRun?: (run: ActorRunner) => ActorRunner
  // Adds a page 9 note to the run (the caveat that the site was read through Apify).
  note?: (text: string) => void
}

export type FetchMode = 'direct' | 'apify' | 'auto'
const FETCH_MODES = z.enum(['direct', 'apify', 'auto'])
const APIFY_MAX_PAGES = 60
const APIFY_MAX_USD = 1

// Chrome opens the links locally. On the server it would run unsandboxed on third-party pages, so production
// uses the plain-HTTP check unless BOOKING_CHECK=chrome says otherwise.
const defaultOpener = (): LinkOpener => (process.env.BOOKING_CHECK ?? (process.env.NODE_ENV === 'production' || process.env.RAILWAY_ENVIRONMENT ? 'fetch' : 'chrome')) === 'chrome' ? chromeOpener() : fetchOpener()

export const unavailable = (reason: string): WebsiteSection => ({ status: 'unavailable', reason })

const ENOUGH = 0.5

// One way the site was read: the crawl, the URLs it covered, and how that was judged.
interface SiteRead {
  crawl: CrawlResult
  urls: string[]
  urlsInSitemap: number
  // The site's crawl-delay (direct reads only): the hosted actor sets its own pace.
  delayMs: number | null
  via: 'direct' | 'apify'
  // Honest caveats about how complete the sitemap read was (a cut-off, unread or skipped sitemap).
  sitemapNotes: string[]
  renderedRead: RenderedRead
}
type ReadResult = { ok: true; read: SiteRead } | { ok: false; reason: string }

interface FetchConfig { mode: FetchMode; token: string; railway: boolean; maxPages: number; maxUsd: number }

const HOSTED_CAVEAT = (host: string): string => `Our own requests to ${host} were refused or could not connect, so its pages were read through Apify.`

async function openBooking(opener: LinkOpener | null, urls: string[]): Promise<{ results: LinkResult[] | null; unavailable: string | null }> {
  if (!opener || !urls.length) return { results: null, unavailable: opener ? null : 'No browser was provided to open the booking links.' }
  try {
    return { results: await opener(urls), unavailable: null }
  } catch (e) {
    return { results: null, unavailable: `The browser could not be started to open the booking links (${(e as Error).message.slice(0, 120)}).` }
  }
}

// Why a crawl stopped, short enough for the report's sentence "we read N of M pages: <reason>".
function stopWhy(s: NonNullable<CrawlResult['stopped']>): string {
  if (s.reason === 'run-stopped') return `the hosted read was cut short (${(s.detail ?? 'it did not finish').replace(/[.\s]+$/, '')})`
  const why = { 'bot-wall': 'a bot wall appeared', 'rate-limited': 'the server answered HTTP 429', 'host-silent': 'the host stopped answering', 'time-budget': 'the time budget ran out' }[s.reason]
  return s.reason === 'time-budget' ? why : `${why} at ${pathOf(s.url)}`
}

function stopReason(crawl: CrawlResult, fetched: number, total: number): string | null {
  if (!crawl.stopped) return null
  const tail = crawl.stopped.reason === 'run-stopped' ? '.' : '; we do not bypass walls or retry under another identity.'
  return `The crawl stopped after ${fetched} of ${total} pages because ${stopWhy(crawl.stopped)}${tail}`
}

// A read that failed outright (nothing readable, or most pages lost to a wall) is a refusal, not a clean result.
function crawlFailure(total: number, crawl: CrawlResult, readable: number): string | null {
  const stop = stopReason(crawl, readable, total)
  if (readable === 0) return stop ?? `${total === 1 ? 'The one sitemap page' : `The ${total} sitemap pages`} could not be fetched${crawl.failures[0] ? `: ${crawl.failures[0].reason}` : ''}.`
  return stop && readable < total * ENOUGH ? stop : null
}

// Every sitemap URL was behind a robots.txt rule: nothing was fetched, and that is the site's own choice.
function noPagesAllowed(host: string, total: number): string {
  return `The sitemap of ${host} lists ${total} page${total === 1 ? '' : 's'}, but its robots.txt does not let us fetch any of them, so no page was read.`
}

function sitemapNotes(d: Extract<Awaited<ReturnType<typeof discover>>, { ok: true }>): string[] {
  const notes: string[] = []
  if (d.truncatedSitemaps.length) notes.push(`${d.truncatedSitemaps.length === 1 ? 'A sitemap was' : `${d.truncatedSitemaps.length} sitemaps were`} larger than the 5 MB we read, so the count of sitemap pages is a floor.`)
  const missed = d.sitemapsFailed.length + d.sitemapsSkipped
  if (missed) notes.push(`${missed} sitemap${missed === 1 ? '' : 's'} listed by the site could not be read or were left unread, so the count of sitemap pages may be low.`)
  return notes
}

function entriesOf(urls: string[], pages: PageFacts[]): SitemapEntry[] {
  const byUrl = new Map(pages.map(p => [p.url, p]))
  return urls.map(u => { const p = byUrl.get(u) ?? null; return { path: pathOf(u), page: p && !p.redirected ? p : null } })
}

const positive = (raw: string | undefined, fallback: number): number | null => {
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : null
}

function fetchConfig(o: WebsiteOptions): { ok: true; cfg: FetchConfig } | { ok: false; reason: string } {
  const mode = FETCH_MODES.safeParse(o.fetcher ?? (process.env.WEBSITE_FETCH || 'auto'))
  const maxPages = positive(process.env.APIFY_MAX_PAGES, APIFY_MAX_PAGES)
  const maxUsd = positive(process.env.APIFY_MAX_USD, APIFY_MAX_USD)
  if (!mode.success) return { ok: false, reason: 'WEBSITE_FETCH must be direct, apify or auto.' }
  if (maxPages === null || maxUsd === null) return { ok: false, reason: 'APIFY_MAX_PAGES and APIFY_MAX_USD must be positive numbers.' }
  return { ok: true, cfg: { mode: mode.data, token: o.apifyToken ?? process.env.APIFY_API_TOKEN ?? '', railway: Boolean(process.env.RAILWAY_ENVIRONMENT), maxPages, maxUsd } }
}

async function readDirect(ctx: CollectContext, opts: WebsiteOptions, get: Getter): Promise<ReadResult> {
  const d = await discover(ctx.company.url, get, opts.cap, opts.isPublic ? { isPublic: opts.isPublic } : {})
  if (!d.ok) return { ok: false, reason: d.reason }
  if (!d.urls.length) return { ok: false, reason: noPagesAllowed(new URL(ctx.company.url).hostname, d.totalFound) }
  const extract = (f: Awaited<ReturnType<Getter>>): PageFacts => ({ ...factsFromResponse(f.url, f.finalUrl, f.httpStatus, f.contentType, bodyText(f)), ...(f.truncated ? { truncated: true } : {}) })
  const crawl = await crawlUrls(d.urls, get, extract, { delayMs: d.delayMs, concurrency: opts.concurrency ?? 2, budgetMs: opts.budgetMs ?? 12 * 60_000 })
  const failure = crawlFailure(d.urls.length, crawl, crawl.pages.filter(isReadable).length)
  if (failure) return { ok: false, reason: failure }
  // A direct crawl has no browser to re-read the homepage with, so a read that needs one is recorded as failed.
  const renderedRead: RenderedRead = needsRenderedRead(crawl.pages, toLocationRefs(ctx)) ? 'failed' : 'not-needed'
  return { ok: true, read: { crawl, urls: d.urls, urlsInSitemap: d.totalFound, delayMs: d.delayMs, via: 'direct', sitemapNotes: sitemapNotes(d), renderedRead } }
}

const RENDERED_NOTE = 'The homepage draws its text in the browser, so it was re-read with a browser to see the phone number.'

// The plain read is kept whenever the browser read fails: this step never fails the whole read.
async function renderHomepage(ctx: CollectContext, opts: WebsiteOptions, crawl: HostedCrawl, run: ActorRunner, cfg: FetchConfig): Promise<{ pages: PageFacts[]; renderedRead: RenderedRead }> {
  if (!needsRenderedRead(crawl.pages, toLocationRefs(ctx))) return { pages: crawl.pages, renderedRead: 'not-needed' }
  const homepage = `${new URL(ctx.company.url).origin}/`
  const r = await apifyRenderedPage(homepage, { run, maxUsd: cfg.maxUsd }).catch((): { ok: false; reason: string } => ({ ok: false, reason: 'the browser read threw' }))
  if (!r.ok) return { pages: crawl.pages, renderedRead: 'failed' }
  opts.note?.(RENDERED_NOTE)
  return { pages: withRenderedHomepage(crawl.pages, r.page), renderedRead: 'done' }
}

async function readHosted(ctx: CollectContext, opts: WebsiteOptions, cfg: FetchConfig): Promise<ReadResult> {
  if (!cfg.token) return { ok: false, reason: 'APIFY_API_TOKEN is not set, so the hosted read was not tried.' }
  const base = opts.apifyRun ?? apifyHttpRunner(cfg.token, { maxUsd: cfg.maxUsd, timeoutMs: APIFY_TIMEOUT_MS })
  const run = opts.wrapRun ? opts.wrapRun(base) : base
  const hosted = await apifyFetchSite(`${new URL(ctx.company.url).origin}/`, { run, maxPages: cfg.maxPages, maxUsd: cfg.maxUsd })
  if (!hosted.ok) return hosted
  const { crawl } = hosted
  const failure = crawlFailure(crawl.attempted, crawl, crawl.pages.filter(isReadable).length)
  if (failure) return { ok: false, reason: failure }
  const rendered = await renderHomepage(ctx, opts, crawl, run, cfg)
  return { ok: true, read: { crawl: { ...crawl, pages: rendered.pages }, urls: crawl.urlsRead, urlsInSitemap: crawl.urlsRead.length, delayMs: null, via: 'apify', sitemapNotes: [], renderedRead: rendered.renderedRead } }
}

// The defects read the same pages, so their source names the hosted read too.
function sourcedVia(d: Defects, query: string): Defects {
  const mark = <T extends { source: Provenance | null }>(x: T): T => (x.source?.tool === 'sitemap crawl' ? { ...x, source: { ...x.source, query } } : x)
  return {
    localPhone: mark(d.localPhone),
    duplicatePages: mark(d.duplicatePages),
    thinLocationPage: mark(d.thinLocationPage),
    missingSchema: mark(d.missingSchema),
    testPages: mark(d.testPages),
    brokenBooking: mark(d.brokenBooking),
  }
}

async function finish(ctx: CollectContext, opts: WebsiteOptions, siteHost: string, read: SiteRead): Promise<WebsiteSection> {
  const { crawl } = read
  const standalone = crawl.pages.filter(p => !p.redirected)
  const readable = crawl.pages.filter(isReadable).length
  const candidates = pickBookingLinks(standalone.filter(isReadable), opts.contactUrl ?? null)
  const opened = await openBooking(opts.openLinks === undefined ? defaultOpener() : opts.openLinks, candidates.map(c => c.url))
  const hosted = read.via === 'apify'
  const query = hosted ? `${siteHost} sitemap (via Apify)` : `${siteHost} sitemap`
  const { defects } = buildDefects({ ctx, pages: standalone, entries: entriesOf(read.urls, crawl.pages), booking: { candidates, ...opened }, siteHost, locationUrls: opts.locationUrls, renderedRead: read.renderedRead })
  const homepage = homepageOf(standalone)
  if (hosted) opts.note?.(HOSTED_CAVEAT(siteHost))
  read.sitemapNotes.forEach(n => opts.note?.(n))
  const gap = smallestGapMs(crawl.startTimes)
  const source = stamp(ctx, 'sitemap crawl', query)
  // When OpenSEO's audit crawler was blocked there is no audit; our own pages give the same kind of notices, marked as ours.
  const own = opts.audit ? null : crawlAuditOf(standalone, { siteUrl: ctx.company.url, auditedOn: source.at.slice(0, 10), source })
  const audit = opts.audit ?? (own ? { ...own, via: 'crawl' as const } : undefined)
  return Website.parse({
    status: 'ok',
    sitemap: {
      urlsInSitemap: read.urlsInSitemap,
      ...(hosted ? { sitemapSizeKnown: false } : {}),
      pagesFetched: readable,
      // Request starts were at least the crawl-delay apart (50 ms of timer slack allowed); the hosted actor sets its own pace.
      crawlDelayRespected: read.delayMs !== null && (gap === null || gap >= read.delayMs - 50),
      // A crawl that stopped (wall, 429, silent host, time budget) but read most pages: the page says "we read N of M".
      ...(crawl.stopped ? { stoppedEarly: { reason: stopWhy(crawl.stopped) } } : {}),
      treatmentPageWords: treatmentWordRange(standalone, ctx.treatments),
      ...(audit ? { audit } : {}),
      source,
    },
    defects: hosted ? sourcedVia(defects, query) : defects,
    ...(homepage ? { homepage } : {}),
  })
}

async function fromHosted(ctx: CollectContext, opts: WebsiteOptions, siteHost: string, cfg: FetchConfig): Promise<WebsiteSection> {
  const hosted = await readHosted(ctx, opts, cfg)
  return hosted.ok ? finish(ctx, opts, siteHost, hosted.read) : unavailable(hosted.reason)
}

const FALLBACK_BUDGET_MS = 3 * 60_000

async function hostedFirst(ctx: CollectContext, opts: WebsiteOptions, siteHost: string, cfg: FetchConfig): Promise<WebsiteSection> {
  const hosted = await readHosted(ctx, opts, cfg)
  if (hosted.ok) return finish(ctx, opts, siteHost, hosted.read)
  const direct = await readDirect(ctx, { ...opts, budgetMs: opts.budgetMs ?? FALLBACK_BUDGET_MS }, opts.get ?? makeGetter())
  if (direct.ok) return finish(ctx, opts, siteHost, direct.read)
  return unavailable(`${hosted.reason} A direct read was tried too: ${direct.reason}`)
}

export async function collectWebsite(ctx: CollectContext, opts: WebsiteOptions = {}): Promise<WebsiteSection> {
  const env = fetchConfig(opts)
  if (!env.ok) return unavailable(env.reason)
  const cfg = env.cfg
  const siteHost = new URL(ctx.company.url).hostname
  if (cfg.mode === 'apify') return fromHosted(ctx, opts, siteHost, cfg)
  // On Railway our own address is refused by many sites, so the hosted read goes first and the direct
  // crawl is only the fallback, on a short budget so a blocked host cannot hold the run.
  if (cfg.mode === 'auto' && cfg.railway && cfg.token) return hostedFirst(ctx, opts, siteHost, cfg)
  const direct = await readDirect(ctx, opts, opts.get ?? makeGetter())
  if (direct.ok) return finish(ctx, opts, siteHost, direct.read)
  // Only a refused or unreachable read falls back, and only on Railway where the hosted read is meant to run.
  if (cfg.mode !== 'auto' || !cfg.railway || !cfg.token) return unavailable(direct.reason)
  const hosted = await readHosted(ctx, opts, cfg)
  if (!hosted.ok) return unavailable(`${direct.reason} The hosted read was tried too: ${hosted.reason}`)
  return finish(ctx, opts, siteHost, hosted.read)
}
