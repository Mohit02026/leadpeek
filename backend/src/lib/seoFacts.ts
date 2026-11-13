import type { SeoReportData } from './seoReport'
import type { ImageAsset } from './siteImages'
import { distinctPhotos, isStock, pickHero } from './siteImages'
import { fmt, groupFindings, joinList, noSchema, phoneMismatch, profileSiteMismatch, shortPath } from './seoSignals'

// Facts and the SEO Gap Ledger, in the shape the pitch-page designer skill
// expects: every finding gets a row with evidence, a scope (what the redesigned
// page can fix vs what needs work elsewhere) and where the fix lives. Built only
// from the report, so a page generated from it cannot cite anything we did not fetch.

export type Scope = 'On-page' | 'Site-level' | 'Off-page'
export interface LedgerRow { id: number; finding: string; evidence: string; scope: Scope; fix: string; where: string }

export interface SeoFacts {
  business: { name: string; domain: string; url: string; type: string; city: string }
  nap: { name: string; address: string; phone: string; website: string; categories: string[]; claimed: boolean; rating: number | null; reviews: number | null } | null
  site: { phones: string[]; platform: string | null; schemaTypes: string[]; pagesChecked: number }
  priorityKeywords: Array<{ keyword: string; volume: number | null; mapPosition: number | null; organicRank: number | null; winners: string[] }>
  // The client's own photos found on their site, best first. Stock and other
  // companies' files are already excluded. Linked, never copied.
  images: ImageAsset[]
  hero: ImageAsset | null
  protect: string[]
  ledger: LedgerRow[]
  baseline: string[]
  unknowns: string[]
}

type Draft = Omit<LedgerRow, 'id'>

const list = (urls: string[]) => urls.map(shortPath).join(', ')
const NOT_COVERED = /duplicate|thin-content|broken|server-error|redirect|title|meta-description|site-unreadable/

function sitePhoneRow(r: SeoReportData): Draft[] {
  const mm = phoneMismatch(r)
  if (!mm) return []
  return [{ finding: `The Google phone ${mm.gbp} is not on the website`, evidence: `Pages show ${mm.site.join(', ')}; ${r.site?.pagesFetched} pages checked`, scope: 'On-page', fix: `Show ${mm.gbp} as a tel: link, exactly as on Google`, where: 'Header, hero CTA, footer, contact section' }]
}

function schemaRow(r: SeoReportData): Draft[] {
  if (!noSchema(r)) return []
  const p = r.profile
  const facts = p ? ` using only the profile facts (${[p.title, p.address, p.phone].filter(Boolean).join(', ')})` : ''
  return [{ finding: 'No LocalBusiness schema', evidence: `None of ${r.site?.pagesFetched} pages checked carry it`, scope: 'On-page', fix: `Add LocalBusiness JSON-LD${facts}. Never invent hours or coordinates`, where: 'Page head' }]
}

function titleRow(r: SeoReportData): Draft[] {
  const t = groupFindings(r.findings).titles
  if (!t.count) return []
  return [{ finding: `${t.count} title and description problems`, evidence: t.urls.length ? `e.g. ${list(t.urls)}` : 'OpenSEO site audit', scope: 'On-page', fix: `Write the title (60 characters or fewer: ${r.businessName || r.domain}, ${r.businessType}${r.city ? `, ${r.city}` : ''}) and a meta description under 155 characters`, where: 'title, meta description' }]
}

function siteLevelRows(r: SeoReportData): Draft[] {
  const g = groupFindings(r.findings)
  const rows: Draft[] = []
  const add = (n: number, finding: string, urls: string[], fix: string) => { if (n) rows.push({ finding, evidence: urls.length ? `e.g. ${list(urls)}` : 'OpenSEO site audit', scope: 'Site-level', fix, where: 'Handoff note' }) }
  add(g.duplicates.count, `${g.duplicates.count} duplicate pages`, g.duplicates.urls, 'Merge into one page each with 301 redirects. Link the redesign to the surviving URL')
  add(g.thin.count, `${g.thin.count} thin pages`, g.thin.urls, 'Expand with real content, or noindex')
  add(g.broken.count, `${g.broken.count} broken or redirecting links`, g.broken.urls, 'Fix the targets or remove the links')
  const junk = r.junkUrls ?? []
  add(junk.length, `${junk.length} test, thank-you or copy pages Google can find`, junk, 'Noindex or remove')
  if (r.findings.some(f => f.type === 'site-unreadable')) rows.unshift({ finding: 'The crawler could not read the site', evidence: 'OpenSEO site audit', scope: 'Site-level', fix: 'Check hosting and security settings before anything else', where: 'Handoff note' })
  return rows
}

function otherFindingRows(r: SeoReportData): Draft[] {
  return r.findings.filter(f => !NOT_COVERED.test(f.type)).map(f => ({
    finding: `${f.title} (${f.count} page${f.count === 1 ? '' : 's'})`, evidence: f.urls.length ? `e.g. ${list(f.urls.slice(0, 3))}` : 'OpenSEO site audit',
    scope: /h1|alt|heading|canonical|schema/.test(f.type) ? 'On-page' as const : 'Site-level' as const, fix: f.fix || 'See the audit', where: 'Handoff note',
  }))
}

