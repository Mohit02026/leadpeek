import { DEFECT_KEYS, applicableDefectKeys, isOk, type DefectKey, type Ok, type ReportData } from '../../types'
import { html, type Safe } from '../esc'
import { endSentence, fmtInt, listAnd, plural } from '../format'
import type { Ctx } from '../ctx'
import { auditRows, groupAudit, kindsLine } from '../auditGroups'
import { eyebrow, headline, lead, pageShell, unavailableNotice } from '../parts'
import { sourceFor } from '../source'
import { auditProblems, auditTotal, hasAuditPage } from './pAudit'

type Defect = Ok<ReportData['website']>['defects'][DefectKey]

// Fixed wording for a check that came back clear or was not run. Only a defect that
// was found uses the narrative's text, because that text states the finding.
const NAMES: Record<DefectKey, { subject: string; clear: string; title: string }> = {
  localPhone: { subject: 'Your location pages', clear: 'Local phone numbers match', title: 'Local phone numbers' },
  duplicatePages: { subject: 'Your service pages', clear: 'No duplicate service pages', title: 'Duplicate pages' },
  thinLocationPage: { subject: 'Your location pages', clear: 'Location pages have enough content', title: 'Location page depth' },
  missingSchema: { subject: 'Your pages', clear: 'Business schema is in place', title: 'Business schema' },
  testPages: { subject: 'Your sitemap', clear: 'No test pages in the sitemap', title: 'Test pages in the sitemap' },
  brokenBooking: { subject: 'Your booking link', clear: 'The booking link works', title: 'Booking link' },
}

const CLEAR_BODY = 'We ran this check on the pages we read and found nothing wrong.'

function foundCell(c: Ctx, key: DefectKey): Safe {
  const t = c.d.narrative.website.defects[key]
  return html`<div class="dc"><span class="label">${t.eyebrow}</span><div class="t3">${t.title}</div><p class="body">${t.body}</p></div>`
}

// The Spec counts thank-you pages in a sitemap as pages that should not be public. When they are the only
// ones, the narrative's "including <list>" sentence has nothing to list, so the cell is worded from the data.
function thankYouCell(e: NonNullable<Ok<ReportData['website']>['defects']['testPages']['evidence']>): Safe {
  const n = e.thankYouCount
  const paths = e.thankYouPaths?.slice(0, 4) ?? []
  const where = paths.length ? `: ${listAnd(paths)}` : ''
  const body = `${fmtInt(n)} thank-you ${plural(n, 'page is', 'pages are')} listed in your sitemap${where}. They are for people who just filled in a form, so Google should not list them.`
  return html`<div class="dc"><span class="label">Your sitemap</span><div class="t3">Thank-you pages are listed</div><p class="body">${body}</p></div>`
}

// Profile-vs-site rows under the six checks. Each prints only when its finding is raised: the narrative text is not trusted to show a
// finding the data does not hold. One line of headline and body each, so the audit band and footer keep their room.
function profileRows(c: Ctx): Safe[] {
  const pc = c.d.narrative.profileChecks
  const raised = (kind: string): boolean => c.d.findings.some(f => f.kind === kind)
  const rows = [
    raised('profile-site-mismatch') ? pc?.siteMismatch : undefined,
    raised('profile-hours-missing') ? pc?.siteHours : undefined,
  ].filter((t): t is NonNullable<typeof t> => t !== undefined)
  return rows.map(t => html`<div class="pr"><span class="pt">${t.headline}</span> <span class="body">${t.body} ${t.fix}</span></div>`)
}

function otherCell(key: DefectKey, d: Defect): Safe {
  const n = NAMES[key]
  const clear = d.status === 'clear'
  const chip = clear ? html`<span class="chipst ok">CLEAR</span>` : html`<span class="chipst na">NOT CHECKED</span>`
  const body = clear ? CLEAR_BODY : endSentence(d.note ?? 'This check did not run.')
  return html`<div class="dc"><span class="label">${n.subject}${chip}</span><div class="t3">${clear ? n.clear : n.title}</div><p class="body">${body}</p></div>`
}

