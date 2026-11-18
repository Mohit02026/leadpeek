import { CleanPage } from './types'
import { classifyKind, classifyLink, detectStatus } from './fetch/classify'
import { readJsonLd, readMeta, readTitle } from './fetch/meta'
import { walkHtml } from './fetch/walk'

// Stage A1: fetch and clean. cleanHtml and pickPages are pure and offline (the
// golden fixtures run through them); fetchSite is the only part that touches
// the network, and it never tries to get past a bot wall.

export { normalise } from './fetch/text'

const MAX_PAGES = 8
const MAX_BYTES = 900_000
const UA = 'Mozilla/5.0 (compatible; SiteAudit/1.0)'

// Body only, with everything that is not reader-visible text removed. The raw
// html is still used for status detection, meta tags and JSON-LD.
function bodyOf(html: string): string {
  return html
    .replace(/<!--[^]*?-->|<![^>]*>|<\?[^>]*>/g, ' ')
    .replace(/<(script|style|noscript|template|head)\b[^>]*>[^]*?<\/\1\s*>/gi, ' ')
}

export function cleanHtml(html: string, url: string, httpStatus: number | null): CleanPage {
  const title = readTitle(html)
  const walked = walkHtml(bodyOf(html), url)
  const textChars = walked.blocks.filter(b => b.tag !== 'nav').reduce((n, b) => n + b.text.length, 0)
  const status = detectStatus({ html, httpStatus, title, textChars })
  const ok = status === 'ok'
  return CleanPage.parse({
    url,
    kind: classifyKind(url, title),
    status,
    httpStatus,
    title,
    // A blocked or errored page yields no content: nothing from a challenge
    // screen may be read as if it were the business's own text.
    blocks: ok || status === 'needs-js' ? walked.blocks : [],
    links: ok || status === 'needs-js' ? walked.links : [],
    images: ok || status === 'needs-js' ? walked.images : [],
    jsonld: ok ? readJsonLd(html) : [],
    meta: ok || status === 'needs-js' ? readMeta(html, url) : { description: null, ogSiteName: null, ogImage: null },
  })
}

// ---------- page picking ----------

const FILE = /\.(?:pdf|jpe?g|png|gif|webp|svg|ico|zip|docx?|xlsx?|pptx?|mp[34]|mov|avi|css|js|xml|json|txt)$/i
const SKIP_PATH = /privacy|terms|policy|login|log-in|signin|sign-in|cart|checkout|careers|jobs|sitemap|wp-admin|wp-login|account|search|cookie|accessib|disclaimer/i
const KIND_ORDER = ['services', 'about', 'contact', 'reviews', 'gallery', 'areas'] as const

// "Same registrable host": a leading "www." is ignored, any other subdomain
// counts as a different site (booking.example.com is not example.com).
const hostKey = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, '')

// Canonical key for de-duplication: host, path without trailing slash, no hash or query.
function pageKey(u: URL): string {
  return `${hostKey(u)}${u.pathname.replace(/\/+$/, '').toLowerCase() || ''}`
}

interface Cand { url: string; kind: ReturnType<typeof classifyLink>; score: number }

function score(u: URL, tag: string, text: string): number {
  const depth = u.pathname.split('/').filter(Boolean).length
  return (tag === 'nav' || tag === 'header' ? 20 : tag === 'main' ? 5 : 0) - depth * 6 - Math.min(text.length, 60) / 10
}

function candidates(home: CleanPage): Cand[] {
  const base = new URL(home.url)
  const best = new Map<string, Cand>()
  for (const l of home.links) {
    let u: URL
    try { u = new URL(l.href) } catch { continue }
    if (!/^https?:$/.test(u.protocol) || hostKey(u) !== hostKey(base) || FILE.test(u.pathname) || SKIP_PATH.test(u.pathname)) continue
    const key = pageKey(u)
    const c: Cand = { url: `${u.origin}${u.pathname}`, kind: classifyLink(l.href, l.text), score: score(u, l.tag, l.text) }
    if (!best.has(key) || best.get(key)!.score < c.score) best.set(key, c)
  }
  return [...best.values()]
}

export function pickPages(home: CleanPage): string[] {
  const homeKey = pageKey(new URL(home.url))
  const pool = candidates(home).filter(c => pageKey(new URL(c.url)) !== homeKey && c.kind !== 'home').sort((a, b) => b.score - a.score)
  const picked: string[] = [home.url]
  for (const kind of KIND_ORDER) {
    const hit = pool.find(c => c.kind === kind && !picked.includes(c.url))
    if (hit) picked.push(hit.url)
  }
  const rest = pool.filter(c => !picked.includes(c.url)).sort((a, b) => Number(b.kind !== 'other') - Number(a.kind !== 'other') || b.score - a.score)
  for (const c of rest) if (picked.length < MAX_PAGES) picked.push(c.url)
  return picked.slice(0, MAX_PAGES)
}

// ---------- live fetch ----------

export interface FetchOpts {
  // When given, the raw HTML of every page fetched is pushed here (hard facts and photo candidates read it).
  raw?: Array<{ url: string; html: string }>
  maxPages?: number
  gapMs?: number
  timeoutMs?: number
  userAgent?: string
}

interface Fetched { url: string; httpStatus: number | null; html: string }

async function readCapped(res: Response, cap: number): Promise<string> {
  const reader = res.body?.getReader()
  if (!reader) return (await res.text()).slice(0, cap)
  const chunks: Uint8Array[] = []
  let size = 0
  while (size < cap) {
    const { done, value } = await reader.read()
    if (done || !value) break
    chunks.push(value)
    size += value.length
  }
  await reader.cancel().catch(() => undefined)
  return Buffer.concat(chunks).subarray(0, cap).toString('utf8')
}

async function getPage(url: string, o: Required<Omit<FetchOpts, 'raw'>>): Promise<Fetched> {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(o.timeoutMs), headers: { 'User-Agent': o.userAgent, Accept: 'text/html' } })
    const html = (res.headers.get('content-type') ?? '').includes('html') ? await readCapped(res, MAX_BYTES) : ''
    return { url: res.url || url, httpStatus: res.status, html }
  } catch {
    return { url, httpStatus: null, html: '' }
  }
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

const clean = (f: Fetched): CleanPage => cleanHtml(f.html, f.url, f.httpStatus)

// Polite crawl: one request at a time with a gap between them. A blocked
// homepage ends the crawl with that single marked page; no retry with another
// identity, no challenge solving.
export async function fetchSite(url: string, opts: FetchOpts = {}): Promise<CleanPage[]> {
  const o: Required<Omit<FetchOpts, 'raw'>> = { maxPages: opts.maxPages ?? MAX_PAGES, gapMs: opts.gapMs ?? 1000, timeoutMs: opts.timeoutMs ?? 12_000, userAgent: opts.userAgent ?? UA }
  const keep = (f: Fetched): CleanPage => {
    if (opts.raw && f.html) opts.raw.push({ url: f.url, html: f.html })
    return clean(f)
  }
  const home = keep(await getPage(url, o))
  if (home.status !== 'ok') return [home]
  const pages = [home]
  for (const next of pickPages(home).slice(1, o.maxPages)) {
    await sleep(o.gapMs)
    pages.push(keep(await getPage(next, o)))
  }
  return pages
}
