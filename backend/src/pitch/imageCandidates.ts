import dns from 'node:dns/promises'
import net from 'node:net'
import { z } from 'zod'
import { imageSize } from '../lib/siteImages'
import { ImageCandidate } from './types'

// A4: the client's own photos from pages we already hold. Parsing is offline; the only
// network is probeSize (first bytes through an injected fetcher). Images are linked,
// never copied. D9: any host the client's pages reference is allowed; stock, logos,
// icons and ads are flagged, not dropped, so the trail can say why.

export interface Page { url: string; html: string }
export interface ProbeReply { ok: boolean; contentType: string | null; totalBytes: number | null; head: Buffer }
export type Fetcher = (url: string) => Promise<ProbeReply | null>
export interface Probed { width: number | null; height: number | null; bytes: number | null }
export type Prober = (url: string) => Promise<Probed | null>

export const MAX_RANKED = 10
export const MAX_PROBES = 20
const CONCURRENCY = 4
const TIMEOUT_MS = 8_000
const HEAD_BYTES = 131_072
const UA = 'Mozilla/5.0 (compatible; SiteAudit/1.0)'

// Widgets, trackers, badges, map tiles, avatars, emoji: never the client's own photos.
const THIRD_PARTY = /(^|\.)(facebook\.(com|net)|fbcdn\.net|google-analytics\.com|googletagmanager\.com|doubleclick\.net|gravatar\.com|s\.w\.org|twemoji\.[a-z]+|maps\.googleapis\.com|maps\.gstatic\.com|gstatic\.com|googleusercontent\.com|openstreetmap\.org|mapbox\.com|stripe\.com|paypal(objects)?\.com|trustindex\.io|trustpilot\.com|yelp(cdn)?\.com|bbb\.org|angi\.com|homeadvisor\.com|thumbtack\.com|birdeye\.com|podium\.com|nextdoor\.com|tripadvisor\.com|addthis\.com|sharethis\.com|ytimg\.com|vimeocdn\.com|hotjar\.com|clarity\.ms)$/i
// siteImages' STOCK pattern plus the O19 path rules: /getty/ folders, Duda library
// names (digit-only files under dms3rep/multi, generic "residential-home"), files
// copied from another site (16+ hex prefix), and a word-bounded "stock".
export const STOCK = /pexels|unsplash|istock|shutterstock|adobestock|depositphotos|gettyimages|\/getty\/|freepik|pixabay|dreamstime|123rf|alamy|stock[-_ ]?(photo|image|footage)|(^|[^a-z])stock([^a-z]|$)|photo-\d{9,}|\/dms3rep\/multi\/(opt\/)?\d{1,4}(-[0-9a-f]{8})?(-\d+[wh])?\.\w+|\/(residential|commercial|industrial|indutrial)-home(-\d+[wh])?\.|\/[0-9a-f]{16,}[_-][^/]*$/
const LOGO = /logo|wordmark|brandmark/
const ICON = /(^|[^a-z])(icons?|favicon|arrow|chevron|stars?|flags?|badges?|seals?|social|facebook|instagram|twitter|linkedin|yelp|visa|mastercard|amex|paypal|payment|emoji|smilies)([^a-z]|$)/
const SPRITE = /sprite|spacer|pixel|loader|placeholder|blank\.|transparent|1x1|clear\.gif/
// Supplier brand advertising (Aveda on a salon site) is the vendor's image, not the client's.
const AD = /banner-?ad|advert|(^|[^a-z])ads?([^a-z]|$)|aveda|redken|paul-?mitchell|kerastase|wella|schwarzkopf|oribe|davines|olaplex/
const NOT_IMAGE = /\.(js|css|json|html?|php|woff2?|ttf|otf|eot|map|txt|xml|pdf|mp4|webm|mov)$/i
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|svg|bmp)(?=$|[/?:])/i
const BAD = new Set(['stock-pattern', 'logo', 'icon', 'sprite', 'ad', 'duplicate', 'svg', 'tiny', 'unreachable'])

