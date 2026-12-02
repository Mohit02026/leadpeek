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
import { AUDIT_PAGE, hasAuditPage, pageAudit } from './pages/pAudit'
import { esc } from './esc'
import type { Ctx } from './ctx'
import type { Safe } from './esc'

// renderReport is a pure function of ReportData: 13 page fragments plus the full
// document. Fixed layout per page; counts and statuses in the data pick variants.
// toPdf (pdf.ts) turns the full document into a PDF with headless Chrome.

// pages: in printed order. order: the identity of each page (see pageOrder); pageOf finds a page by identity.
export interface RenderedReport { html: string; pages: string[]; order: number[] }

export const pageOf = (r: RenderedReport, id: number): string => r.pages[r.order.indexOf(id)] ?? ''

// Pages keep their old numbers as identities (the narrative sections, caveats and sources are keyed by them); this is where they sit.
// The website page comes third and the audit page, when the audit has a problem list, right after it.
const PAGES: Readonly<Record<number, (c: Ctx) => Safe | null>> = {
  1: page1, 2: page2, 3: page3, 4: page4, 5: page5, 6: page6, 7: page7, 8: page8, 9: page9, 10: page10, 11: page11, 12: page12, 13: page13, [AUDIT_PAGE]: pageAudit,
}

export function pageOrder(data: ReportData): number[] {
  return [1, 2, 9, ...(hasAuditPage(data) ? [AUDIT_PAGE] : []), 3, 4, 5, 6, 7, 8, 10, 11, 12, 13]
}

export const expectedPageCount = (data: ReportData): number => pageOrder(data).length

export function renderReport(data: ReportData): RenderedReport {
  const order = pageOrder(data)
  const ctx = makeCtx(data, page => order.indexOf(page) + 1)
  const pages = order.map(id => PAGES[id](ctx)?.value ?? '')
  const title = `${data.meta.company.name} · ${data.staticContent.brand.name}`
  const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${stylesheet()}</style></head><body>${pages.join('\n')}</body></html>`
  return { html: doc, pages, order }
}

export { toPdf, pdfPageCount } from './pdf'
