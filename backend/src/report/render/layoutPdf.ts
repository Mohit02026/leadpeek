import { NO_PDF_NOTE, chromeAvailable } from '../../services/seoRunRender'
import type { ReportData } from '../types'
import { pageIssues } from './inspect'
import type { PageIssue } from './inspect'
import { fitLayout, layoutNote } from './layoutFallback'
import { pdfPageCount, toPdf } from './pdf'
import { expectedPageCount } from './index'

// The delivered PDF of a finished report: laid out once (and, when a page overflows, once more with template wording on that
// page, see layoutFallback.ts), then printed once. `data` is the report as printed, so the stored report matches its PDF.

export interface DrawDeps { available?: () => boolean; measure?: (html: string) => Promise<PageIssue[]>; print?: (html: string) => Promise<Buffer> }

// `note`: why the PDF cannot be delivered (no Chrome, a wrong page count). `layoutNote`: what to know about a PDF that is delivered.
export interface DrawnReport {
  pdf: Buffer | null; status: 'ready' | 'unavailable'; note: string | null
  layoutNote: string | null; data: ReportData; swapped: number[]; remaining: number[]
}

export async function drawReport(data: ReportData, deps: DrawDeps = {}): Promise<DrawnReport> {
  const none = (note: string): DrawnReport => ({ pdf: null, status: 'unavailable', note, layoutNote: null, data, swapped: [], remaining: [] })
  if (!(deps.available ?? chromeAvailable)()) return none(NO_PDF_NOTE)
  try {
    const fit = await fitLayout(data, { measure: deps.measure ?? pageIssues })
    const pdf = await (deps.print ?? toPdf)(fit.html)
    const pages = pdfPageCount(pdf)
    return { pdf, status: 'ready', note: pages === expectedPageCount(fit.data) ? null : `The PDF has ${pages} pages, not ${expectedPageCount(fit.data)}.`, layoutNote: layoutNote(fit), data: fit.data, swapped: fit.swapped, remaining: fit.remaining }
  } catch {
    return none('The PDF could not be drawn on this server. Run the report again, or tell the developer.')
  }
}