const safeDecode = (s: string): string => { try { return decodeURIComponent(s) } catch { return s } }
export const isStockUrl = (url: string): boolean => { try { const u = new URL(url); return STOCK.test(safeDecode(u.hostname + u.pathname).toLowerCase()) } catch { return false } }
function flagsFor(url: string, alt: string): string[] {
  const u = new URL(url)
  const path = safeDecode(u.hostname + u.pathname).toLowerCase()
  const file = path.split('/').pop() ?? ''
  const hits: Array<[string, boolean]> = [['stock-pattern', STOCK.test(path)], ['logo', LOGO.test(`${file} ${alt.toLowerCase()}`)], ['icon', ICON.test(path)], ['sprite', SPRITE.test(path)], ['ad', AD.test(path)], ['svg', /\.svg$/i.test(u.pathname)]]
  return hits.filter(([, hit]) => hit).map(([name]) => name)
}
const isTiny = (w: number, h: number): boolean => Math.min(w, h) < 250 || w * h < 160_000
const decode = (s: string): string => s.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

function clean(raw: string, base: string): string | null {
  const s = decode(raw.trim()).split(/["'\\<>]/)[0].trim().replace(/\s/g, '%20')
  if (!s || /^(data|blob|javascript|mailto|tel):/i.test(s)) return null
  try {
    const u = new URL(s, base)
    if (!/^https?:$/.test(u.protocol) || THIRD_PARTY.test(u.hostname) || NOT_IMAGE.test(u.pathname)) return null
    u.hash = ''
    return u.href
  } catch { return null }
}

// Size hint (px wide) a URL declares about itself. Only a hint: the probe decides.
const HINTS: Array<[RegExp, (m: RegExpExecArray) => number]> = [
  [/\/featured\/(lqip|medium|large|xlarge)(?:_webp)?\//, m => ({ lqip: 40, medium: 800, large: 2560, xlarge: 3840 })[m[1] as 'lqip'] ?? 0],
  [/[?&]format=(\d+)w?(?:&|$)/, m => Number(m[1])], [/rs=w:(\d+)/, m => Number(m[1])],
  [/-(\d{2,4})x\d{2,4}\.\w+(?:\?|$)/, m => Number(m[1])], [/-(\d{2,4})[wh]\.\w+(?:\?|$)/, m => Number(m[1])],
  [/pixieset\.com\/.*-(\d{3,4})\.\w+$/i, m => Number(m[1])], [/-scaled\.\w+$/, () => 2560],
]
const hintFromUrl = (url: string): number => Math.max(0, ...HINTS.map(([re, f]) => { const m = re.exec(url); return m ? f(m) : 0 }))

// Rewrites a known size variant to the largest one, only for patterns that are safe:
// Squarespace and GoDaddy (wsimg) serve the bare original; WordPress keeps the
// original next to name-WxH.ext; Duda keeps multi/NAME.ext next to multi/opt/NAME-1920w.ext.
// The URL the page used stays in an "orig:" flag so a failed probe can fall back to it.
export function upgradeUrl(url: string): string {
  const u = new URL(url)
  if (/(^|\.)squarespace(-cdn)?\.com$/.test(u.hostname) && (u.pathname.startsWith('/content/') || /^\?format=\d+w?$/.test(u.search))) u.search = ''
  else if (/\.wsimg\.com$/.test(u.hostname) && u.pathname.includes('/:/')) { u.pathname = u.pathname.split('/:/')[0]; u.search = '' }
  else if (u.pathname.includes('/wp-content/uploads/')) u.pathname = u.pathname.replace(/-(\d{2,4})x(\d{2,4})(\.\w+)$/, '$3')
  else {
    const d = /^(.*\/dms3rep\/multi)\/opt\/(.+?)-\d+[wh](\.\w+)$/.exec(u.pathname)
    if (d && !/-\d{3,4}w$/.test(d[2])) { u.pathname = `${d[1]}/${d[2]}${d[3]}`; u.search = '' }
  }
  return u.href
}

// Several files of one photo (sizes, formats, hashes) share this key.
function familyKey(url: string): string {
  const u = new URL(url)
  let p = safeDecode(u.pathname).toLowerCase()
  const dm = /\/dms3rep\/multi\/(?:opt\/)?(.+)$/.exec(p)
  if (dm) p = `dms/${dm[1]}`
  if (/\/featured\/(lqip|medium|large|xlarge)/.test(p)) p = p.replace(/\/featured\/\w+?\/\w+?_/, '/featured/').replace(/_[a-z0-9]{7}(\.\w+)$/, '$1')
  if (/pixieset\.com$/.test(u.hostname)) p = p.replace(/-[0-9a-f]{8}(-\d{3,4})?(\.\w+)$/, '$2')
  p = p.replace(/-\d{2,4}x\d{2,4}(\.\w+)$/, '$1').replace(/-(scaled|e\d{9,}|\d{2,4}[wh])(\.\w+)$/, '$2').replace(/\.(webp|jpe?g|png|avif)$/, '')
  return (dm ? '' : u.hostname) + p
}

interface Raw { url: string; alt: string; page: string; heading: string | null; hint: number; dims: [number, number] | null; tag: 'img' | 'og' | 'jsonld' | 'bg' | 'loose'; chrome: string | null }
interface Acc { url: string; alt: string; heading: string | null; page: string; pages: Set<string>; hint: number; dims: [number, number] | null; tags: Set<string>; inContent: boolean; chrome: string | null; orig: string | null }

const attr = (tag: string, name: string): string => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag); return (m?.[1] ?? m?.[2] ?? '').trim() }
const SRC_ATTRS = ['src', 'data-src', 'data-lazy-src', 'data-original', 'data-image', 'data-bg', 'data-background', 'data-background-image', 'poster']
const SET_ATTRS = ['srcset', 'data-srcset', 'data-lazy-srcset', 'imagesrcset']
const MEDIA = new Set(['img', 'source', 'video', 'input'])
const CSS_BG = /background(?:-image)?\s*:[^;}]*?url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi

