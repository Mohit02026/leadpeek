import { z } from 'zod'
import { isChallenge } from '../../../pitch/fetch/classify'
import type { CrawlResult } from './crawl'
import { cleanMetaDescription, factsFromResponse } from './pageFacts'
import { isReadable } from './types'
import type { PageFacts } from './types'

// The hosted read for a site our own server cannot reach (its IP is refused). The
// Apify actor runs as a plain cheerio crawler on Apify's default proxies: no stealth,
// no residential proxies, no browser. A bot wall is reported, never worked around.

const API = 'https://api.apify.com/v2'
export const ACTOR_PATH = 'acts/apify~website-content-crawler'
export const APIFY_TIMEOUT_MS = 300_000
const CALL_MS = 90_000
// The start call waits for the run to finish (waitForFinish), so its own limit has to be longer than that wait.
const START_CALL_MS = 180_000
const TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'])
// Each accepted page is parsed in full (cleaning, regexes, hashing), so the count is bounded here, not left to the actor.
// Matches the default page limit (APIFY_MAX_PAGES) the run is started with.
export const MAX_ACCEPTED_PAGES = 60
// Real pages run to about 300 KB of HTML; a page is cut before any parsing so one huge page cannot stall the read.
export const MAX_PAGE_CHARS = 1_000_000

export interface ActorInput {
  startUrls: Array<{ url: string }>
  useSitemaps: boolean
  respectRobotsTxtFile: boolean
  maxCrawlPages: number
  maxCrawlDepth: number
  crawlerType: 'cheerio' | 'playwright:adaptive'
  saveHtml: boolean
  htmlTransformer: 'none'
  removeElementsCssSelector: string
  saveMarkdown: boolean
  removeCookieWarnings: boolean
}

// `stoppedEarly`: the run was cut short (cost cap, time limit, aborted, timed out); `items` are the pages it had read by then.
export type ActorRunResult = { ok: true; items: unknown[]; usd: number; stoppedEarly?: string } | { ok: false; reason: string }
// `signal` is the report run's stop signal: once it fires no run is started and a run in progress is aborted on Apify.
export interface RunControl { signal?: AbortSignal }
export type ActorRunner = (input: ActorInput, ctl?: RunControl) => Promise<ActorRunResult>

const Item = z.object({
  url: z.string().min(1),
  html: z.string().nullish(),
  text: z.string().nullish(),
  crawl: z.object({
    loadedUrl: z.string().nullish(),
    httpStatusCode: z.number().nullish(),
    contentType: z.string().nullish(),
  }).nullish(),
  metadata: z.object({
    title: z.string().nullish(),
    description: z.string().nullish(),
    jsonLd: z.array(z.unknown()).nullish(),
  }).nullish(),
})
type Item = z.infer<typeof Item>

const RunEnvelope = z.object({
  data: z.object({
    id: z.string().min(1),
    status: z.string(),
    defaultDatasetId: z.string().min(1),
    usageTotalUsd: z.number().nullish(),
  }),
})
type Run = z.infer<typeof RunEnvelope>['data']

export function actorInput(startUrl: string, maxPages: number): ActorInput {
  return {
    startUrls: [{ url: startUrl }],
    // Sitemap-driven discovery (proven on numaspa.com). The actor gives its sitemap lookup 30 seconds and then carries on without it
    // (seen on ampaesthetics.com, a 122-page site): depth 1 keeps the read to the home page plus the pages it links to, so a missed
    // sitemap does not leave a one-page read. maxCrawlPages and the cost cap bound it either way.
    useSitemaps: true,
    respectRobotsTxtFile: true,
    maxCrawlPages: maxPages,
    maxCrawlDepth: 1,
    crawlerType: 'cheerio',
    saveHtml: true,
    htmlTransformer: 'none',
    removeElementsCssSelector: 'script, style, noscript',
    saveMarkdown: false,
    removeCookieWarnings: false,
  }
}

// One page, run in a browser: the text a script draws in the page only shows up once it has run. Cheerio reads raw HTML and misses it.
export function renderedActorInput(startUrl: string): ActorInput {
  return {
    startUrls: [{ url: startUrl }],
    useSitemaps: false,
    respectRobotsTxtFile: true,
    maxCrawlPages: 1,
    maxCrawlDepth: 0,
    crawlerType: 'playwright:adaptive',
    saveHtml: true,
    htmlTransformer: 'none',
    removeElementsCssSelector: 'script, style, noscript',
    saveMarkdown: false,
    removeCookieWarnings: false,
  }
}

