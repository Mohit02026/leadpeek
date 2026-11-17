export type Severity = 'critical' | 'warning' | 'info'
export type Category = 'Indexing & crawling' | 'Titles & descriptions' | 'Content' | 'Links'

export interface Finding {
  severity: Severity
  title: string
  type: string
  category: Category
  count: number
  fix: string
  urls: string[]
}

export interface PageRow {
  url: string
  status: string
  title: string
  description: string
  words: string
  indexable: string
  fetch: string
}

export interface SectionResult {
  ok: boolean
  text?: string
  error?: string
}

const HEADER = /^\[(critical|warning|info)\]\s+(.+?)\s+\(([a-z0-9-]+)\):\s+(\d+)\s+affected pages?/

const CATEGORY_RULES: Array<[RegExp, Category]> = [
  [/title|meta-description/, 'Titles & descriptions'],
  [/thin-content|h1|duplicate-content|alt/, 'Content'],
  [/link|orphan/, 'Links'],
]

export function categoryFor(type: string): Category {
  return CATEGORY_RULES.find(([re]) => re.test(type))?.[1] ?? 'Indexing & crawling'
}

export function parseIssues(text: string): Finding[] {
  const findings: Finding[] = []
  let current: Finding | null = null
  for (const line of text.split('\n')) {
    const head = HEADER.exec(line)
    if (head) {
      current = {
        severity: head[1] as Severity, title: head[2], type: head[3],
        category: categoryFor(head[3]), count: Number(head[4]), fix: '', urls: [],
      }
      findings.push(current)
    } else if (current && line.trim().startsWith('Fix:')) {
      // The PDF font has no arrow glyph, so OpenSEO's "H1 → H2" would print as junk.
      current.fix = line.trim().slice(4).trim().replace(/\s*→\s*/g, ' > ')
    } else if (current && line.trim().startsWith('- ')) {
      current.urls.push(line.trim().slice(2))
    }
  }
  return findings
}

export function parsePages(text: string): PageRow[] {
  const lines = text.split('\n').filter(l => l.includes(' | '))
  return lines.slice(1).map(line => {
    const c = line.split(' | ').map(s => s.trim())
    return { url: c[0], status: c[1], title: c[3] ?? '', description: c[4] ?? '', words: c[5] ?? '', indexable: c[6] ?? '', fetch: c[2] ?? '' }
  })
}

import type { BacklinkStats, Profile, ProfileReview } from './seoParsers'
import { parseBacklinks, parseProfile, parseRanked, parseReviews, parseSerp, parseVolumes } from './seoParsers'
import type { RankedKeyword } from './seoParsers'
import { buildNarrative } from './seoNarrative'
import type { KeywordRow, Narrative } from './seoNarrative'
import type { SiteChecks } from '../services/siteChecks'

export type { KeywordRow, Narrative }

export interface SeoReportData {
  domain: string
  targetUrl: string
  businessType: string
  businessName: string
  city: string
  generatedAt: string
  pagesCrawled: number
  counts: Record<Severity, number>
  findings: Finding[]
  notes: string[]
  keywords: KeywordRow[]
  profile: Profile | null
  backlinks: BacklinkStats | null
  ranked: RankedKeyword[]
  site: SiteChecks | null
  // Test / thank-you / copy pages Google can find. Optional: older reports lack it.
  junkUrls?: string[]
  // Latest Google reviews, newest first. Optional: older reports and runs where
  // the review fetch failed lack it.
  reviews?: ProfileReview[]
  narrative: Narrative
}

export interface BuildInput {
  domain: string
  targetUrl: string
  businessType: string
  businessName: string
  city: string
  sections: Record<string, SectionResult>
}

function unreadableFinding(page: PageRow): Finding {
  return {
    severity: 'critical', type: 'site-unreadable', category: 'Indexing & crawling', count: 1, urls: [page.url],
    title: "We couldn't read your website",
    fix: 'Our crawler could not load the page. Check that the site is online and that its security settings let search crawlers in. If Google cannot load it either, nothing else in this report matters until that is fixed.',
  }
}

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, warning: 1, info: 2 }
// Whole path segments only, so "latest" or "contest" don't count as test pages.
const JUNK_PATH = /(^|[/-])(test|thank-?you|thanks|staging|demo|sandbox|copy)([/-]|$)|-2\/?$|elementor-\d+/i

