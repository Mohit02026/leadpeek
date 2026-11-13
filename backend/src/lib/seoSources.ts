import type { SeoReportData } from './seoReport'
import { fmt } from './seoSignals'

// One row per kind of data shown in the report: what it is, the OpenSEO tool
// or check it came from, and the exact detail (keywords searched, pages
// fetched). Rows appear only for data the report actually has.

export interface SourceRow { what: string; source: string; detail: string }

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

function rankingRows(r: SeoReportData): SourceRow[] {
  if (!r.keywords.length) return []
  const where = r.city ? `${r.city} location` : 'US location'
  const rows: SourceRow[] = [{
    what: 'Page one and map pack positions, who wins instead',
    source: 'OpenSEO get_serp_results: live Google desktop results',
    detail: `${where}, top 20. Searches: ${r.keywords.map(k => k.keyword).join('; ')}.`,
  }]
  if (r.keywords.some(k => k.volume !== null)) rows.push({ what: 'Monthly search volumes', source: 'OpenSEO get_keyword_metrics: Google Ads estimates', detail: `${r.keywords.filter(k => k.volume !== null).length} of ${r.keywords.length} searches had a volume.` })
  return rows
}

function siteRows(r: SeoReportData): SourceRow[] {
  const rows: SourceRow[] = []
  if (r.pagesCrawled) rows.push({ what: 'Website issues, titles, duplicates, broken links', source: 'OpenSEO site audit: run_site_audit, get_audit_issues, get_audit_pages', detail: `${r.pagesCrawled} pages of ${r.domain} crawled; ${r.findings.length} issue types found.` })
  if (r.site?.pagesFetched) {
    const found = [r.site.platform ? `platform: ${r.site.platform}` : '', r.site.phones.length ? `phones: ${r.site.phones.slice(0, 3).join(', ')}` : 'no phone number found', `schema: ${r.site.schemaTypes.slice(0, 4).join(', ') || 'none'}`].filter(Boolean)
    rows.push({ what: 'Phone numbers and business schema on the site', source: 'Direct read of the page code by our server', detail: `${r.site.pagesFetched} pages fetched; ${found.join('; ')}.` })
  }
  return rows
}

function profileRows(r: SeoReportData): SourceRow[] {
  const rows: SourceRow[] = []
  if (r.profile) rows.push({ what: 'Reviews, rating, categories, address, phone', source: 'OpenSEO get_business_profile: Google Business Profile', detail: `Profile "${r.profile.title}"${r.profile.reviews !== null ? `, ${fmt(r.profile.reviews)} reviews` : ''}.` })
  if (r.ranked.length) rows.push({ what: 'What you already rank for', source: 'OpenSEO get_ranked_keywords', detail: `${r.ranked.length} searches where ${r.domain} ranks in the top 30: ${r.ranked.map(k => k.keyword).join('; ')}.` })
  if (r.backlinks) rows.push({ what: 'Websites linking to you, authority score', source: 'OpenSEO get_backlinks_overview', detail: `${fmt(r.backlinks.referringDomains)} referring domains. The listed sites are low-spam ones only.` })
  return rows
}

export function buildSources(r: SeoReportData): SourceRow[] {
  const rows = [...rankingRows(r), ...siteRows(r), ...profileRows(r)]
  rows.push({ what: 'Findings, plan and targets', source: 'Exchange Four analysis', detail: 'Written from the data above. No figure in the plan comes from anywhere else. Targets are goals, not promises.' })
  rows.push({ what: 'Client results on the Proof page', source: 'Exchange Four client records', detail: 'Our own work, unrelated to this business.' })
  for (const note of r.notes) rows.push({ what: 'Not included', source: 'Data unavailable on this run', detail: clip(note, 160) })
  return rows
}