function cells(c: Ctx, w: Ok<ReportData['website']>): Safe[] {
  const tp = w.defects.testPages.evidence
  return applicableDefectKeys(w.defects).map(k => {
    if (k === 'testPages' && w.defects[k].status === 'found' && tp && tp.items.length === 0) return thankYouCell(tp)
    return w.defects[k].status === 'found' ? foundCell(c, k) : otherCell(k, w.defects[k])
  })
}

function siteLine(w: Ok<ReportData['website']>): string {
  const stop = w.sitemap.stoppedEarly
  if (!stop) return ''
  const of = w.sitemap.sitemapSizeKnown === false ? `${fmtInt(w.sitemap.pagesFetched)} pages of your site` : `${fmtInt(w.sitemap.pagesFetched)} of ${fmtInt(w.sitemap.urlsInSitemap)} pages in your sitemap`
  return `We read ${of}: ${endSentence(stop.reason)}`
}

// Beside the six checks, so "1 problem" is not read as the whole site: the audit page follows this one.
function auditLine(d: Ctx['d'], w: Ok<ReportData['website']>): string {
  const a = w.sitemap.audit
  if (!a || !hasAuditPage(d)) return ''
  const total = auditTotal(a, auditProblems(w))
  return `The site audit on the next page found ${fmtInt(total)} ${plural(total, 'problem', 'problems')} across ${fmtInt(a.pages)} ${plural(a.pages, 'page', 'pages')}.`
}

// The audit's problem kinds, for the headline only: the problems themselves are on the audit page. None without an audit list.
const auditTypes = (w: Ok<ReportData['website']>): NonNullable<NonNullable<Ok<ReportData['website']>['sitemap']['audit']>['types']> => w.sitemap.audit?.types ?? []

export function page9(c: Ctx): Safe {
  const w = c.d.website
  const src = sourceFor(c, 9)
  const eb = eyebrow('Your website')
  if (!isOk(w)) {
    return pageShell(c, 9, 'pale', html`${eb}${headline('We could not read your website.')}${unavailableNotice('Website', w.reason)}`, src)
  }
  const keys = applicableDefectKeys(w.defects)
  const found = keys.filter(k => w.defects[k].status === 'found').length
  const open = keys.filter(k => w.defects[k].status === 'unchecked').length
  // The six checks can all be clear while the audit still found problems on the pages: then the page must not say nothing is wrong.
  const auditWorry = auditTypes(w).some(t => t.severity !== 'notice')
  // The profile rows below are checks of their own: a site with no defect can still disagree with its profile.
  const profileWorry = c.d.findings.some(f => f.kind === 'profile-site-mismatch' || f.kind === 'profile-hours-missing')
  const head = found > 0 ? c.d.narrative.website.headline : profileWorry ? 'Your Google profile does not match your website.' : auditWorry ? 'The site audit found problems on your pages.' : open > 0 ? 'No problems in the checks we could run.' : 'We found nothing wrong on your website.'
  const ran = `ran ${keys.length - open} of ${keys.length === 6 ? 'six' : 'five'} checks. ${profileWorry ? 'None found a problem on the site itself.' : 'None found a problem.'}`
  const fetched = w.sitemap.sitemapSizeKnown === false ? `We read ${fmtInt(w.sitemap.pagesFetched)} pages of your site` : `We fetched ${fmtInt(w.sitemap.pagesFetched)} pages from your sitemap`
  const none = w.sitemap.stoppedEarly ? `${siteLine(w)} We ${ran}` : `${fetched} and ${ran}`
  const tail = found > 0 || !auditWorry ? auditLine(c.d, w) : ''
  // The narrative intro already says when the crawl stopped early; the page's own line is added only when it does not.
  const said = /stopped early/i.test(c.d.narrative.website.intro)
  const intro = `${found > 0 ? `${c.d.narrative.website.intro} ${said ? '' : siteLine(w)}` : none} ${tail}`
  const body = html`${eb}${headline(head)}${lead(intro.trim())}<div class="dg">${cells(c, w)}</div>${profileRows(c)}`
  return pageShell(c, 9, 'pale', body, src)
}
