import { z } from 'zod'
import { LedgerRowSchema } from '../../pitch/types'
import type { LedgerRow } from '../../lib/seoFacts'
import type { Finding, FindingKind } from '../types'
import type { LedgerDraft, Measured } from './types'
import * as n from './ledgerNames'
import * as s from './ledgerSite'
import * as p from './ledgerProfile'

// R2.3: the findings as rows of the SEO gap ledger the pitch pipeline reads (LedgerRowSchema in
// pitch/types.ts). Row id = finding id, so a plan step, the fix card and a ledger row all point at the
// same number. Wording is built from the data by templates; a finding whose data is gone yields no row.

type Writer = (m: Measured, f: Finding) => LedgerDraft | null

const WRITERS: Record<FindingKind, Writer> = {
  'duplicate-profile': n.duplicateProfile,
  'closed-listing': n.closedListing,
  'different-business-name': n.differentBusiness,
  'lookalike-domain-links': m => n.lookalikeDomain(m),
  'city-map-pack-missing': n.cityMapPack,
  'ai-not-naming': n.aiNotNaming,
  'grid-rival-leads': n.gridRival,
  'profile-category-gap': s.categoryGap,
  'authority-wrong-city': m => s.authority(m),
  'site-wrong-phone': m => s.sitePhone(m),
  'site-duplicate-pages': m => s.siteDuplicates(m),
  'site-thin-location-page': m => s.siteThin(m),
  'site-no-schema': m => s.siteSchema(m),
  'site-test-pages': m => s.siteTestPages(m),
  'site-broken-booking': m => s.siteBooking(m),
  'site-audit-issues': m => s.siteAuditIssues(m),
  'profile-site-mismatch': (m, f) => p.profileSiteMismatch(m, f),
  'profile-hours-missing': (m, f) => p.profileHoursMissing(m, f),
}

export function ledgerRows(m: Measured, findings: Finding[]): LedgerRow[] {
  const rows = findings.flatMap(f => { const d = WRITERS[f.kind](m, f); return d ? [{ id: f.id, ...d }] : [] })
  return z.array(LedgerRowSchema).parse(rows)
}
