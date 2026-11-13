import dns from 'node:dns/promises'
import net from 'node:net'
import { addImages, extractImages, imageSize, rankImages } from '../lib/siteImages'
import type { ImageAsset, ImageMap } from '../lib/siteImages'

// Checks OpenSEO's audit doesn't cover: business schema and which phone
// numbers the site shows. This fetches pages itself, so it is restricted to
// the audited host and refuses anything that resolves to a private address.

export interface SiteChecks {
  pagesFetched: number
  schemaTypes: string[]
  hasLocalBusinessSchema: boolean
  phones: string[]
  // Optional: reports stored before these checks existed don't have them.
  platform?: string | null
  images?: ImageAsset[]
}

const PLATFORMS: Array<[RegExp, string]> = [
  [/wp-content|wp-includes/i, 'WordPress'],
  [/static\.wixstatic\.com|wix-code|X-Wix/i, 'Wix'],
  [/static1\.squarespace\.com|squarespace-cdn/i, 'Squarespace'],
  [/cdn\.shopify\.com/i, 'Shopify'],
  [/assets\.website-files\.com|data-wf-site/i, 'Webflow'],
]

const platformOf = (html: string): string | null => PLATFORMS.find(([re]) => re.test(html))?.[1] ?? null

const MAX_PAGES = 12
const MAX_BYTES = 600_000
const TIMEOUT_MS = 8_000
const LOCAL_TYPE = /business|dentist|plumber|electrician|attorney|legalservice|store|salon|spa|veterinary|autorepair|realestateagent|hvac|roofing|physician|contractor|locksmith|accountant|cleaning|photographer|gym|studio/i
const PHONE = /(?:\+?1[\s.-]?)?\(?(\d{3})\)?[\s.-]+(\d{3})[\s.-]+(\d{4})\b/g
const PRIVATE_IP = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|f[cd])/i

async function isPublicHost(hostname: string): Promise<boolean> {
  if (net.isIP(hostname)) return !PRIVATE_IP.test(hostname)
  try {
    const addrs = await dns.lookup(hostname, { all: true })
    return addrs.length > 0 && addrs.every(a => !PRIVATE_IP.test(a.address))
  } catch {
    return false
  }
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SiteAudit/1.0)' } })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) return null
    return (await res.text()).slice(0, MAX_BYTES)
  } catch {
    return null
  }
}

function schemaTypesIn(html: string): string[] {
  const types: string[] = []
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const t of m[1].matchAll(/"@type"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) {
      for (const name of t[1].matchAll(/"([^"]+)"/g)) types.push(name[1])
    }
  }
  return types
}

function phonesIn(html: string): string[] {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
  // Placeholder numbers (000-000-0000, 123-456-7890, 555-xxxx) aren't real phones.
  return [...text.matchAll(PHONE)]
    .filter(m => !/^(\d)\1+$/.test(m[1] + m[2] + m[3]) && m[1] + m[2] + m[3] !== '1234567890' && m[2] !== '555')
    .map(m => `(${m[1]}) ${m[2]}-${m[3]}`)
}

// Words every business in a trade shares. They say what the business does, not
// who it is, so they must not count as the brand when matching photos.
const GENERIC_WORDS = new Set([
  'and', 'the', 'inc', 'llc', 'ltd', 'co', 'company', 'services', 'service', 'group', 'solutions', 'pro', 'pros',
  'plumber', 'plumbers', 'plumbing', 'electric', 'electrician', 'hvac', 'heating', 'cooling', 'roofing', 'roofer', 'cleaning',
  'dental', 'dentist', 'law', 'legal', 'salon', 'spa', 'medspa', 'repair', 'contractor', 'contractors', 'landscaping', 'painting',
  'pest', 'control', 'auto', 'studio', 'clinic', 'care', 'training', 'drain', 'drains', 'home', 'homes',
])

const PROBE_COUNT = 10
const MAX_IMAGES = 16
const PROBE_BYTES = 65_535

// Asks for the first 64KB of an image: enough to read its real size and to
// confirm it exists and is an image. Never follows a redirect off the site.
async function probeImage(a: ImageAsset): Promise<ImageAsset | null> {
  try {
    const res = await fetch(a.url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Range: `bytes=0-${PROBE_BYTES}`, 'User-Agent': 'Mozilla/5.0 (compatible; SiteAudit/1.0)' } })
    if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('image/')) return null
    const total = Number(/\/(\d+)$/.exec(res.headers.get('content-range') ?? '')?.[1] ?? res.headers.get('content-length')) || null
    const size = imageSize(Buffer.from(await res.arrayBuffer()))
    return { ...a, width: size?.width ?? a.width, height: size?.height ?? a.height, bytes: total }
  } catch {
    return null
  }
}

// Probes the best candidates, writes the real sizes back, and keeps only images
// that answered. Ranking runs again afterwards because page markup often omits
// the dimensions that decide which photo is the best hero.
async function confirmImages(map: ImageMap, home: string, brand: string[]): Promise<ImageAsset[]> {
  const candidates = rankImages(map, home, brand).slice(0, PROBE_COUNT)
  const alive = new Set<string>()
  for (const probed of await Promise.all(candidates.map(probeImage))) {
    const hit = probed ? map.get(probed.url) : undefined
    if (!probed || !hit) continue
    hit.asset = { ...hit.asset, width: probed.width, height: probed.height, bytes: probed.bytes }
    alive.add(probed.url)
  }
  return rankImages(map, home, brand).filter(a => alive.has(a.url)).slice(0, MAX_IMAGES)
}

// brandName helps tell the client's own photos from stock: their name in the alt text.
export async function runSiteChecks(host: string, urls: string[], brandName = ''): Promise<SiteChecks> {
  const checks: SiteChecks = { pagesFetched: 0, schemaTypes: [], hasLocalBusinessSchema: false, phones: [], platform: null }
  // The crawl often returns www. URLs for a bare domain (and vice versa).
  const bare = (h: string) => h.replace(/^www\./, '')
  const sameHost = urls.filter(u => { try { return bare(new URL(u).hostname) === bare(host) } catch { return false } })
  const hosts = [...new Set(sameHost.map(u => new URL(u).hostname))]
  if (!hosts.length || !(await Promise.all(hosts.map(isPublicHost))).every(Boolean)) return checks

  const schema = new Set<string>()
  const phones = new Set<string>()
  const images: ImageMap = new Map()
  for (const url of sameHost.slice(0, MAX_PAGES)) {
    const html = await fetchHtml(url)
    if (!html) continue
    checks.pagesFetched += 1
    checks.platform ??= platformOf(html)
    schemaTypesIn(html).forEach(t => schema.add(t))
    phonesIn(html).forEach(p => phones.add(p))
    addImages(images, extractImages(html, url), url, host)
  }
  checks.schemaTypes = [...schema]
  checks.hasLocalBusinessSchema = checks.schemaTypes.some(t => LOCAL_TYPE.test(t))
  checks.phones = [...phones].slice(0, 12)
  const brand = brandName.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !GENERIC_WORDS.has(w))
  checks.images = await confirmImages(images, sameHost[0], brand)
  return checks
}
