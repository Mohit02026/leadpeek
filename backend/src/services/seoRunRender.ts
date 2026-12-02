import { findChrome } from '../pitch/kit/interactions/_check/cdp'
import { expectedPageCount, renderReport } from '../report/render'
import { pdfPageCount, toPdf } from '../report/render/pdf'
import type { ReportData } from '../report/types'

// HTML and PDF of a finished report. The HTML is a pure function of the stored data, so it is
// rendered on request and never stored. The PDF needs headless Chrome: when the server has
// none (the Railway image) the run still finishes, pdf_status says 'unavailable', and the
// HTML report (A4-less, fixed 612x792pt pages with an @page rule) can be printed to PDF from a browser.

export const NO_PDF_NOTE = 'PDF not available here: this server has no Chrome to draw it.'

export interface PdfResult { pdf: Buffer | null; status: 'ready' | 'unavailable'; note: string | null }

// A grey desk behind the fixed-size pages on screen; print output is untouched.
const SCREEN_CSS = '<style>@media screen{body{background:#d9dde3}.page{margin:16px auto;box-shadow:0 1px 8px rgba(0,0,0,.25)}}</style>'

export function htmlReport(data: ReportData): string {
  return renderReport(data).html.replace('</head>', `${SCREEN_CSS}</head>`)
}

export const chromeAvailable = (): boolean => {
  try { findChrome(); return true } catch { return false }
}

export async function makePdf(data: ReportData): Promise<PdfResult> {
  if (!chromeAvailable()) return { pdf: null, status: 'unavailable', note: NO_PDF_NOTE }
  try {
    const pdf = await toPdf(renderReport(data).html)
    const expected = expectedPageCount(data)
    const pages = pdfPageCount(pdf)
    return { pdf, status: 'ready', note: pages === expected ? null : `The PDF has ${pages} pages, not ${expected}.` }
  } catch {
    return { pdf: null, status: 'unavailable', note: 'The PDF could not be drawn on this server. Run the report again, or tell the developer.' }
  }
}
