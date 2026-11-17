import { z } from 'zod'
import { isChallenge } from '../../../pitch/fetch/classify'
import type { CrawlResult } from './crawl'
import { factsFromResponse } from './pageFacts'
import type { PageFacts } from './types'

// The hosted read for a site our own server cannot reach (its IP is refused). The
// Apify actor runs as a plain cheerio crawler on Apify's default proxies: no stealth,
// no residential proxies, no browser. A bot wall is reported, never worked around.

const API = 'https://api.apify.com/v2'
export const ACTOR_PATH = 'acts/apify~website-content-crawler'
export const APIFY_TIMEOUT_MS = 300_000
const CALL_MS = 90_000
const TERMINAL = new Set(['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'])

export interface ActorInput {
  startUrls: Array<{ url: string }>
  useSitemaps: boolean
  respectRobotsTxtFile: boolean
  maxCrawlPages: number
  maxCrawlDepth: number
  crawlerType: 'cheerio'
  saveHtml: boolean
  htmlTransformer: 'none'
  removeElementsCssSelector: string
  saveMarkdown: boolean
  removeCookieWarnings: boolean
}

export type ActorRunResult = { ok: true; items: unknown[]; usd: number } | { ok: false; reason: string }
export type ActorRunner = (input: ActorInput) => Promise<ActorRunResult>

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
    // Sitemap-driven discovery: depth 0 still reads the sitemap pages (proven on numaspa.com).
    useSitemaps: true,
    respectRobotsTxtFile: true,
    maxCrawlPages: maxPages,
    maxCrawlDepth: 0,
    crawlerType: 'cheerio',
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

// The first item of a single-page read as raw HTML, JSON-LD put back; null when the actor returned no HTML.
export function htmlFromItems(items: unknown[]): { url: string; html: string } | null {
  const parsed = Item.safeParse(items[0])
  if (!parsed.success || !parsed.data.html) return null
  return { url: parsed.data.crawl?.loadedUrl ?? parsed.data.url, html: bodyWithJsonLd(parsed.data.html, parsed.data.metadata?.jsonLd ?? []) }
}

export function factsFromItem(item: Item): PageFacts {
  const html = bodyWithJsonLd(item.html ?? '', item.metadata?.jsonLd ?? [])
  return factsFromResponse(item.url, item.crawl?.loadedUrl ?? item.url, item.crawl?.httpStatusCode ?? null, item.crawl?.contentType ?? '', html)
}

// The same challenge test the direct crawl runs on its responses; a wall is never read as content.
const isWall = (item: Item): boolean => isChallenge({
  html: item.html ?? '',
  httpStatus: item.crawl?.httpStatusCode ?? null,
  title: item.metadata?.title ?? '',
  textChars: (item.text ?? '').length,
})

export type HostedCrawl = CrawlResult & { urlsRead: string[] }

// Items in the order the actor returned them. A wall or a 429 ends the read, as it does for our own crawl.
export function crawlFromItems(items: unknown[]): HostedCrawl {
  const out: HostedCrawl = { pages: [], startTimes: [], stopped: null, failures: [], attempted: items.length, urlsRead: [] }
  for (const raw of items) {
    const parsed = Item.safeParse(raw)
    if (!parsed.success) { out.failures.push({ url: '', reason: 'the actor returned an item without a URL' }); continue }
    const item = parsed.data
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

async function call(token: string, method: 'GET' | 'POST', url: string, body?: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(CALL_MS),
  })
  if (!res.ok) throw new Error(`Apify answered HTTP ${res.status}`)
  return res.json()
}

// A run still going past the time limit or the cost cap is aborted; the abort itself is best effort.
async function abort(token: string, runId: string): Promise<void> {
  await call(token, 'POST', `${API}/actor-runs/${runId}/abort`).catch(() => undefined)
}

async function settle(token: string, first: Run, maxUsd: number, deadline: number): Promise<{ run: Run; stop: string | null }> {
  let run = first
  while (!TERMINAL.has(run.status)) {
    const overCost = (run.usageTotalUsd ?? 0) > maxUsd
    if (overCost || Date.now() > deadline) {
      await abort(token, run.id)
      return { run, stop: overCost ? `the run passed the ${maxUsd} USD cost cap and was stopped` : 'the run passed the time limit and was stopped' }
    }
    run = RunEnvelope.parse(await call(token, 'GET', `${API}/actor-runs/${run.id}?waitForFinish=60`)).data
  }
  return { run, stop: null }
}

async function runAndRead(token: string, input: ActorInput, o: { maxUsd: number; timeoutMs: number }): Promise<ActorRunResult> {
  const deadline = Date.now() + o.timeoutMs
  const start = await call(token, 'POST', `${API}/${ACTOR_PATH}/runs?waitForFinish=150&timeout=${Math.ceil(o.timeoutMs / 1000)}`, input)
  const { run, stop } = await settle(token, RunEnvelope.parse(start).data, o.maxUsd, deadline)
  if (stop) return { ok: false, reason: stop }
  if (run.status !== 'SUCCEEDED') return { ok: false, reason: `the run ended as ${run.status}` }
  const usd = run.usageTotalUsd ?? 0
  if (usd > o.maxUsd) return { ok: false, reason: `the run cost ${usd.toFixed(3)} USD, above the ${o.maxUsd} USD cap` }
  const items = await call(token, 'GET', `${API}/datasets/${run.defaultDatasetId}/items?format=json`)
  return Array.isArray(items) ? { ok: true, items, usd } : { ok: false, reason: 'the dataset was not a list of items' }
}

// The real runner. The token lives only in this closure and in the Authorization header.
export function apifyHttpRunner(token: string, o: { maxUsd: number; timeoutMs: number }): ActorRunner {
  return async input => {
    try {
      return await runAndRead(token, input, o)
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
  if (r.usd > o.maxUsd) return { ok: false, reason: `The Apify read of ${host} cost ${r.usd.toFixed(3)} USD, above the ${o.maxUsd} USD cap.` }
  if (!r.items.length) return { ok: false, reason: `Apify returned no pages for ${host}.` }
  return { ok: true, crawl: crawlFromItems(r.items), usd: r.usd }
}
