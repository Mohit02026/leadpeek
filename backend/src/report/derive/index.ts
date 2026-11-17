import type { Derived, Measured } from './types'
import { deriveCover } from './cover'
import { deriveFindings } from './findings'
import { derivePlan } from './plan'
import { deriveMeasurements } from './measurements'
import { deriveSummary, focusLocation } from './summary'

// R2.2: everything ReportData derives from the measured sections, by code and in this order:
// focus location -> findings -> summary pick -> plan -> measurements. Pure; the same input gives the same output.
export function deriveAll(m: Measured): Derived {
  const focusId = focusLocation(m)
  const findings = deriveFindings(m, focusId)
  return { cover: deriveCover(m), summary: deriveSummary(m, findings), findings, plan: derivePlan(findings, focusId), measurements: deriveMeasurements(m, focusId) }
}

export { ledgerRows } from './ledger'
export type { Derived, Measured } from './types'
