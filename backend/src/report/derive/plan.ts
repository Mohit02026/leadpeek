import { Plan } from '../types'
import type { Finding, FindingKind, PlanStep, ReportData } from '../types'
import { T } from './thresholds'

// The page-10 step library. Order here IS the plan order. The rule behind it, from the Spec:
//   1 wrong data first   (second profile on the phone: Day 1)
//   2 site defects       (local phones, profile address and hours, booking link, test pages: Week 1; duplicate pages: Weeks 1-3)
//   3 names everywhere   (closed or lookalike listings: Weeks 2-4)
//   4 profiles + schema  (categories, schema, the thin location page: Month 2)
//   5 links and city     (authority, map pack, grids: Month 2 onward)
//   6 AI answers         (Month 3 onward)
//   7 measurement        (fixed last)
// A step appears only when at least one of its `primary` finding kinds exists; it then cites those
// findings plus any `also` kinds that exist (so a step never claims a finding that is absent).
// `key` may hold {focus}, replaced by the focus location id: the Spec's two city steps are named after
// the city (houston-authority, win-houston-ai-answers). `when` is relative to the run date.

const DASH = '\u2013'

export interface Entry { key: string; when: string; primary: FindingKind[]; also: FindingKind[] }

export const LIBRARY: Entry[] = [
  { key: 'second-profile', when: 'Day 1', primary: ['duplicate-profile'], also: [] },
  { key: 'local-numbers-live-pages', when: 'Week 1', primary: ['site-wrong-phone', 'profile-site-mismatch', 'profile-hours-missing', 'site-broken-booking', 'site-test-pages'], also: [] },
  { key: 'one-page-per-treatment-per-city', when: `Weeks 1${DASH}3`, primary: ['site-duplicate-pages', 'site-audit-issues'], also: [] },
  { key: 'one-name-everywhere', when: `Weeks 2${DASH}4`, primary: ['closed-listing', 'different-business-name'], also: [] },
  { key: 'profiles-and-schema', when: 'Month 2', primary: ['profile-category-gap', 'site-no-schema', 'site-thin-location-page'], also: [] },
  { key: '{focus}-authority', when: 'Month 2 onward', primary: ['authority-wrong-city', 'city-map-pack-missing', 'grid-rival-leads'], also: [] },
  { key: 'win-{focus}-ai-answers', when: 'Month 3 onward', primary: ['ai-not-naming'], also: ['different-business-name'] },
]

// The library entry a plan step key came from ("{focus}" stands for the focus location id), so wording can tell a step's own finding
// kinds from the extra ones it also cites.
const escapeRe = (s: string): string => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
export function entryFor(stepKey: string): Entry | undefined {
  return LIBRARY.find(e => new RegExp(`^${e.key.split('{focus}').map(escapeRe).join('.+')}$`).test(stepKey))
}

export const MEASURE_KEY = 'measure-rankings'
const MEASURE_WHEN = 'Month 3 onward'
// What the measurement step watches first: the ranking outcomes. Other findings fill the rest.
const OUTCOME_KINDS: FindingKind[] = ['city-map-pack-missing', 'grid-rival-leads', 'ai-not-naming', 'authority-wrong-city']
const SEVERITY_RANK: Record<Finding['severity'], number> = { critical: 0, warning: 1, info: 2 }

const ofKinds = (findings: Finding[], kinds: FindingKind[]): number[] => kinds.flatMap(k => findings.filter(f => f.kind === k).map(f => f.id))

function libraryStep(e: Entry, findings: Finding[], focusId: string): PlanStep[] {
  if (!ofKinds(findings, e.primary).length) return []
  const cites = [...new Set(ofKinds(findings, [...e.primary, ...e.also]))].slice(0, 8)
  return [{ key: e.key.replace('{focus}', focusId), when: e.when, cites }]
}

// The measure step cites the findings it tracks (the contract needs at least one citation, so it
// exists only when there is a finding to cite). Dropped first when the plan is full.
function measureStep(findings: Finding[]): PlanStep[] {
  if (!findings.length) return []
  const rest = [...findings].filter(f => !OUTCOME_KINDS.includes(f.kind)).sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.id - b.id)
  const cites = [...new Set([...ofKinds(findings, OUTCOME_KINDS), ...rest.map(f => f.id)])].slice(0, 8)
  return [{ key: MEASURE_KEY, when: MEASURE_WHEN, cites }]
}

export function derivePlan(findings: Finding[], focusId: string): ReportData['plan'] {
  const steps = [...LIBRARY.flatMap(e => libraryStep(e, findings, focusId)), ...measureStep(findings)]
  return Plan.parse({ steps: steps.slice(0, T.maxSteps) })
}
