import { isOk } from '../../types'
import type { FindingKind } from '../../types'
import type { Defects, Draft, Measured } from '../types'
import { refs } from '../util'

// One rule per website defect. The collector (R1.8) decides found / clear / unchecked with its own
// thresholds (words, duplicate clusters, schema types, test paths, browser open); derive only maps
// 'found' to a finding. 'clear' and 'unchecked' make no finding and make no claim.
// Severity WHY: wrong phone, duplicates, thin page, no schema and a broken booking link cost leads or
// rankings directly (warning). Test pages are housekeeping (info).

interface SiteRule {
  key: keyof Defects
  kind: FindingKind
  severity: Draft['severity']
  place: (d: Defects) => string | null
}

const RULES: SiteRule[] = [
  { key: 'localPhone', kind: 'site-wrong-phone', severity: 'warning', place: () => null },
  { key: 'duplicatePages', kind: 'site-duplicate-pages', severity: 'warning', place: d => d.duplicatePages.evidence?.locationId ?? null },
  { key: 'thinLocationPage', kind: 'site-thin-location-page', severity: 'warning', place: d => d.thinLocationPage.evidence?.locationId ?? null },
  { key: 'missingSchema', kind: 'site-no-schema', severity: 'warning', place: () => null },
  { key: 'testPages', kind: 'site-test-pages', severity: 'info', place: () => null },
  { key: 'brokenBooking', kind: 'site-broken-booking', severity: 'warning', place: () => null },
]

// The OpenSEO site audit's own on-page problems (multiple H1s, missing titles, broken links and so on), grouped into one finding.
// Warning or critical types make a warning or critical finding; notices alone make an info finding only when they touch at least
// AUDIT_NOTICE_PAGES pages in total, so a stray over-long title does not become a finding. No audit, or an audit whose summary could
// not be read, makes no finding and no claim.
export const AUDIT_NOTICE_PAGES = 10

export function siteAuditRule(m: Measured): Draft[] {
  if (!isOk(m.website)) return []
  const types = m.website.sitemap.audit?.types ?? []
  const critical = types.some(t => t.severity === 'critical')
  const warning = types.some(t => t.severity === 'warning')
  const noticePages = types.filter(t => t.severity === 'notice').reduce((a, t) => a + t.pages, 0)
  if (!critical && !warning && noticePages < AUDIT_NOTICE_PAGES) return []
  return [{ kind: 'site-audit-issues', severity: critical ? 'critical' : warning ? 'warning' : 'info', locationId: null, evidence: refs(['website.sitemap.audit']) }]
}

export const siteRules = [
  ...RULES.map(r => (m: Measured): Draft[] => {
    if (!isOk(m.website) || m.website.defects[r.key].status !== 'found') return []
    return [{ kind: r.kind, severity: r.severity, locationId: r.place(m.website.defects), evidence: refs([`website.defects.${r.key}`]) }]
  }),
  siteAuditRule,
]
