import fs from 'node:fs'
import { parseIssueTypes } from '../report/collect/siteAudit/parse'
import { AUDIT_NOTICE_PAGES } from '../report/derive/findingRules/site'
import { deriveAll, ledgerRows } from '../report/derive'
import type { Measured } from '../report/derive'
import type { ReportBody } from '../report/narrative/corpus'
import { fallbackNarrative } from '../report/narrative/fallback'
import { findingText } from '../report/narrative/fallbackFindings'
import { validateData } from '../report/run/assemble'
import type { ReportData } from '../report/types'
import type { OpenSeoResult } from '../services/openseo'

// Offline check (no network, no model) of the audit-issues finding, on a real stored report (Renew Med Spa, Eagan):
// the parser on the audit's real get_audit_issues shape, the derived finding, its ledger row, its fallback text, its plan step,
// and the whole report against the contract. Also the cases that must make no finding.
//   npx tsx src/scripts/checkAuditFindings.ts <report.json>
let fails = 0
const check = (ok: boolean, msg: string): void => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++ }

const entry = (type: string, title: string, severity: string, url: string, fix: string) => ({ severity, issueType: type, title, url, details: null, howToFix: fix })
const H1 = 'Keep one H1 for the page\'s main heading and demote the others to H2/H3 (or unstyled elements for non-headings like logos).'
const reply = (summary: unknown[], issues: unknown[]): OpenSeoResult => ({ structured: { summary, issues }, text: '' } as unknown as OpenSeoResult)

const real = reply(
  [
    { issueType: 'multiple-h1', title: 'Multiple H1 headings', severity: 'warning', count: 42 },
    { issueType: 'meta-description-too-long', title: 'Meta description too long', severity: 'info', count: 16 },
    { issueType: 'title-too-long', title: 'Title too long', severity: 'info', count: 10 },
    { issueType: 'heading-order-skip', title: 'Heading levels skip', severity: 'info', count: 2 },
    { issueType: 'meta-description-too-short', title: 'Meta description too short', severity: 'info', count: 1 },
  ],
  [
    entry('multiple-h1', 'Multiple H1 headings', 'warning', 'https://renewmedspamn.com/treatments/facials/', H1),
    entry('multiple-h1', 'Multiple H1 headings', 'warning', 'https://renewmedspamn.com/treatments/microneedling/', H1),
    entry('multiple-h1', 'Multiple H1 headings', 'warning', 'https://renewmedspamn.com/treatments/dermal-fillers/', H1),
    entry('multiple-h1', 'Multiple H1 headings', 'warning', 'https://renewmedspamn.com/botox-myths-and-facts/', H1),
    entry('meta-description-too-long', 'Meta description too long', 'info', 'https://renewmedspamn.com/skin-tightening/', 'Trim the description to roughly 70–160 characters while keeping the core message and call to action.'),
  ],
)

function withTypes(base: ReportData, types: ReturnType<typeof parseIssueTypes>): Measured & ReportData {
  const copy = JSON.parse(JSON.stringify(base)) as ReportData
  if (copy.website.status === 'ok' && copy.website.sitemap.audit) { if (types) copy.website.sitemap.audit.types = types; else delete copy.website.sitemap.audit.types }
  return copy as Measured & ReportData
}

function main(): void {
  const file = process.argv[2]
  if (!file) { console.log('usage: checkAuditFindings.ts <report.json>'); process.exit(1) }
  const base = JSON.parse(fs.readFileSync(file, 'utf8')) as ReportData

  console.log('\nparser on the audit\'s real shape')
  const types = parseIssueTypes(real)
  check(!!types && types.length === 5, 'five issue types read from the summary')
  check(types?.[0].type === 'multiple-h1' && types[0].pages === 42 && types[0].severity === 'warning', 'worst first: Multiple H1 headings on 42 pages (warning)')
  check(types?.[0].examples.length === 3 && types[0].fix === H1, 'three example URLs and the audit fix text for the top type')
  check(types?.slice(1).every(t => t.severity === 'notice') === true, 'info maps to notice for the rest')
  check(parseIssueTypes({ structured: { issues: [] }, text: '' } as unknown as OpenSeoResult) === null, 'no summary: null, never a guess')
  check(parseIssueTypes(reply([{ issueType: 'x', title: 'X', severity: 'bogus', count: 1 }], [])) === null, 'an unreadable severity: null')

  console.log('\nderive on the real Renew report (audit types injected)')
  const m = withTypes(base, types)
  const d = deriveAll(m)
  const f = d.findings.find(x => x.kind === 'site-audit-issues')
  check(!!f && f.severity === 'warning' && f.locationId === null, 'a warning finding "site-audit-issues" exists')
  check(d.findings.length === base.findings.length + 1, `findings went from ${base.findings.length} to ${d.findings.length}`)
  const rows = ledgerRows(m, d.findings)
  const row = rows.find(r => r.id === f?.id)
  check(!!row && row.scope === 'On-page' && /Multiple H1 headings on 42 of 50/.test(row.finding), `ledger row: ${row?.finding}`)
  console.log(`     evidence: ${row?.evidence}`)
  console.log(`     fix: ${row?.fix}`)
  const step = d.plan.steps.find(s => f && s.cites.includes(f.id))
  check(!!step && step.key === 'one-page-per-treatment-per-city', `plan step cites it: ${step?.key} (${step?.when})`)
  const text = f ? findingText({ ...m, ...d } as never, f) : null
  check(!!text && /42 of the 50 pages/.test(text.body), `fallback text: "${text?.title}" ${text?.body}`)
  // The stored narrative was written for the old plan; the real run writes a new one, so rebuild it the way the fallback does.
  const body = { ...base, ...d, website: m.website } as unknown as ReportBody
  const full = { ...body, narrative: fallbackNarrative(body) } as unknown
  const v = validateData(full)
  check(v.ok, v.ok ? 'whole report passes the contract and the evidence checks' : `contract: ${v.issues.slice(0, 3).join(' | ')}`)

  console.log('\ncases that must make no finding')
  const none = (label: string, t: ReturnType<typeof parseIssueTypes>): void => check(!deriveAll(withTypes(base, t)).findings.some(x => x.kind === 'site-audit-issues'), label)
  none('no types at all (old report, summary unreadable)', null)
  none('an audit with no issues', [])
  none(`notices touching fewer than ${AUDIT_NOTICE_PAGES} pages in total`, [{ type: 'title-too-long', title: 'Title too long', severity: 'notice', pages: 3, examples: [], fix: null }])
  const only = deriveAll(withTypes(base, [{ type: 'title-too-long', title: 'Title too long', severity: 'notice', pages: AUDIT_NOTICE_PAGES, examples: [], fix: null }])).findings.find(x => x.kind === 'site-audit-issues')
  check(only?.severity === 'info', `notices on ${AUDIT_NOTICE_PAGES} pages: an info finding`)
  const crit = deriveAll(withTypes(base, [{ type: 'broken-page', title: 'Broken page', severity: 'critical', pages: 2, examples: [], fix: null }])).findings.find(x => x.kind === 'site-audit-issues')
  check(crit?.severity === 'critical', 'a critical type: a critical finding')

  console.log(fails ? `\n${fails} FAILED` : '\nPASS all checks')
  process.exit(fails ? 1 : 0)
}
main()
