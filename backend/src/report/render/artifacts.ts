import fs from 'node:fs'
import path from 'node:path'
import type { ReportData } from '../types'
import { renderReport } from './index'
import { pdfPageCount, toPdf } from './pdf'
import { pagePngs, type PageIssue } from './inspect'

// Dev tooling for the check scripts: writes report.html, report.pdf and one PNG per page.

export interface ArtifactResult { dir: string; htmlPages: number; pdfPages: number; pdfBytes: number; issues: PageIssue[] }

export async function writeArtifacts(data: ReportData, dir: string): Promise<ArtifactResult> {
  fs.mkdirSync(dir, { recursive: true })
  const { html, pages } = renderReport(data)
  fs.writeFileSync(path.join(dir, 'report.html'), html, 'utf8')
  const pdf = await toPdf(html)
  fs.writeFileSync(path.join(dir, 'report.pdf'), pdf)
  const { pngs, issues } = await pagePngs(html)
  pngs.forEach((png, i) => fs.writeFileSync(path.join(dir, `p${i + 1}.png`), png))
  return { dir, htmlPages: pages.length, pdfPages: pdfPageCount(pdf), pdfBytes: pdf.length, issues }
}