const scriptFor = (entry: unknown): string => `<script type="application/ld+json">${JSON.stringify(entry).replace(/</g, '\\u003c')}</script>`

// The actor strips scripts from `html` but keeps JSON-LD in metadata: it goes back before </body>
// so the same schema reader the direct crawl uses sees it.
function bodyWithJsonLd(html: string, jsonLd: unknown[]): string {
  const scripts = jsonLd.map(scriptFor).join('')
  const at = html.search(/<\/body>/i)
  return at < 0 ? html + scripts : html.slice(0, at) + scripts + html.slice(at)
}

// Cut before any parsing: the work on a page grows with its length.
const bounded = (item: Item): Item => ({ ...item, html: item.html?.slice(0, MAX_PAGE_CHARS), text: item.text?.slice(0, MAX_PAGE_CHARS) })

// The first item of a single-page read as raw HTML, JSON-LD put back; null when the actor returned no HTML.
export function htmlFromItems(items: unknown[]): { url: string; html: string } | null {
  const parsed = Item.safeParse(items[0])
  if (!parsed.success || !parsed.data.html) return null
  const item = bounded(parsed.data)
  return { url: item.crawl?.loadedUrl ?? item.url, html: bodyWithJsonLd(item.html ?? '', item.metadata?.jsonLd ?? []) }
}

// The actor's own description wins over one read from the HTML; both only count on a readable page, as headings do.
export function factsFromItem(item: Item): PageFacts {
  const html = bodyWithJsonLd(item.html ?? '', item.metadata?.jsonLd ?? [])
  const facts = factsFromResponse(item.url, item.crawl?.loadedUrl ?? item.url, item.crawl?.httpStatusCode ?? null, item.crawl?.contentType ?? '', html)
  const metaDescription = cleanMetaDescription(item.metadata?.description) ?? facts.metaDescription
  return metaDescription && isReadable(facts) ? { ...facts, metaDescription } : facts
}

// The same challenge test the direct crawl runs on its responses; a wall is never read as content.
const isWall = (item: Item): boolean => isChallenge({
  html: item.html ?? '',
  httpStatus: item.crawl?.httpStatusCode ?? null,
  title: item.metadata?.title ?? '',
  textChars: (item.text ?? '').length,
})

export type HostedCrawl = CrawlResult & { urlsRead: string[] }

// Items in the order the actor returned them, the first `maxPages` only. A wall or a 429 ends the read, as it does for our own crawl.
export function crawlFromItems(items: unknown[], maxPages = MAX_ACCEPTED_PAGES): HostedCrawl {
  const accepted = items.slice(0, maxPages)
  const out: HostedCrawl = { pages: [], startTimes: [], stopped: null, failures: [], attempted: accepted.length, urlsRead: [] }
  for (const raw of accepted) {
    const parsed = Item.safeParse(raw)
    if (!parsed.success) { out.failures.push({ url: '', reason: 'the actor returned an item without a URL' }); continue }
    const item = bounded(parsed.data)
    const status = item.crawl?.httpStatusCode ?? null
    if (status === null) { out.failures.push({ url: item.url, reason: 'the actor recorded no HTTP response' }); continue }
    const facts = factsFromItem(item)
    if (isWall(item) || facts.status === 'blocked') { out.stopped = { reason: 'bot-wall', url: item.url }; break }
    if (status === 429) { out.stopped = { reason: 'rate-limited', url: item.url }; break }
    out.pages.push(facts)
    out.urlsRead.push(item.url)
  }
  return out
}

// The HTTP layer, injectable so the run logic can be tested without Apify.
export type ApifyCall = (method: 'GET' | 'POST', url: string, body?: unknown, timeoutMs?: number) => Promise<unknown>

export function httpCall(token: string, fetchImpl: typeof fetch = fetch): ApifyCall {
  return async (method, url, body, timeoutMs = CALL_MS) => {
    const res = await fetchImpl(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) throw new Error(`Apify answered HTTP ${res.status}`)
    return res.json()
  }
}

export interface RunLimits { maxUsd: number; timeoutMs: number; pauseMs?: number }

const pause = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

// One retry for a request that only reads: a dropped poll or dataset read must not lose a run that is already paid for.
async function readTwice<T>(read: () => Promise<T>, pauseMs: number): Promise<T> {
  try { return await read() } catch { await pause(pauseMs); return read() }
}

const ABORT_CALL_MS = 15_000
const STOP_MSG = 'the report run reached its time limit and the Apify crawl was stopped'
const NOT_STARTED = 'the report run had reached its time limit, so no Apify crawl was started and none was stopped'
const ABORT_FAILED = ' The request to abort it failed, so the crawl may still be running on Apify.'

