import fs from 'node:fs'
import { parseIssueTypes } from '../report/collect/siteAudit/parse'
import { deriveAll } from '../report/derive'
import type { Measured } from '../report/derive'
import type { ReportBody } from '../report/narrative/corpus'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportData } from '../report/types'
import type { OpenSeoResult } from '../services/openseo'

// Builds a sample report from a stored one: the audit's real issue list (Renew Med Spa, audit f47cfa50, read from OpenSEO) is added,
// findings, summary, plan and measurements are derived again, and the narrative is the deterministic fallback (no model call).
//   npx tsx src/scripts/makeSampleReport.ts <stored-report.json> <out.json>
const H1 = 'Keep one H1 for the page\'s main heading and demote the others to H2/H3 (or unstyled elements for non-headings like logos).'
const e = (type: string, title: string, severity: string, url: string, fix: string) => ({ severity, issueType: type, title, url, details: null, howToFix: fix })
const AUDIT = {
  structured: {
    summary: [
      { issueType: 'multiple-h1', title: 'Multiple H1 headings', severity: 'warning', count: 42 },
      { issueType: 'meta-description-too-long', title: 'Meta description too long', severity: 'info', count: 16 },
      { issueType: 'title-too-long', title: 'Title too long', severity: 'info', count: 10 },
      { issueType: 'heading-order-skip', title: 'Heading levels skip', severity: 'info', count: 2 },
      { issueType: 'meta-description-too-short', title: 'Meta description too short', severity: 'info', count: 1 },
    ],
    issues: [
      e('multiple-h1', 'Multiple H1 headings', 'warning', 'https://renewmedspamn.com/treatments/facials/', H1),
      e('multiple-h1', 'Multiple H1 headings', 'warning', 'https://renewmedspamn.com/treatments/dermal-fillers/', H1),
      e('multiple-h1', 'Multiple H1 headings', 'warning', 'https://renewmedspamn.com/treatments/botox-dysport-jeuveau-xeomin/', H1),
      e('meta-description-too-long', 'Meta description too long', 'info', 'https://renewmedspamn.com/skin-tightening/', 'Trim the description to roughly 70–160 characters while keeping the core message and call to action.'),
    ],
  },
  text: '',
} as unknown as OpenSeoResult

function main(): void {
  const [inFile, outFile] = process.argv.slice(2)
  if (!inFile || !outFile) { console.log('usage: makeSampleReport.ts <stored-report.json> <out.json>'); process.exit(1) }
  const base = JSON.parse(fs.readFileSync(inFile, 'utf8')) as ReportData
  const types = parseIssueTypes(AUDIT)
  if (base.website.status !== 'ok' || !base.website.sitemap.audit || !types) throw new Error('the stored report has no audit to add the issue list to')
  base.website.sitemap.audit.types = types
  const derived = deriveAll(base as Measured)
  const body = { ...base, ...derived } as unknown as ReportBody
  fs.writeFileSync(outFile, JSON.stringify({ ...body, narrative: fallbackNarrative(body) }, null, 1))
  console.log(`wrote ${outFile}: ${derived.findings.length} findings (${derived.findings.map(f => f.kind).join(', ')})`)
}
main()