function countBySeverity(findings: Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, warning: 0, info: 0 }
  for (const f of findings) counts[f.severity] += 1
  return counts
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

function keywordRows(input: BuildInput): KeywordRow[] {
  const serp = input.sections.serp?.ok ? parseSerp(input.sections.serp.text ?? '') : []
  const volumes = input.sections.metrics?.ok ? parseVolumes(input.sections.metrics.text ?? '') : {}
  const me = norm(input.businessName)
  return serp.map(r => {
    const pack = r.rows.filter(x => x.type === 'local_pack')
    const mine = me ? pack.findIndex(x => norm(x.title).includes(me) || me.includes(norm(x.title))) : -1
    const organic = r.rows.find(x => x.type === 'organic' && (x.domain === input.domain || x.domain.endsWith(`.${input.domain}`)))
    const rivals = pack.length ? pack.map(x => x.title) : r.rows.filter(x => x.type === 'organic').map(x => x.domain)
    return {
      keyword: r.keyword,
      volume: volumes[r.keyword.toLowerCase()] ?? null,
      mapPosition: mine >= 0 ? mine + 1 : null,
      organicRank: organic?.organicRank ?? null,
      winners: rivals.filter(Boolean).slice(0, 3),
    }
  })
}

const LABELS: Record<string, string> = {
  issues: 'issue report', pages: 'page list', status: 'crawl progress', serp: 'search rankings',
  metrics: 'search volumes', ranked: 'current rankings', backlinks: 'backlinks', profile: 'Google profile', reviews: 'Google reviews', location: 'city lookup',
}

function sectionNotes(sections: Record<string, SectionResult>): string[] {
  return Object.entries(sections)
    .filter(([, s]) => !s.ok)
    .map(([key, s]) => `Could not read the ${LABELS[key] ?? key}: ${s.error ?? 'unknown error'}`)
}

function siteChecksOf(sections: Record<string, SectionResult>): SiteChecks | null {
  const raw = sections.site?.ok ? sections.site.text : undefined
  return raw ? (JSON.parse(raw) as SiteChecks) : null
}

export function buildReport(input: BuildInput): SeoReportData {
  const findings = parseIssues(input.sections.issues?.text ?? '')
  const allPages = parsePages(input.sections.pages?.text ?? '')
  const pages = allPages.filter(p => p.fetch === 'ok')
  if (allPages.length > 0 && pages.length === 0) findings.unshift(unreadableFinding(allPages[0]))
  const keywords = keywordRows(input)
  const profile = input.sections.profile?.ok ? parseProfile(input.sections.profile.text ?? '') : null
  const reviews = input.sections.reviews?.ok ? parseReviews(input.sections.reviews.text ?? '') : []
  const backlinks = input.sections.backlinks?.ok ? parseBacklinks(input.sections.backlinks.text ?? '') : null
  const site = siteChecksOf(input.sections)
  const ranked = input.sections.ranked?.ok ? parseRanked(input.sections.ranked.text ?? '').filter(r => r.rank <= 30).slice(0, 6) : []
  const junkUrls = pages.map(p => p.url).filter(u => { try { return JUNK_PATH.test(new URL(u).pathname) } catch { return false } })
  const narrative = buildNarrative({
    domain: input.domain, businessName: input.businessName, city: input.city, businessType: input.businessType,
    pagesCrawled: pages.length, junkUrls, findings, keywords, profile, backlinks, site, ranked,
  })
  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
  return {
    domain: input.domain, targetUrl: input.targetUrl, businessType: input.businessType,
    businessName: input.businessName, city: input.city, generatedAt: new Date().toISOString(),
    pagesCrawled: pages.length, counts: countBySeverity(findings), findings, notes: sectionNotes(input.sections),
    keywords, profile, backlinks, ranked, site, junkUrls, narrative,
    ...(reviews.length ? { reviews } : {}),
  }
}
