import { isChallenge } from '../../../pitch/fetch/classify'
import { bodyText, ROBOTS_TOKEN } from './http'
import type { Fetched, Getter } from './http'
import { resolveReachableOrigin } from './origin'
import type { OriginOptions, Reachable } from './origin'
import { parseRobots, robotsAllows } from './robots'
import type { RobotsRules } from './robots'
import { walkSitemaps } from './sitemap'

// Robots.txt and sitemap discovery. Anything that stops us reading the site
// politely becomes an honest reason, never an empty "clean" result.

export const DEFAULT_CAP = 500
export const DEFAULT_DELAY_MS = 1000
const FILE = /\.(?:pdf|jpe?g|png|gif|webp|svg|ico|zip|docx?|xlsx?|pptx?|mp[34]|mov|avi|css|js|json|txt|xml)$/i
const DEFAULT_SITEMAPS = ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml', '/sitemap-index.xml']

export type Discovery =
  | { ok: true; robots: RobotsRules; urls: string[]; totalFound: number; skippedByRobots: number; delayMs: number; sitemaps: string[]; sitemapsFailed: string[]; sitemapsSkipped: number; truncatedSitemaps: string[] }
  | { ok: false; reason: string }

const bare = (h: string): string => h.replace(/^www\./, '').toLowerCase()
const sleepFor = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

function robotsFrom(host: string, res: Fetched): RobotsRules | string {
  const text = bodyText(res)
  const status = res.httpStatus ?? 0
  const wall = isChallenge({ html: text, httpStatus: status, title: '', textChars: text.length })
  if (wall || status === 401 || status === 403 || status === 429) return `${host} refused the robots.txt request (HTTP ${status}${wall ? ', bot wall' : ''}); the site is blocking automated requests and we do not bypass that.`
  if (status >= 500) return `${host} answered robots.txt with HTTP ${status}; treated as off limits until it recovers.`
  return status === 200 && !/^\s*<(?:!doctype|html)/i.test(text) ? parseRobots(text, ROBOTS_TOKEN) : { rules: [], crawlDelaySec: null, sitemaps: [] }
}

// The origin that answers comes from resolveReachableOrigin (twin host, then plain http). When it answered
// robots.txt itself that response is used; when only the homepage answered, robots.txt is asked once more.
async function readRobots(r: Extract<Reachable, { ok: true }>, get: Getter): Promise<RobotsRules | string> {
  const res = r.robots ?? await get(`${r.origin}/robots.txt`, { accept: 'text/plain,*/*;q=0.5' })
  if (res.failure) return `${r.host} could not be reached from this machine: ${res.failure}. No page was fetched.`
  return robotsFrom(r.host, res)
}

function xmlFetcher(get: Getter, delayMs: number, truncated: string[]): (url: string) => Promise<string | null> {
  let first = true
  return async url => {
    if (!first) await sleepFor(delayMs)
    first = false
    const res = await get(url, { maxBytes: 5_000_000, accept: 'application/xml,text/xml,*/*;q=0.5' })
    if (res.truncated) truncated.push(url)
    const text = res.failure || res.httpStatus !== 200 ? '' : bodyText(res)
    return /<(?:urlset|sitemapindex)\b/i.test(text) ? text : null
  }
}

function pageUrls(raw: string[], host: string): string[] {
  const seen = new Set<string>()
  for (const r of raw) {
    try {
      const u = new URL(r)
      u.hash = ''
      if (/^https?:$/.test(u.protocol) && bare(u.hostname) === bare(host) && !FILE.test(u.pathname)) seen.add(u.href)
    } catch { /* a malformed loc is not a page */ }
  }
  return [...seen]
}

const isRoot = (u: string): boolean => new URL(u).pathname.replace(/\/+$/, '') === ''

export async function discover(siteUrl: string, get: Getter, cap = DEFAULT_CAP, origin: OriginOptions = {}): Promise<Discovery> {
  const reached = await resolveReachableOrigin(siteUrl, get, origin)
  if (!reached.ok) return { ok: false, reason: reached.reason }
  const robots = await readRobots(reached, get)
  if (typeof robots === 'string') return { ok: false, reason: robots }
  const site = new URL(reached.origin)
  const delayMs = robots.crawlDelaySec !== null ? Math.round(robots.crawlDelaySec * 1000) : DEFAULT_DELAY_MS
  const truncatedSitemaps: string[] = []
  const fetchXml = xmlFetcher(get, delayMs, truncatedSitemaps)
  const declared = robots.sitemaps.filter(s => { try { return bare(new URL(s).hostname) === bare(site.hostname) } catch { return false } })
  const roots = declared.length ? [declared] : DEFAULT_SITEMAPS.map(p => [site.origin + p])
  for (const group of roots) {
    const walk = await walkSitemaps(group, fetchXml, Number.MAX_SAFE_INTEGER)
    const all = pageUrls(walk.urls, site.hostname)
    if (!all.length) continue
    const allowed = all.filter(u => robotsAllows(robots, new URL(u).pathname + new URL(u).search))
    const ordered = [...allowed.filter(isRoot), ...allowed.filter(u => !isRoot(u))].slice(0, cap)
    return { ok: true, robots, urls: ordered, totalFound: all.length, skippedByRobots: all.length - allowed.length, delayMs, sitemaps: walk.sitemapsRead, sitemapsFailed: walk.sitemapsFailed, sitemapsSkipped: walk.sitemapsSkipped, truncatedSitemaps }
  }
  return { ok: false, reason: `No sitemap with page URLs was found for ${site.hostname} (robots.txt Sitemap lines, then ${DEFAULT_SITEMAPS.join(', ')}).` }
}