// URLs may contain commas (GoDaddy crop params), so split on whitespace, not commas.
function parseSrcset(set: string): Array<[string, number]> {
  const out: Array<[string, number]> = []
  for (const t of set.trim().split(/\s+/).filter(Boolean)) {
    const d = /^(\d+(?:\.\d+)?)([wx]),?$/.exec(t)
    if (d && out.length) out[out.length - 1][1] = d[2] === 'w' ? Number(d[1]) : 0
    else out.push([t.replace(/,$/, ''), 0])
  }
  return out
}

function headings(html: string): Array<{ pos: number; text: string }> {
  return [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map(m => ({ pos: m.index ?? 0, text: decode(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 120) })).filter(h => h.text)
}
const headingAt = (hs: Array<{ pos: number; text: string }>, pos: number): string | null => { let best: string | null = null; for (const h of hs) { if (h.pos >= pos) break; best = h.text } return best }

const raw = (page: Page, url: string, tag: Raw['tag'], x: Partial<Raw> = {}): Raw => ({ url, alt: '', page: page.url, heading: null, hint: 0, dims: null, tag, chrome: null, ...x })

function harvest(page: Page): Raw[] {
  // Scripts and comments hold template code, not markup; JSON-LD is read from the original below.
  const html = page.html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b(?![^>]*ld\+json)[^>]*>[\s\S]*?<\/script>/gi, '')
  const hs = headings(html)
  const ranges = [...html.matchAll(/<(header|footer|nav)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(m => ({ s: m.index ?? 0, e: (m.index ?? 0) + m[0].length, tag: m[1].toLowerCase() }))
  const out: Raw[] = []
  const push = (src: string, pos: number, tag: Raw['tag'], x: Partial<Raw> = {}): void => {
    const url = clean(src, page.url)
    if (url) out.push(raw(page, url, tag, { heading: headingAt(hs, pos), chrome: ranges.find(r => pos >= r.s && pos < r.e)?.tag ?? null, ...x }))
  }
  for (const m of html.matchAll(/<([a-z][a-z0-9]*)\b[^>]*>/gi)) {
    const [text, name] = m, pos = m.index ?? 0, n = name.toLowerCase()
    const dim = /^(\d+)x(\d+)$/.exec(attr(text, 'data-image-dimensions'))
    const x: Partial<Raw> = { alt: decode(attr(text, 'alt') || attr(text, 'title') || attr(text, 'aria-label')), dims: dim ? [Number(dim[1]), Number(dim[2])] : null }
    if (n === 'meta') { if (/og:image|twitter:image|image_src/i.test(attr(text, 'property') || attr(text, 'name'))) push(attr(text, 'content'), pos, 'og'); continue }
    if (n === 'a' || n === 'link') { const href = attr(text, 'href'); if (IMAGE_EXT.test(href) || attr(text, 'as') === 'image') push(href, pos, 'img', x) }
    for (const k of SRC_ATTRS) if (attr(text, k) && (k !== 'src' || MEDIA.has(n))) push(attr(text, k), pos, 'img', x)
    for (const k of SET_ATTRS) for (const [u, w] of parseSrcset(attr(text, k))) push(u, pos, 'img', { ...x, hint: w })
    for (const b of attr(text, 'style').matchAll(CSS_BG)) push(b[2], pos, 'bg', x)
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) for (const b of m[1].matchAll(CSS_BG)) push(b[2], m.index ?? 0, 'bg')
  return [...out, ...jsonLdImages(page)]
}

const LD_KEYS = new Set(['image', 'photo', 'thumbnail', 'thumbnailurl', 'contenturl', 'primaryimageofpage', 'logo'])
function jsonLdImages(page: Page): Raw[] {
  const out: Raw[] = []
  const walk = (node: unknown, key: string): void => {
    if (Array.isArray(node)) { node.forEach(n => walk(n, key)); return }
    if (typeof node === 'string') { const url = clean(node, page.url); if (url && LD_KEYS.has(key)) out.push(raw(page, url, 'jsonld', { alt: key === 'logo' ? 'logo' : '' })); return }
    if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) walk(v, LD_KEYS.has(key) && ['url', 'contentUrl'].includes(k) ? key : k.toLowerCase())
  }
  for (const m of page.html.matchAll(/<script[^>]+ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1]), '') } catch { /* invalid JSON-LD is common; skip it */ } }
  return out
}

