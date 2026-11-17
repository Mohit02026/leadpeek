import type { ReportData } from '../report/types'
import { resolvePath } from '../report/checks'

// Builders for the degraded test inputs of renderReport. Each takes the Glow golden
// (expected.json) and returns a ReportData that still parses and passes crossChecks.
// Narrative strings are trimmed by hand where they state a count that no longer holds;
// the rest is left as in the golden, since the layout is what these variants test.

type Finding = ReportData['findings'][number]

// Drops every pointer that no longer resolves, then findings, plan steps and measurements
// that lost all their evidence, so the cross-field checks keep passing.
export function prune(d: ReportData): ReportData {
  const alive = (path: string): boolean => resolvePath(d, path) !== undefined
  const findings: Finding[] = d.findings
    .map(f => ({ ...f, evidence: f.evidence.filter(e => alive(e.path)) }))
    .filter(f => f.evidence.length > 0)
  const ids = new Set(findings.map(f => f.id))
  const steps = d.plan.steps.map(s => ({ ...s, cites: s.cites.filter(c => ids.has(c)) })).filter(s => s.cites.length > 0)
  const keys = new Set(steps.map(s => s.key))
  return {
    ...d,
    findings,
    plan: { steps },
    summary: { ...d.summary, fixTodayFindingId: d.summary.fixTodayFindingId !== null && ids.has(d.summary.fixTodayFindingId) ? d.summary.fixTodayFindingId : null },
    measurements: d.measurements.filter(m => m.todayFrom.every(alive)),
    narrative: { ...d.narrative, plan: { ...d.narrative.plan, steps: d.narrative.plan.steps.filter(s => keys.has(s.key)) } },
  }
}

export function unavailableSections(base: ReportData): ReportData {
  const d = structuredClone(base)
  d.grids = { status: 'unavailable', reason: 'the grid searches returned no results after two attempts' }
  d.aiCheck = { status: 'unavailable', reason: 'none of the four assistants answered both questions' }
  d.website = { status: 'unavailable', reason: 'the server reset the connection (ECONNRESET) on the first request' }
  d.cover = { ...d.cover, mapGrids: 0, aiAssistants: 0, pagesChecked: 0 }
  d.meta.caveats = d.meta.caveats.filter(c => c.page === 5 || c.page === 7)
  return prune(d)
}

const LONG = {
  company: 'Bright & Beautiful <MedSpa> Group of Greater Houston and the Surrounding Counties',
  domain: 'extraordinarily-long-subdomain-for-the-bright-and-beautiful-group.example-aesthetics-clinics.com',
  rival: 'The Extraordinarily Well-Reviewed Houston Aesthetics and Wellness Institute',
  lookalike: 'New Look Aesthetics & Wellness Boutique of River Oaks <Galleria>',
  label: 'Bright Beautiful Houston Galleria Uptown',
}

// Long names everywhere a third-party or company name is printed, plus markup characters.
export function longNames(base: ReportData): ReportData {
  const swaps: Array<[string, string]> = [
    ['Glow MedSpa', LONG.company], ['Glow Medspa', LONG.company], ['glowmedspa.com', LONG.domain],
    ['NakedMD', LONG.rival], ['New Look Asthetics', LONG.lookalike],
    ['Glow Houston', LONG.label], ['Total Med', 'Total Med Solutions Aesthetic and Weight Loss Center'], ['Novuskin', 'Novuskin Advanced Dermatology and Medical Spa Frisco'],
  ]
  let text = JSON.stringify(base)
  for (const [from, to] of swaps) text = text.split(from).join(JSON.stringify(to).slice(1, -1))
  return JSON.parse(text) as ReportData
}