// A run still going past the time limit, the cost cap or the report's stop signal is aborted. The abort never throws:
// it answers whether Apify took it, so the caller can say so when it did not.
async function abort(call: ApifyCall, runId: string): Promise<boolean> {
  try { await call('POST', `${API}/actor-runs/${runId}/abort`, undefined, ABORT_CALL_MS); return true } catch { return false }
}

const pollRun = async (call: ApifyCall, id: string): Promise<Run> => RunEnvelope.parse(await call('GET', `${API}/actor-runs/${id}?waitForFinish=60`)).data

// Resolves 'stop' when the signal fires; `off` removes the listener when the run is done with it.
interface StopWatch { fired: Promise<'stop'>; off: () => void }
function watchStop(signal: AbortSignal | undefined): StopWatch {
  if (!signal) return { fired: new Promise<'stop'>(() => undefined), off: () => undefined }
  if (signal.aborted) return { fired: Promise.resolve('stop'), off: () => undefined }
  let on: () => void = () => undefined
  const fired = new Promise<'stop'>(resolve => { on = () => resolve('stop'); signal.addEventListener('abort', on, { once: true }) })
  return { fired, off: () => signal.removeEventListener('abort', on) }
}

// A request that may still fail after the stop signal won the race must not become an unhandled rejection.
const quiet = <T>(p: Promise<T>): Promise<T> => { p.catch(() => undefined); return p }

// `live.run` always holds the newest state read, so a poll that throws still leaves the run id to abort.
async function settle(call: ApifyCall, live: { run: Run }, o: RunLimits, deadline: number, stop: StopWatch): Promise<string | null> {
  while (!TERMINAL.has(live.run.status)) {
    const overCost = (live.run.usageTotalUsd ?? 0) > o.maxUsd
    if (overCost || Date.now() > deadline) return overCost ? `the run passed the ${o.maxUsd} USD cost cap and was stopped` : 'the run passed the time limit and was stopped'
    const next = await Promise.race([quiet(readTwice(() => pollRun(call, live.run.id), o.pauseMs ?? 2000)), stop.fired])
    if (next === 'stop') return STOP_MSG
    live.run = next
  }
  return null
}

// The start call waits for the run to finish, so the signal can fire while it is still open: the run may already exist on Apify
// then, and its id only arrives with the answer. That late answer is aborted here; the caller gets null (nothing was read).
async function startRun(call: ApifyCall, input: ActorInput, o: RunLimits, stop: StopWatch): Promise<Run | null> {
  const start = quiet(call('POST', `${API}/${ACTOR_PATH}/runs?waitForFinish=150&timeout=${Math.ceil(o.timeoutMs / 1000)}`, input, START_CALL_MS).then(r => RunEnvelope.parse(r).data))
  const first = await Promise.race([start, stop.fired])
  if (first !== 'stop') return first
  void start.then(r => abort(call, r.id), () => undefined)
  return null
}

// Why the run did not simply finish, or null when it succeeded within the cap.
function haltReason(run: Run, stop: string | null, maxUsd: number): string | null {
  if (stop) return stop
  if (run.status !== 'SUCCEEDED') return `the run ended as ${run.status}`
  const usd = run.usageTotalUsd ?? 0
  return usd > maxUsd ? `the run cost ${usd.toFixed(3)} USD, above the ${maxUsd} USD cap` : null
}

async function readItems(call: ApifyCall, datasetId: string, pauseMs: number): Promise<unknown[] | null> {
  const items = await readTwice(() => call('GET', `${API}/datasets/${datasetId}/items?format=json`), pauseMs)
  return Array.isArray(items) ? items : null
}

// Whatever ended the run, the pages it had already read are paid for, so they are read and returned flagged
// `stoppedEarly`. A run left going is aborted here, whether it was stopped, timed out or a poll failed.
export async function runAndRead(call: ApifyCall, input: ActorInput, o: RunLimits, signal?: AbortSignal): Promise<ActorRunResult> {
  if (signal?.aborted) return { ok: false, reason: NOT_STARTED }
  const deadline = Date.now() + o.timeoutMs
  const watch = watchStop(signal)
  try {
    const start = await startRun(call, input, o, watch)
    return start ? await finishRun(call, start, o, deadline, watch) : { ok: false, reason: NOT_STARTED }
  } finally { watch.off() }
}

