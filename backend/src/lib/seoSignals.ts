import type { KeywordRow, NarrativeFinding } from './seoNarrative'
import type { Profile } from './seoParsers'
import type { SiteChecks } from '../services/siteChecks'

// Yes/no facts derived from fetched data. The narrative, the plan and the
// SEO gap ledger all read the same signals so they can never disagree.

export interface SignalInput {
  keywords: KeywordRow[]
  findings: NarrativeFinding[]
  profile: Profile | null
  site: SiteChecks | null
}

export const fmt = (n: number) => n.toLocaleString('en-US')
export const digits = (s: string) => s.replace(/\D/g, '').slice(-10)

export function shortPath(raw: string): string {
  const u = raw.split(' ')[0]
  try { const p = new URL(u).pathname || '/'; return p.length > 40 ? `${p.slice(0, 39)}…` : p } catch { return u.slice(0, 40) }
}

export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

export function bareHost(raw: string): string {
  try { return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.replace(/^www\./, '') } catch { return raw.replace(/^www\./, '') }
}

export function rankStats(i: Pick<SignalInput, 'keywords' | 'findings'>) {
  const kw = i.keywords
  return {
    kw: kw.length,
    top10: kw.filter(k => k.organicRank !== null && k.organicRank <= 10).length,
    inMap: kw.filter(k => k.mapPosition !== null && k.mapPosition <= 3).length,
    issues: i.findings.filter(f => f.severity !== 'info').length,
    critical: i.findings.filter(f => f.severity === 'critical').length,
  }
}

export function phoneMismatch(i: Pick<SignalInput, 'profile' | 'site'>): { gbp: string; site: string[] } | null {
  const gbp = i.profile?.phone
  const site = i.site
  if (!gbp || !site || site.pagesFetched === 0 || site.phones.length === 0) return null
  return site.phones.some(p => digits(p) === digits(gbp)) ? null : { gbp, site: site.phones.slice(0, 3) }
}

export function noSchema(i: Pick<SignalInput, 'site'>): boolean {
  return !!i.site && i.site.pagesFetched > 0 && !i.site.hasLocalBusinessSchema
}

// The website the Google profile points at, when it isn't the audited domain.
export function profileSiteMismatch(profile: Profile | null, domain: string): string | null {
  if (!profile?.website) return null
  const host = bareHost(profile.website)
  const mine = bareHost(domain)
  return host === mine || host.endsWith(`.${mine}`) ? null : host
}

export interface FindingGroup { count: number; urls: string[] }

function group(findings: NarrativeFinding[], re: RegExp): FindingGroup {
  const hits = findings.filter(f => re.test(f.type))
  return { count: hits.reduce((n, f) => n + f.count, 0), urls: [...new Set(hits.flatMap(f => f.urls.map(u => u.split(' ')[0])))].slice(0, 3) }
}

export function groupFindings(findings: NarrativeFinding[]) {
  return {
    duplicates: group(findings, /duplicate/),
    thin: group(findings, /thin-content/),
    broken: group(findings, /broken|server-error|redirect/),
    titles: group(findings, /title|meta-description/),
  }
}