function profileRows(r: SeoReportData): Draft[] {
  const p = r.profile
  if (!p) return []
  const rows: Draft[] = []
  const off = (finding: string, evidence: string, fix: string) => rows.push({ finding, evidence, scope: 'Off-page', fix, where: 'Handoff note' })
  if (!p.claimed) off('Google profile not claimed', 'Google Business Profile', 'Claim it')
  if (p.categories.length === 1) off(`Only one profile category (${p.categories[0]})`, 'Google Business Profile', 'Add a category for each other service')
  const other = profileSiteMismatch(p, r.domain)
  if (other) off(`The profile links to ${other}, not ${r.domain}`, 'Google Business Profile', `Point it at ${r.domain}`)
  if ((p.breakdown[1] ?? 0) > 0) off(`${p.breakdown[1]} one-star reviews`, `${p.reviews !== null ? fmt(p.reviews) : 'n/a'} reviews in all`, 'Reply to each one. Add a review link on the page')
  if (r.backlinks && r.backlinks.referringDomains < 25) off(`Only ${r.backlinks.referringDomains} websites link to the site`, 'OpenSEO backlink overview', 'Earn local links. No bought links')
  return rows
}

function keywordRows(r: SeoReportData): Draft[] {
  return [...r.keywords].filter(k => k.volume && (k.organicRank === null || k.organicRank > 10))
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)).slice(0, 3)
    .map(k => ({ finding: `Not on page one for "${k.keyword}"`, evidence: `${fmt(k.volume ?? 0)} searches a month; ${k.winners[0] ? `${k.winners[0]} wins today` : 'rivals win today'}`, scope: 'On-page' as const, fix: `Use "${k.keyword}" naturally in the H1 and heading outline`, where: 'H1, H2s, title' }))
}

function ownImages(r: SeoReportData): ImageAsset[] {
  return distinctPhotos((r.site?.images ?? []).filter(i => !isStock(i) && i.score > 0)).slice(0, 8)
}

function protectList(r: SeoReportData): string[] {
  const out = r.ranked.filter(k => k.rank <= 10).map(k => `Ranks #${k.rank} for "${k.keyword}" (${fmt(k.volume)} a month): keep that page and wording`)
  for (const k of r.keywords) {
    if (k.mapPosition !== null && k.mapPosition <= 3) out.push(`In the map pack at #${k.mapPosition} for "${k.keyword}"`)
  }
  if (r.profile?.reviews && r.profile.reviews >= 25) out.push(`${fmt(r.profile.reviews)} Google reviews${r.profile.rating ? ` at ${r.profile.rating.toFixed(1)} stars` : ''}: never imply fewer or invent any`)
  return out
}

function baselineList(r: SeoReportData): string[] {
  const p = r.profile
  const place = r.city ? ` in ${r.city}` : ''
  return [
    `Title: 60 characters or fewer, with ${r.businessName || r.domain}, ${r.businessType}${place}`,
    `One H1 for the main service${place}`,
    p ? `NAP exactly as on Google: ${joinList([p.title, p.address, p.phone].filter(Boolean))}` : 'NAP: not fetched, ask before writing any',
    'Phone as a tel: link everywhere it appears',
    'LocalBusiness JSON-LD with only the facts above',
    'Descriptive alt text, explicit image sizes, lazy-load below the fold',
  ]
}

export function buildFacts(stored: SeoReportData): SeoFacts {
  // Reports stored by earlier versions may lack newer fields.
  const r: SeoReportData = { ...stored, ranked: stored.ranked ?? [], notes: stored.notes ?? [], keywords: stored.keywords ?? [], findings: stored.findings ?? [] }
  const p = r.profile
  const drafts = [...sitePhoneRow(r), ...schemaRow(r), ...titleRow(r), ...keywordRows(r), ...siteLevelRows(r), ...otherFindingRows(r), ...profileRows(r)]
  return {
    business: { name: r.businessName || p?.title || r.domain, domain: r.domain, url: r.targetUrl, type: r.businessType, city: r.city },
    nap: p ? { name: p.title, address: p.address, phone: p.phone, website: p.website, categories: p.categories, claimed: p.claimed, rating: p.rating, reviews: p.reviews } : null,
    site: { phones: r.site?.phones ?? [], platform: r.site?.platform ?? null, schemaTypes: r.site?.schemaTypes ?? [], pagesChecked: r.site?.pagesFetched ?? 0 },
    priorityKeywords: [...r.keywords].sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0)),
    images: ownImages(r),
    hero: pickHero(ownImages(r)),
    protect: protectList(r),
    ledger: drafts.map((d, i) => ({ id: i + 1, ...d })),
    baseline: baselineList(r),
    unknowns: ['Opening hours', 'Photos and logo (use placeholders, never scraped images)', 'Service list and prices', 'Internal URLs beyond the crawl: audit the live page before linking'],
  }
}
