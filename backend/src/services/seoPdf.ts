import React from 'react'
import { Document, renderToBuffer } from '@react-pdf/renderer'
import type { SeoReportData } from '../lib/seoReport'
import { h } from './pdf/theme'
import { coverPage, shortPage, standPage, profilePage } from './pdf/pagesA'
import { backlinksPage, websitePage, planPage, trackingPage, proofPage, nextPage } from './pdf/pagesB'
import { sourcesPage } from './pdf/pagesC'

// "Prepared by" branding and the proof / next-step pages live in the PDF only.
// The public landing page is neutral so it can be handed to someone else as is.
export function renderSeoPdf(report: SeoReportData): Promise<Buffer> {
  const pages = [
    coverPage(report),
    shortPage(report),
    report.keywords.length ? standPage(report) : null,
    profilePage(report),
    backlinksPage(report),
    websitePage(report),
    planPage(report),
    trackingPage(report),
    proofPage(),
    nextPage(report),
    sourcesPage(report),
  ].filter(Boolean)
  const doc = h(Document, { title: `SEO report - ${report.domain}` }, ...(pages as React.ReactElement[]))
  return renderToBuffer(doc as React.ReactElement)
}