// Squarespace and similar keep photo URLs in JSON attributes. Only hosts that already served a structured image count.
function harvestLoose(page: Page, hosts: Set<string>): Raw[] {
  const urls = [...page.html.matchAll(/(?:https?:)?\/\/[^"'\s)<>\\,]+?\.(?:jpe?g|png|webp|avif|gif)[^"'\s)<>\\,]*/gi)].map(m => clean(m[0], page.url))
  return urls.flatMap(url => url && hosts.has(new URL(url).hostname) ? [raw(page, url, 'loose')] : [])
}

function merge(map: Map<string, Acc>, r: Raw): void {
  const url = upgradeUrl(r.url)
  const a = map.get(url) ?? { url, alt: '', heading: null, page: r.page, pages: new Set<string>(), hint: 0, dims: null, tags: new Set<string>(), inContent: false, chrome: null, orig: url !== r.url ? r.url : null }
  a.pages.add(r.page); a.alt ||= r.alt; a.heading ??= r.heading; a.dims ??= r.dims; a.tags.add(r.tag)
  a.hint = Math.max(a.hint, r.hint, hintFromUrl(r.url))
  if (r.chrome) a.chrome ??= r.chrome; else a.inContent = true
  map.set(url, a)
}
const hintOf = (c: ImageCandidate): number => Number(c.flags.find(f => f.startsWith('hint:'))?.slice(5)) || 0
const origOf = (c: ImageCandidate): string | null => c.flags.find(f => f.startsWith('orig:'))?.slice(5) ?? null

function toCandidate(a: Acc, pageCount: number): ImageCandidate {
  const flags = flagsFor(a.url, a.alt)
  for (const t of ['og', 'jsonld', 'bg']) if (a.tags.has(t)) flags.push(t)
  if ([...a.tags].every(t => t === 'loose')) flags.push('loose')
  if (!a.inContent && a.chrome) flags.push(`in-${a.chrome}`)
  if (a.pages.size >= 3 && a.pages.size >= pageCount / 2) flags.push('sitewide')
  if (a.hint) flags.push(`hint:${a.hint}`)
  if (a.orig) flags.push(`orig:${a.orig}`)
  if (a.dims && isTiny(...a.dims)) flags.push('tiny')
  return { url: a.url, host: new URL(a.url).host, page: a.page, alt: a.alt, nearestHeading: a.heading, width: a.dims?.[0] ?? null, height: a.dims?.[1] ?? null, bytes: null, flags }
}
// The largest file of each photo stays; its other sizes and formats are flagged "duplicate".
function markDuplicates(list: ImageCandidate[]): ImageCandidate[] {
  const groups = new Map<string, ImageCandidate[]>()
  for (const c of list) groups.set(familyKey(c.url), [...(groups.get(familyKey(c.url)) ?? []), c])
  const out = new Map<string, ImageCandidate>()
  for (const g of groups.values()) {
    const [win, ...rest] = [...g].sort((a, b) => (b.width ?? hintOf(b)) - (a.width ?? hintOf(a)))
    const alt = win.alt || rest.find(r => r.alt)?.alt || ''
    const nearestHeading = win.nearestHeading ?? rest.find(r => r.nearestHeading)?.nearestHeading ?? null
    out.set(win.url, { ...win, alt, nearestHeading })
    rest.forEach(r => out.set(r.url, { ...r, flags: [...r.flags, 'duplicate'] }))
  }
  return list.map(c => out.get(c.url) ?? c)
}
export function collectCandidates(pages: Array<{ url: string; html: string }>): ImageCandidate[] {
  const map = new Map<string, Acc>()
  const structured = pages.flatMap(harvest)
  structured.forEach(r => merge(map, r))
  const hosts = new Set(structured.map(r => new URL(r.url).hostname))
  pages.flatMap(p => harvestLoose(p, hosts)).forEach(r => merge(map, r))
  return z.array(ImageCandidate).parse(markDuplicates([...map.values()].map(a => toCandidate(a, pages.length))))
}

const isHome = (page: string): boolean => { try { return new URL(page).pathname.replace(/\/$/, '') === '' } catch { return false } }
export const isUsable = (c: ImageCandidate): boolean => !c.flags.some(f => BAD.has(f))

function score(c: ImageCandidate): number {
  const f = new Set(c.flags)
  const w = c.width ?? hintOf(c) * 0.7
  const ratio = c.width && c.height ? c.width / c.height : 1.5
  let s = Math.min(w, 2400) / 30 + (w >= 1200 ? 30 : 0) + (ratio >= 1.3 && ratio <= 2.6 ? 20 : ratio < 0.9 ? -15 : 0)
  s += (f.has('og') ? 8 : 0) + (f.has('jsonld') ? 4 : 0) + (f.has('bg') ? 4 : 0) + (isHome(c.page) ? 8 : 0) + (c.nearestHeading ? 4 : 0)
  s += c.alt.length >= 8 && !/\.(jpe?g|png|webp)/i.test(c.alt) ? 6 : 0
  s -= (f.has('in-header') ? 12 : 0) + (f.has('in-footer') || f.has('in-nav') ? 35 : 0) + (f.has('sitewide') ? 30 : 0) + (f.has('loose') ? 15 : 0) + (c.bytes && c.bytes < 40_000 ? 10 : 0)
  return s
}
const best = (list: ImageCandidate[], max: number, unsizedPenalty: number): ImageCandidate[] =>
  list.filter(isUsable).map((c, i) => ({ c, i, s: score(c) - (c.width ? 0 : unsizedPenalty) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, max).map(x => x.c)
// Usable, widest landscape first, in-content over chrome, sizes we read over sizes we guessed; at most 10.
export const rankCandidates = (candidates: ImageCandidate[], max = MAX_RANKED): ImageCandidate[] => best(candidates, max, 20)

export function parseImageSize(b: Buffer): { width: number; height: number } | null {
  try {
    if (b.length > 10 && b.toString('ascii', 0, 3) === 'GIF') return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) }
    if (b.length > 25 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 12, 16) === 'VP8L') { const v = b.readUInt32LE(21); return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 } }
    return imageSize(b)
  } catch { return null }
}
export const fromFetcher = (fetcher: Fetcher): Prober => async url => {
  const r = await fetcher(url).catch(() => null)
  if (!r || !r.ok || (r.contentType && !/^image\//i.test(r.contentType))) return null
  const s = parseImageSize(r.head)
  return { width: s?.width ?? null, height: s?.height ?? null, bytes: r.totalBytes }
}
async function probeOne(c: ImageCandidate, prober: Prober): Promise<ImageCandidate> {
  const orig = origOf(c)
  for (const url of [c.url, ...(orig ? [orig] : [])]) {
    const p = await prober(url)
    if (!p) continue
    const flags = c.flags.filter(f => !f.startsWith('orig:'))
    if (p.width && p.height && isTiny(p.width, p.height)) flags.push('tiny')
    return { ...c, url, host: new URL(url).host, width: p.width || null, height: p.height || null, bytes: p.bytes || null, flags }
  }
  return { ...c, flags: [...c.flags, 'unreachable'] }
}
// The candidates worth a request: usable ones, best guess first, never more than 20.
export const probeTargets = (candidates: ImageCandidate[], max = MAX_PROBES): ImageCandidate[] => best(candidates, max, 0)

export async function probeWith(candidates: ImageCandidate[], prober: Prober, max = MAX_PROBES): Promise<ImageCandidate[]> {
  const queue = probeTargets(candidates, max)
  const done = new Map<string, ImageCandidate>()
  let next = 0
  const worker = async (): Promise<void> => { for (let c = queue[next++]; c; c = queue[next++]) done.set(c.url, await probeOne(c, prober)) }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker))
  return candidates.map(c => done.get(c.url) ?? c)
}
export const probeSize = (candidates: ImageCandidate[], fetcher: Fetcher, max = MAX_PROBES): Promise<ImageCandidate[]> => probeWith(candidates, fromFetcher(fetcher), max)

const PRIVATE_IP = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|f[cd])/i
// Page markup is untrusted, so a probe must never reach a private address.
async function isPublicHost(host: string): Promise<boolean> {
  try { const a = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }); return a.length > 0 && a.every(x => !PRIVATE_IP.test(x.address)) } catch { return false }
}
async function readHead(res: Response): Promise<Buffer> {
  const reader = res.body?.getReader()
  if (!reader) return Buffer.alloc(0)
  const parts: Buffer[] = []
  let n = 0
  while (n < HEAD_BYTES) { const { done, value } = await reader.read(); if (done) break; parts.push(Buffer.from(value)); n += value.length }
  await reader.cancel().catch(() => undefined)
  return Buffer.concat(parts).subarray(0, HEAD_BYTES)
}

// Ranged GET for the first 128KB only; the bytes are parsed in memory and dropped.
export const liveFetcher = (): Fetcher => async url => {
  let target = url
  for (let hop = 0; hop < 3; hop++) {
    if (!(await isPublicHost(new URL(target).hostname))) return null
    const res = await fetch(target, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Range: `bytes=0-${HEAD_BYTES - 1}`, 'User-Agent': UA, Accept: 'image/*' } })
    const loc = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && loc) { target = new URL(loc, target).href; continue }
    const total = Number(/\/(\d+)$/.exec(res.headers.get('content-range') ?? '')?.[1] ?? res.headers.get('content-length')) || null
    return { ok: res.ok, contentType: res.headers.get('content-type'), totalBytes: total, head: res.ok ? await readHead(res) : Buffer.alloc(0) }
  }
  return null
}
