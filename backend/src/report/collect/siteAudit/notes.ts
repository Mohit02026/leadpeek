import type { SiteAudit } from '../../types/website'
import { ageDays } from '../siteAudit'
import type { AuditResult } from './types'

// Page 9 caveats about the OpenSEO audit: reused (and how old), failed or unavailable, how it compares with
// our own crawl, and what it saw that the six checks do not cover. Short on purpose: they print in the footer.

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
const trim = (s: string, n = 240): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

export interface CrawlView { status: 'ok'; pagesFetched: number; urlsInSitemap: number; sitemapSizeKnown?: boolean }

function reusedNote(a: SiteAudit, runDate: string): string {
  const days = ageDays(a.auditedOn, runDate)
  return `The OpenSEO audit of ${a.pages} pages was reused (${days <= 0 ? 'from today' : `${plural(days, 'day', 'days')} old`}); no new audit was run.`
}

function compareNote(a: SiteAudit, crawl: CrawlView): string | null {
  const gap = Math.abs(a.pages - crawl.pagesFetched)
  return gap >= Math.max(3, Math.round(Math.max(a.pages, crawl.pagesFetched) * 0.1))
    ? `The OpenSEO audit read ${a.pages} pages and our crawl read ${crawl.sitemapSizeKnown === false ? `${crawl.pagesFetched}` : `${crawl.pagesFetched} of ${crawl.urlsInSitemap} in the sitemap`}; the six checks use our crawl.`
    : null
}

function flaggedNote(a: SiteAudit, rowsRead: number): string | null {
  const { httpErrors: e, notIndexable: n } = a.inSitemap
  if (!e && !n) return null
  const floor = a.pages > rowsRead ? ` (first ${rowsRead} of ${a.pages} pages)` : ''
  return `The audit also saw ${plural(e, 'sitemap page', 'sitemap pages')} with an HTTP error and ${n} not indexable${floor}; the six checks do not cover these.`
}

// `crawl`: our own crawl's counts when that section is ok, else null.
export function auditNotes(r: AuditResult | null, crawl: CrawlView | null, runDate: string, builtFromCrawl = false): string[] {
  if (!r) return []
  if (builtFromCrawl && r.state !== 'ok') return [trim(`The OpenSEO audit was not used: ${r.reason} The audit page uses our own crawl of the site instead.`)]
  if (r.state === 'failed') return [trim(`The OpenSEO audit did not read the site (${r.reason}); it adds no evidence and is not a clean result.`)]
  if (r.state !== 'ok') return [trim(`OpenSEO audit evidence is not available: ${r.reason}`)]
  const a = r.evidence
  if (!crawl) return [trim(`The OpenSEO audit read ${a.pages} pages (${a.reused ? 'reused' : 'new'}), but our own crawl could not read the site, so the audit is not shown.`)]
  return [a.reused ? reusedNote(a, runDate) : null, compareNote(a, crawl), flaggedNote(a, r.rowsRead)].filter((x): x is string => x !== null)
}
