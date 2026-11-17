import { ledgerRows } from '../report/derive/ledger'
import { ReportData, isOk } from '../report/types'
import type { SeoFacts } from './seoFacts'

// Facts for the pitch pipeline when the stored report is the 13-page format (report_version 2).
// The gap ledger is the finding list of the report itself (derive/ledger.ts), so a redesign can
// only cite what the report measured. lib/seoFacts.ts keeps building facts for v0 reports.

const fmt = (n: number): string => n.toLocaleString('en-US')

export function parseRunData(raw: unknown): ReportData | null {
  const parsed = ReportData.safeParse(raw)
  return parsed.success ? parsed.data : null
}

function napOf(r: ReportData): SeoFacts['nap'] {
  const loc = r.meta.locations[0]
  const row = isOk(r.profiles) ? r.profiles.rows[0] : undefined
  if (!row && !loc.address && !loc.phone) return null
  return {
    name: r.meta.company.name, address: loc.address ?? '', phone: row?.phone ?? loc.phone ?? '', website: r.meta.company.url,
    categories: row?.categories ?? [], claimed: row?.claimed ?? false, rating: row ? row.rating : null, reviews: row ? row.reviews : null,
  }
}

function siteOf(r: ReportData): SeoFacts['site'] {
  if (!isOk(r.website)) return { phones: [], platform: null, schemaTypes: [], pagesChecked: 0 }
  const { localPhone, missingSchema } = r.website.defects
  const phone = localPhone.evidence?.sitePhone
  const kind = missingSchema.evidence?.pagesWithLocalBusinessKind
  return { phones: phone ? [phone] : [], platform: null, schemaTypes: kind ? [kind] : [], pagesChecked: r.website.sitemap.pagesFetched }
}

function keywordsOf(r: ReportData): SeoFacts['priorityKeywords'] {
  if (!isOk(r.standing)) return []
  const volumes = new Map(isOk(r.volumes) ? r.volumes.rows.map(v => [v.query, v.volume]) : [])
  return r.standing.citySearches
    .map(c => ({ keyword: c.query, volume: volumes.get(c.query) ?? null, mapPosition: c.mapPosition, organicRank: c.websiteBest, winners: c.mapWinners.map(w => w.name) }))
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
}

function protectOf(r: ReportData): string[] {
  const out: string[] = []
  if (isOk(r.standing)) for (const c of r.standing.citySearches) if (c.mapPosition !== null && c.mapPosition <= 3) out.push(`In the map pack at #${c.mapPosition} for "${c.query}"`)
  if (isOk(r.profiles) && r.profiles.totalReviews >= 25) out.push(`${fmt(r.profiles.totalReviews)} Google reviews across ${r.profiles.rows.length} profile${r.profiles.rows.length === 1 ? '' : 's'}: never imply fewer or invent any`)
  return out
}

function baselineOf(r: ReportData, businessType: string): string[] {
  const nap = napOf(r)
  const place = r.meta.locations[0].city
  return [
    `Title: 60 characters or fewer, with ${r.meta.company.name}, ${businessType}, ${place}`,
    `One H1 for the main service in ${place}`,
    nap ? `NAP exactly as on Google: ${[nap.name, nap.address, nap.phone].filter(Boolean).join(', ')}` : 'NAP: not fetched, ask before writing any',
    'Phone as a tel: link everywhere it appears',
    'LocalBusiness JSON-LD with only the facts above',
    'Descriptive alt text, explicit image sizes, lazy-load below the fold',
  ]
}

export function buildFactsFromRun(r: ReportData, businessType: string): SeoFacts {
  return {
    business: { name: r.meta.company.name, domain: r.meta.company.domain, url: r.meta.company.url, type: businessType, city: r.meta.locations[0].city },
    nap: napOf(r),
    site: siteOf(r),
    priorityKeywords: keywordsOf(r),
    // The 13-page run does not harvest site photos; the brief then asks for placeholders.
    images: [],
    hero: null,
    protect: protectOf(r),
    ledger: ledgerRows(r, r.findings),
    baseline: baselineOf(r, businessType),
    unknowns: ['Opening hours', 'Photos and logo (use placeholders, never scraped images)', 'Service list and prices', 'Internal URLs beyond the crawl: audit the live page before linking'],
  }
}

// What the lead created from a report needs: the Google profile's phone, address and rating.
export function leadProfileOf(r: ReportData): { phone: string | null; address: string | null; rating: number | null; reviews: number | null } {
  const loc = r.meta.locations[0]
  const row = isOk(r.profiles) ? r.profiles.rows[0] : undefined
  return { phone: row?.phone ?? loc.phone, address: loc.address, rating: row && row.reviews > 0 ? row.rating : null, reviews: row ? row.reviews : null }
}
