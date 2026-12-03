import { isOk } from '../types'
import type { Finding } from '../types'
import type { LedgerDraft as Draft, Measured } from './types'
import { fmt, labelOf } from './util'

// Ledger wording for the website defects, profile categories and authority. Templates over ReportData
// fields only. 'On-page' = the redesigned page can carry the fix; 'Site-level' = other pages; 'Off-page' = elsewhere.

const found = <T>(d: { status: string; evidence: T | null }): T | null => (d.status === 'found' ? d.evidence : null)

export function sitePhone(m: Measured): Draft | null {
  const e = isOk(m.website) ? found(m.website.defects.localPhone) : null
  if (!e) return null
  return {
    finding: `The location pages show ${e.sitePhone ?? 'a different number'}, not the Google profile phones`,
    evidence: `Profiles: ${e.profilePhones.join(', ')}; location pages showing the profile number: ${e.pagesWithLocalPhones} of ${e.pagesChecked} pages checked`,
    scope: 'On-page', fix: 'Show each location’s own profile phone as a tel: link, exactly as on Google', where: 'Header, hero CTA, footer, contact section',
  }
}

export function siteDuplicates(m: Measured): Draft | null {
  const e = isOk(m.website) ? found(m.website.defects.duplicatePages) : null
  if (!e) return null
  const where = e.locationId ? ` in ${labelOf(m, e.locationId)}` : ''
  const ex = e.example ? `e.g. ${e.example.paths.join(' and ')}${e.example.identicalText ? ', identical text' : ''}` : 'OpenSEO site crawl'
  return { finding: `${e.treatmentsWithDuplicates} ${e.treatmentsWithDuplicates === 1 ? 'service' : 'services'}${where} ${e.treatmentsWithDuplicates === 1 ? 'has' : 'have'} two or more near-identical pages`, evidence: ex, scope: 'Site-level', fix: 'Merge into one page each with 301 redirects. Link the redesign to the surviving URL', where: 'Handoff note' }
}

export function siteThin(m: Measured): Draft | null {
  const e = isOk(m.website) ? found(m.website.defects.thinLocationPage) : null
  if (!e) return null
  const above = e.othersAbove ? `; other location pages run past ${fmt(e.othersAbove.words)} words` : ''
  return { finding: `The ${labelOf(m, e.locationId)} location page has ${fmt(e.words)} words`, evidence: `${e.onlyHeading ? `Only heading: "${e.onlyHeading}"` : 'Thin page'}${above}`, scope: 'On-page', fix: 'Expand with real content for the services served, using only facts the client confirms', where: 'Location page body' }
}

export function siteSchema(m: Measured): Draft | null {
  const e = isOk(m.website) ? found(m.website.defects.missingSchema) : null
  if (!e) return null
  const kind = e.pagesWithLocalBusinessKind ? ` (${e.pagesWithLocalBusinessKind})` : ''
  return { finding: 'No LocalBusiness schema on the location pages', evidence: `${e.locationPagesWithSchema} of ${e.locationPagesChecked} location pages carry it; ${e.pagesWithLocalBusiness} pages carry it${kind}`, scope: 'On-page', fix: 'Add LocalBusiness JSON-LD from the profile facts only (name, address, phone). Never invent hours or coordinates', where: 'Page head' }
}

// The audit's on-page problems as one ledger row: the biggest types with the number of pages each touches, and the audit's fix for them.
// 'On-page' because a template or CMS setting change on the redesigned page and its siblings carries the fix.
export function siteAuditIssues(m: Measured): Draft | null {
  const audit = isOk(m.website) ? m.website.sitemap.audit : undefined
  const types = audit?.types ?? []
  const worth = types.filter(t => t.severity !== 'notice')
  const shown = (worth.length ? worth : types).slice(0, 4)
  if (!audit || !shown.length) return null
  const pages = audit.pages
  const list = shown.map(t => `${t.title} on ${fmt(t.pages)} ${t.pages === 1 ? 'page' : 'pages'}`).join('; ')
  const fix = shown.map(t => t.fix).filter((f): f is string => !!f).slice(0, 2).join(' ')
  return {
    finding: `The site audit found on-page problems: ${shown[0].title} on ${fmt(shown[0].pages)} of ${fmt(pages)} pages audited${shown.length > 1 ? `, and ${shown.length - 1} more ${shown.length > 2 ? 'kinds' : 'kind'}` : ''}`,
    evidence: `${list}${shown[0].examples.length ? `; e.g. ${shown[0].examples.slice(0, 2).join(', ')}` : ''}`,
    scope: 'On-page', fix: fix || 'Fix each problem in the page template, then re-run the audit', where: 'Page template and CMS settings',
  }
}

export function siteTestPages(m: Measured): Draft | null {
  const e = isOk(m.website) ? found(m.website.defects.testPages) : null
  if (!e) return null
  const paths = e.items.slice(0, 3).map(i => i.path).join(', ')
  return { finding: `${e.items.length + e.thankYouCount} test, copy, typo or thank-you pages are listed in the sitemap`, evidence: paths ? `e.g. ${paths}` : `${e.thankYouCount} thank-you pages`, scope: 'Site-level', fix: 'Noindex or remove them; redirect a typo path to the real page', where: 'Handoff note' }
}

export function siteBooking(m: Measured): Draft | null {
  const e = isOk(m.website) ? found(m.website.defects.brokenBooking) : null
  if (!e) return null
  return { finding: `The booking link on ${e.foundOnPath} errors`, evidence: `${e.linkPath}${e.forwardsTo ? ` forwards to ${e.forwardsTo}` : ''} and shows "${e.errorText}"`, scope: 'Site-level', fix: 'Point every booking button on the redesign at a booking path that works', where: 'Hero CTA, header, footer' }
}

export function categoryGap(m: Measured, f: Finding): Draft | null {
  if (!isOk(m.profiles)) return null
  const rows = m.profiles.rows
  const most = Math.max(...rows.map(r => r.categories.length))
  const named = f.evidence.flatMap(e => { const i = Number(/\[(\d+)\]/.exec(e.path)?.[1]); return rows[i] ? [`${rows[i].label} lists ${rows[i].categories.length}`] : [] })
  return { finding: 'Google profile categories differ between locations', evidence: `${named.join(', ')}; the fullest profile lists ${most}`, scope: 'Off-page', fix: 'Give each profile the full category set for the services it offers', where: 'Handoff note' }
}

export function authority(m: Measured): Draft | null {
  if (!isOk(m.backlinks) || !isOk(m.volumes) || !m.volumes.share) return null
  const { overview } = m.backlinks
  const s = m.volumes.share
  const place = labelOf(m, s.focusLocationId)
  // At 100% the focus is every measured search, so a "100% of" clause and an "N of N" evidence count say nothing.
  const whole = s.focusPct >= 100
  const share = whole ? '' : `, where ${s.focusPct}% of measured searches are,`
  const measured = whole ? '' : `; ${fmt(s.focusVolume)} of ${fmt(s.measuredTotal)} measured monthly searches`
  return { finding: `${fmt(overview.referringDomains)} sites link to the client but ${place}${share} is not winning`, evidence: `Authority score ${overview.authorityScore}${measured}`, scope: 'Off-page', fix: `Point new local links at the ${place} page. No bought links`, where: 'Handoff note' }
}
