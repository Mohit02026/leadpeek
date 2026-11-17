import type { ReportData } from '../types'
import { makeCtx } from './ctx'
import { stylesheet } from './css'
import { page1 } from './pages/p1'
import { page2 } from './pages/p2'
import { page3 } from './pages/p3'
import { page4 } from './pages/p4'
import { page5 } from './pages/p5'
import { page6 } from './pages/p6'
import { page7 } from './pages/p7'
import { page8 } from './pages/p8'
import { page9 } from './pages/p9'
import { page10 } from './pages/p10'
import { page11 } from './pages/p11'
import { page12 } from './pages/p12'
import { page13 } from './pages/p13'
import { esc } from './esc'

// renderReport is a pure function of ReportData: 13 page fragments plus the full
// document. Fixed layout per page; counts and statuses in the data pick variants.
// toPdf (pdf.ts) turns the full document into a PDF with headless Chrome.

export interface RenderedReport { html: string; pages: string[] }

const PAGES = [page1, page2, page3, page4, page5, page6, page7, page8, page9, page10, page11, page12, page13]

export function renderReport(data: ReportData): RenderedReport {
  const ctx = makeCtx(data)
  const pages = PAGES.map(fn => fn(ctx).value)
  const title = `${data.meta.company.name} · ${data.staticContent.brand.name}`
  const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${stylesheet()}</style></head><body>${pages.join('\n')}</body></html>`
  return { html: doc, pages }
}

export { toPdf, pdfPageCount } from './pdf'