async function finishRun(call: ApifyCall, start: Run, o: RunLimits, deadline: number, watch: StopWatch): Promise<ActorRunResult> {
  const live = { run: start }
  let stop: string | null = null
  let failed: unknown = null
  let abortFailed = false
  try {
    stop = await settle(call, live, o, deadline, watch)
  } catch (e) {
    failed = e
  } finally {
    if (!TERMINAL.has(live.run.status)) abortFailed = !(await abort(call, live.run.id))
  }
  const why = failed ? `the Apify request failed (${(failed instanceof Error ? failed.message : 'unknown error').slice(0, 120)}) and the run was stopped` : haltReason(live.run, stop, o.maxUsd)
  const reason = why && abortFailed ? `${why}.${ABORT_FAILED}` : why
  const usd = live.run.usageTotalUsd ?? 0
  const items = await readItems(call, start.defaultDatasetId, o.pauseMs ?? 2000).catch(() => null)
  if (!items) return { ok: false, reason: reason ?? 'the dataset was not a list of items' }
  if (!reason) return { ok: true, items, usd }
  return items.length ? { ok: true, items, usd, stoppedEarly: reason } : { ok: false, reason }
}

// The real runner. The token lives only in this closure and in the Authorization header.
export function apifyHttpRunner(token: string, o: RunLimits, fetchImpl: typeof fetch = fetch): ActorRunner {
  const call = httpCall(token, fetchImpl)
  return async (input, ctl) => {
    try {
      return await runAndRead(call, input, o, ctl?.signal)
    } catch (e) {
      return { ok: false, reason: `the Apify request failed (${(e instanceof Error ? e.message : 'unknown error').slice(0, 120)})` }
    }
  }
}

export interface HostedOpts { run: ActorRunner; maxPages: number; maxUsd: number }
export type HostedRead = { ok: true; crawl: HostedCrawl; usd: number } | { ok: false; reason: string }

export async function apifyFetchSite(startUrl: string, o: HostedOpts): Promise<HostedRead> {
  const host = new URL(startUrl).hostname
  const r = await o.run(actorInput(startUrl, o.maxPages))
  if (!r.ok) return { ok: false, reason: `The Apify read of ${host} failed: ${r.reason}.` }
  // A run that was stopped has already spent its money: the pages it read are kept, whatever it cost.
  if (r.usd > o.maxUsd && !r.stoppedEarly) return { ok: false, reason: `The Apify read of ${host} cost ${r.usd.toFixed(3)} USD, above the ${o.maxUsd} USD cap.` }
  if (!r.items.length) return { ok: false, reason: `Apify returned no pages for ${host}.` }
  if (r.items.length > o.maxPages) console.warn(`[apify] ${host}: kept the first ${o.maxPages} of ${r.items.length} pages`)
  const crawl = crawlFromItems(r.items, o.maxPages)
  if (r.stoppedEarly) crawl.stopped ??= { reason: 'run-stopped', url: startUrl, detail: r.stoppedEarly }
  return { ok: true, crawl, usd: r.usd }
}

export type RenderedRead = { ok: true; page: PageFacts; usd: number } | { ok: false; reason: string }

// One page read in a browser, for a site whose text only appears once its scripts have run. A wall is reported, never read.
export async function apifyRenderedPage(startUrl: string, o: { run: ActorRunner; maxUsd: number }): Promise<RenderedRead> {
  let host: string
  try { host = new URL(startUrl).hostname } catch { return { ok: false, reason: 'The browser read was given an invalid URL.' } }
  const r = await o.run(renderedActorInput(startUrl))
  if (!r.ok) return { ok: false, reason: `The browser read of ${host} failed: ${r.reason}.` }
  if (r.usd > o.maxUsd && !r.stoppedEarly) return { ok: false, reason: `The browser read of ${host} cost ${r.usd.toFixed(3)} USD, above the ${o.maxUsd} USD cap.` }
  const parsed = Item.safeParse(r.items[0])
  if (!parsed.success || !parsed.data.html) return { ok: false, reason: `The browser read of ${host} returned no page.` }
  const item = bounded(parsed.data)
  if (isWall(item)) return { ok: false, reason: 'a bot wall appeared' }
  return { ok: true, page: factsFromItem(item), usd: r.usd }
}

// A read worth keeping in the call cache: it ran to the end, no wall or 429 appeared, and at least one item names a page.
export function isKeepable(r: ActorRunResult): boolean {
  if (!r.ok || r.stoppedEarly || !r.items.length) return false
  const crawl = crawlFromItems(r.items)
  return crawl.stopped === null && crawl.pages.length + crawl.failures.filter(f => f.url).length > 0
}
