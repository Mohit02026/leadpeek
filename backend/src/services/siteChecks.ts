import dns from 'node:dns/promises'
import net from 'node:net'

// Checks OpenSEO's audit doesn't cover: business schema and which phone
// numbers the site shows. This fetches pages itself, so it is restricted to
// the audited host and refuses anything that resolves to a private address.

export interface SiteChecks {
  pagesFetched: number
  schemaTypes: string[]
  hasLocalBusinessSchema: boolean
  phones: string[]
  // Optional: reports stored before this check existed don't have it.
  platform?: string | null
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

export async function runSiteChecks(host: string, urls: string[]): Promise<SiteChecks> {
  const checks: SiteChecks = { pagesFetched: 0, schemaTypes: [], hasLocalBusinessSchema: false, phones: [], platform: null }
  // The crawl often returns www. URLs for a bare domain (and vice versa).
  const bare = (h: string) => h.replace(/^www\./, '')
  const sameHost = urls.filter(u => { try { return bare(new URL(u).hostname) === bare(host) } catch { return false } })
  const hosts = [...new Set(sameHost.map(u => new URL(u).hostname))]
  if (!hosts.length || !(await Promise.all(hosts.map(isPublicHost))).every(Boolean)) return checks

  const schema = new Set<string>()
  const phones = new Set<string>()
  for (const url of sameHost.slice(0, MAX_PAGES)) {
    const html = await fetchHtml(url)
    if (!html) continue
    checks.pagesFetched += 1
    checks.platform ??= platformOf(html)
    schemaTypesIn(html).forEach(t => schema.add(t))
    phonesIn(html).forEach(p => phones.add(p))
  }
  checks.schemaTypes = [...schema]
  checks.hasLocalBusinessSchema = checks.schemaTypes.some(t => LOCAL_TYPE.test(t))
  checks.phones = [...phones].slice(0, 12)
  return checks
}
