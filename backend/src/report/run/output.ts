import fs from 'node:fs'
import path from 'node:path'
import { AuditResult } from '../collect/siteAudit/types'
import { Website } from '../types'
import type { ReportData } from '../types'
import type { ReportBody } from '../narrative/corpus'
import type { NarrativeTrailEntry } from '../narrative/stage'
import type { NarrativeIssue } from '../narrative/validate'
import { expectedPageCount, renderReport } from '../render'
import { pagePngs } from '../render/inspect'
import { pdfPageCount, toPdf } from '../render/pdf'

// Files a run leaves in its folder: data.json, report.html, report.pdf, p1..p13.png;
// data.partial.json while the narrative is pending; website.json and audit.json so a resumed run
// does not crawl the site or read the audit again.

export const write = (runDir: string, name: string, value: unknown): void => {
  fs.writeFileSync(path.join(runDir, name), typeof value === 'string' ? value : JSON.stringify(value, null, 2))
}

export function readJson(runDir: string, name: string): unknown {
  const file = path.join(runDir, name)
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as unknown) : null
}

export function readWebsite(runDir: string): ReportData['website'] | null {
  const parsed = Website.safeParse(readJson(runDir, 'website.json'))
  return parsed.success ? parsed.data : null
}

export function readAudit(runDir: string): AuditResult | null {
  const parsed = AuditResult.safeParse(readJson(runDir, 'audit.json'))
  return parsed.success ? parsed.data : null
}

export function readServices(runDir: string): string[] | null {
  const raw = readJson(runDir, 'services.json')
  return Array.isArray(raw) && raw.every(x => typeof x === 'string') ? (raw as string[]) : null
}

export function writePartial(runDir: string, body: ReportBody, request: { requestPath: string; responsePath: string }): void {
  write(runDir, 'data.partial.json', { note: 'Everything collected; only the narrative is missing. Resume with --resume.', narrativeRequest: request.requestPath, narrativeResponse: request.responsePath, data: body })
}

// vocabWarnings: words the vocabulary gate does not know, listed but not enforced (REPORT_VOCAB_GATE=warn).
export function writeNarrativeRecord(runDir: string, issues: NarrativeIssue[], trail: NarrativeTrailEntry[], vocabWarnings: NarrativeIssue[] = []): void {
  write(runDir, 'narrative-validation.json', { issues, trail, validatorIssues: issues.length, vocabWarnings })
}

// The layout fallback (render/layoutFallback.ts) says which pages took the template wording and which still overflow; added to the
// narrative record so the file shows every slot that is not the AI's. A diagnostic: a failed write never fails the report.
export function writeLayoutRecord(runDir: string, swapped: number[], remaining: number[], note: string | null): void {
  if (!swapped.length && !remaining.length) return
  try {
    const record = (readJson(runDir, 'narrative-validation.json') ?? {}) as { trail?: NarrativeTrailEntry[] }
    const trail = record.trail ?? []
    for (const p of swapped) trail.push({ attempt: 0, kind: 'fallback', slot: `page ${p}`, message: `layout: the written text overflowed page ${p}, so it uses the template wording` })
    for (const p of remaining) trail.push({ attempt: 0, kind: 'issues', slot: `page ${p}`, message: `layout: page ${p} still runs past the footer` })
    write(runDir, 'narrative-validation.json', { ...record, trail, layoutFallbackPages: swapped, layoutNote: note })
  } catch { /* diagnostic only */ }
}

// `pageProblems`: the page count is wrong (a report that does not have the pages its data calls for is not a report). `problems`: those and the overflow findings.
export interface Rendered { html: string; pdf: Buffer; pdfPages: number; problems: string[]; pageProblems: string[] }

export async function renderFiles(data: ReportData, runDir: string): Promise<Rendered> {
  const { html, pages } = renderReport(data)
  const pdf = await toPdf(html)
  const { pngs, issues } = await pagePngs(html)
  write(runDir, 'report.html', html)
  fs.writeFileSync(path.join(runDir, 'report.pdf'), pdf)
  pngs.forEach((png, i) => fs.writeFileSync(path.join(runDir, `p${i + 1}.png`), png))
  const pdfPages = pdfPageCount(pdf)
  const pageProblems = [
    ...(pages.length !== expectedPageCount(data) ? [`the renderer produced ${pages.length} pages, not ${expectedPageCount(data)}`] : []),
    ...(pdfPages !== expectedPageCount(data) ? [`the PDF has ${pdfPages} pages, not ${expectedPageCount(data)}`] : []),
  ]
  const problems = [...pageProblems, ...issues.map(i => `page ${i.page} ${i.kind}: ${i.detail}`)]
  return { html, pdf, pdfPages, problems, pageProblems }
}
