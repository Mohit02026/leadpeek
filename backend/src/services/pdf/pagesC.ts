import { Text, View } from '@react-pdf/renderer'
import type { SeoReportData } from '../../lib/seoReport'
import { buildSources } from '../../lib/seoSources'
import { C, h, s, heading, pageOf, PALE_SHELL } from './theme'

const stamp = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

// Appendix: where every number and keyword in the report comes from.
export function sourcesPage(r: SeoReportData) {
  const head = (w: number, t: string) => h(Text, { key: t, style: [s.label, { width: w }] }, t)
  const rows = buildSources(r).map((row, i) => h(View, { key: i, style: { flexDirection: 'row', paddingVertical: 7, borderBottomWidth: 0.4, borderBottomColor: C.border }, wrap: false },
    h(Text, { style: [s.h3, { fontSize: 9.5, width: 130, paddingRight: 8, color: C.navy }] }, row.what),
    h(Text, { style: [s.body, { fontSize: 8, width: 140, paddingRight: 8, color: C.navy }] }, row.source),
    h(Text, { style: [s.body, { fontSize: 8, flex: 1, color: C.mutedOnPale }] }, row.detail)))
  return pageOf(PALE_SHELL, `Appendix. Data collected ${stamp(r.generatedAt)} with OpenSEO and a direct read of ${r.domain}. Rankings change daily.`, [
    heading(PALE_SHELL, 'Appendix: sources', ['WHERE EVERY', 'NUMBER COMES FROM.']),
    h(View, { style: { flexDirection: 'row', paddingBottom: 5, borderBottomWidth: 0.8, borderBottomColor: C.border } }, head(130, 'WHAT YOU SEE'), head(140, 'SOURCE'), head(200, 'DETAIL')),
    ...rows,
  ])
}
