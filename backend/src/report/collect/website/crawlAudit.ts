import { SiteAudit, type AuditIssueType } from '../../types/website'
import type { Provenance } from '../../types/common'

// The fields of a crawled page the checks read. PageFacts satisfies this structurally.
export interface AuditPage {
  url: string
  title: string
  status: string
  metaDescription?: string
  headingLevels?: number[]
}

// The bar SiteAudit states: an audit that read the site means 5 pages or more. Fewer readable pages say nothing about the site.
const MIN_READABLE = 5
const TITLE_MAX = 60
const META_MAX = 160
const EXAMPLES = 3

interface Check {
  type: string
  title: string
  fix: string
  hit: (p: AuditPage) => boolean
  // Only judged when this holds for the readable pages: a crawl that cannot read meta descriptions must not claim they are missing.
  applies?: (readable: AuditPage[]) => boolean
}

// Slugs and titles match what pAudit.ts already words (KNOWN and the category table), so the page needs no new wording.
const CHECKS: Check[] = [
  { type: 'title-too-long', title: 'Title too long', fix: 'Shorten the title to about 50 to 60 characters with the main words first.', hit: p => p.title.trim().length > TITLE_MAX },
  { type: 'meta-description-too-long', title: 'Meta description too long', fix: 'Trim the description to about 150 to 160 characters so the reason to click is not cut off.', hit: p => (p.metaDescription ?? '').trim().length > META_MAX },
  { type: 'heading-levels-skip', title: 'Heading levels skip', fix: 'Use headings in order, h1 then h2 then h3, with no level skipped.', hit: p => skipsLevel(p.headingLevels) },
  { type: 'missing-title', title: 'Page title missing', fix: 'Give the page a short title that says what it is.', hit: p => p.title.trim() === '' },
  {
    type: 'missing-meta-description', title: 'Meta description missing', fix: 'Write a description of about 150 characters that gives a reason to click.',
    hit: p => p.metaDescription !== undefined && p.metaDescription.trim() === '',
    applies: readable => readable.some(p => p.metaDescription !== undefined),
  },
]

// A jump down of two or more levels (h1 to h3) is the only heading fault flagged. Going back up is normal.
function skipsLevel(levels: number[] | undefined): boolean {
  if (!levels) return false
  return levels.some((level, i) => i > 0 && level - levels[i - 1] >= 2)
}

// Path and query only: the report prints the domain once, in its locked lines. An unparsable address is kept as it is.
export function pathOf(url: string): string {
  try {
    const u = new URL(url)
    return `${u.pathname}${u.search}`
  } catch {
    return url
  }
}

function typesFor(readable: AuditPage[]): AuditIssueType[] {
  return CHECKS.flatMap((check): AuditIssueType[] => {
    if (check.applies && !check.applies(readable)) return []
    const hits = readable.filter(check.hit)
    if (hits.length === 0) return []
    return [{
      type: check.type,
      title: check.title,
      severity: 'notice',
      pages: hits.length,
      examples: hits.slice(0, EXAMPLES).map(p => pathOf(p.url)),
      fix: check.fix,
    }]
  }).sort((a, b) => b.pages - a.pages)
}

// null when fewer than MIN_READABLE pages were read ok. Blocked, error and needs-js pages never count.
export function crawlAuditOf(pages: AuditPage[], opts: { siteUrl: string; auditedOn: string; source: Provenance }): SiteAudit | null {
  const readable = pages.filter(p => p.status === 'ok')
  if (readable.length < MIN_READABLE) return null
  const types = typesFor(readable)
  // Issue entries, not distinct pages: one page can carry several problems and the audit counts each.
  const notice = types.reduce((n, t) => n + t.pages, 0)
  return SiteAudit.parse({
    auditId: `crawl-${opts.auditedOn}`,
    url: opts.siteUrl,
    auditedOn: opts.auditedOn,
    reused: false,
    pages: readable.length,
    issues: { critical: 0, warning: 0, notice, source: opts.source },
    types,
    inSitemap: { pages: 0, httpErrors: 0, notIndexable: 0 },
    source: opts.source,
  })
}
