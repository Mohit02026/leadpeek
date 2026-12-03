import { isChallenge } from '../../../pitch/fetch/classify'
import { bodyText } from '../website/http'
import type { Fetched, Getter } from '../website/http'
import { parseRobots } from '../website/robots'
import { walkSitemaps } from '../website/sitemap'
import type { ListedAudit } from './parse'

// When a paid audit cannot pay off. Both checks are free and run before run_site_audit:
//   - an earlier audit of this site inside the reuse window read 1 page or failed (read from the free list alone);
//   - the home page links to no other page and no sitemap lists one, so a crawl would read one page.
// A page we cannot judge (no answer, a wall, not HTML) never blocks the audit: the paid crawl then decides.

const DAY_MS = 86_400_000
const FILE = /\.(?:pdf|jpe?g|png|gif|webp|svg|ico|zip|docx?|xlsx?|pptx?|mp[34]|mov|avi|css|js|json|txt|xml)$/i
const NOT_A_PAGE = /^(?:#|mailto:|tel:|sms:|javascript:|data:)/i
const DEFAULT_SITEMAPS = ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml', '/sitemap-index.xml']
const MIN_LINKED_PAGES = 2

export const ONE_PAGE_REASON = 'The home page links to no other page, so a paid crawl would read one page.'

const bare = (h: string): string => h.replace(/^www\./, '').toLowerCase()
const days = (n: number): string => (n <= 0 ? 'today' : n === 1 ? '1 day ago' : `${n} days ago`)
const ageOf = (from: string, to: string): number => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / DAY_MS)
const pathKey = (u: URL): string => `${u.pathname.replace(/\/+$/, '')}${u.search}`

function sameHost(url: string, domain: string): boolean {
  try { return bare(new URL(url).hostname) === bare(domain) } catch { return false }
}

export interface ThinPastAudit { audit: ListedAudit; when: string }

export const ageText = (from: string, runDate: string): string => days(ageOf(from, runDate))

// The newest audit of this site inside the window that read 1 page (or none) or ended as failed. A completed audit of
// 5 or more pages is never here: the reuse code reads it.
export function thinPastAudit(list: ListedAudit[], domain: string, runDate: string, maxAgeDays: number): ThinPastAudit | null {
  const thin = list
    .filter(a => sameHost(a.url, domain) && a.date !== null && ageOf(a.date, runDate) <= maxAgeDays && (a.status === 'failed' || (a.status === 'completed' && a.pages <= 1)))
    .sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''))[0]
  if (!thin?.date) return null
  return { audit: thin, when: ageText(thin.date, runDate) }
}

export function thinReason(past: ThinPastAudit): string {
  return past.audit.status === 'failed'
    ? `An audit of this site ${past.when} failed; another would likely fail the same.`
    : `An audit of this site ${past.when} read 1 page; another would likely read the same.`
}

export function pastFailureReason(list: ListedAudit[], domain: string, runDate: string, maxAgeDays: number): string | null {
  const past = thinPastAudit(list, domain, runDate, maxAgeDays)
  return past ? thinReason(past) : null
}

const WALL_STATUS = new Set([401, 403, 429, 503])

// A wall on the home page: a block status, or a challenge page. Status null means a challenge served with a 200. Anything
// else, and any response that cannot be judged, is null so the caller keeps its own reason.
export function wallOf(f: Fetched): { status: number | null } | null {
  if (f.failure || f.httpStatus === null) return null
  if (WALL_STATUS.has(f.httpStatus)) return { status: f.httpStatus }
  if (f.httpStatus < 200 || f.httpStatus >= 300 || f.truncated) return null
  const text = bodyText(f)
  return isChallenge({ html: text, httpStatus: f.httpStatus, title: '', textChars: text.length }) ? { status: null } : null
}

// The audit crawler reads the same block page a plain request gets, so the reason names the block, not the site's size.
export function blockedAuditReason(status: number | null, when: string): string {
  const how = status === null ? 'challenge page' : `HTTP ${status}`
  return `The site blocks our audit crawler (${how}), so an OpenSEO audit would read only the block page. An audit of this site ${when} read 1 page.`
}

// Distinct pages of this site the HTML links to, other than the page it is.
export function internalLinks(html: string, pageUrl: string, domain: string): string[] {
  const self = new Set<string>([''])
  try { self.add(pathKey(new URL(pageUrl))) } catch { /* a bad page url only means "/" is the page */ }
  const found = new Set<string>()
  for (const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi)) {
    const href = (m[1] ?? m[2] ?? m[3] ?? '').trim()
    if (!href || NOT_A_PAGE.test(href)) continue
    try {
      const u = new URL(href, pageUrl)
      if (!/^https?:$/.test(u.protocol) || bare(u.hostname) !== bare(domain) || FILE.test(u.pathname)) continue
      if (!self.has(pathKey(u))) found.add(pathKey(u))
    } catch { /* a malformed href is not a page */ }
  }
  return [...found]
}

function readable(f: Fetched): string | null {
  if (f.failure || f.httpStatus === null || f.httpStatus < 200 || f.httpStatus >= 300 || f.truncated) return null
  const text = bodyText(f)
  if (!/html/i.test(f.contentType) && !/^\s*<(?:!doctype|html)/i.test(text)) return null
  return isChallenge({ html: text, httpStatus: f.httpStatus, title: '', textChars: text.length }) ? null : text
}

async function sitemapListsPages(origin: string, homePath: string, robots: Fetched | null, get: Getter): Promise<boolean> {
  const fetchXml = async (url: string): Promise<string | null> => {
    const res = await get(url, { maxBytes: 5_000_000, accept: 'application/xml,text/xml,*/*;q=0.5' })
    const text = res.failure || res.httpStatus !== 200 ? '' : bodyText(res)
    return /<(?:urlset|sitemapindex)\b/i.test(text) ? text : null
  }
  const declared = robots && robots.httpStatus === 200 ? parseRobots(bodyText(robots)).sitemaps : []
  const groups = declared.length ? [declared] : DEFAULT_SITEMAPS.map(p => [origin + p])
  for (const group of groups) {
    const walk = await walkSitemaps(group, fetchXml, 50)
    const others = walk.urls.filter(u => { try { const k = pathKey(new URL(u)); return k !== '' && k !== homePath } catch { return false } })
    if (others.length || walk.sitemapsSkipped) return true
  }
  return false
}

// The reason a paid crawl of this origin would read one page, or null when it might read more (or when that cannot be told).
export async function onePageReason(origin: string, domain: string, robots: Fetched | null, get: Getter): Promise<string | null> {
  const home = await get(`${origin}/`)
  const html = readable(home)
  if (html === null) return null
  if (internalLinks(html, home.finalUrl, domain).length >= MIN_LINKED_PAGES) return null
  const homePath = (() => { try { return pathKey(new URL(home.finalUrl)) } catch { return '' } })()
  return (await sitemapListsPages(origin, homePath, robots, get)) ? null : ONE_PAGE_REASON
}
