import type { SeoReportData } from './seoReport'
import { buildFacts } from './seoFacts'
import type { SeoFacts } from './seoFacts'
import { buildFactsFromRun, parseRunData } from './seoFactsRun'

export interface ReportRow { report: SeoReportData | null; report_json: unknown; report_version: number; business_type: string }

// A 13-page report (version 2) gets its gap ledger from its own findings; old reports keep the v0 builder.
export function factsOf(row: ReportRow | undefined): { facts: SeoFacts; businessType: string } | null {
  if (!row) return null
  if (row.report_version === 2) {
    const data = parseRunData(row.report_json)
    return data ? { facts: buildFactsFromRun(data, row.business_type), businessType: row.business_type } : null
  }
  return row.report ? { facts: buildFacts(row.report), businessType: row.report.businessType } : null
}
