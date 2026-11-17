import { FIELDS, FIELD_LABEL } from './types'
import type { Baseline, Field, Grade, Grades, HostResult } from './types'

// Printing and the regression rule.

// Best to worst: C > P > N > M > W. N is only neutral-good when expected.json
// says the field is not on the site, in which case it ranks with C; otherwise
// an N means the truth and the grader disagree and it ranks as a plain N.
const RANK: Record<Grade, number> = { C: 4, P: 3, N: 2, M: 1, W: 0 }

export function rank(g: Grade, expected: Grade): number {
  return g === 'N' && expected === 'N' ? RANK.C : RANK[g]
}

export interface Regression { stage: string; host: string; field: Field; was: Grade; now: Grade }

export function regressions(stage: string, now: Record<string, HostResult>, base: Record<string, Grades>): Regression[] {
  const out: Regression[] = []
  for (const [host, res] of Object.entries(now)) {
    const prev = base[host]
    if (!prev) continue
    for (const f of FIELDS) {
      if (rank(res.grades[f], res.reportGrades[f]) < rank(prev[f], res.reportGrades[f])) out.push({ stage, host, field: f, was: prev[f], now: res.grades[f] })
    }
  }
  return out
}

export function table(rows: Record<string, HostResult>): string {
  const head = `| Site | ${FIELDS.map(f => FIELD_LABEL[f]).join(' | ')} |`
  const sep = `|${'---|'.repeat(FIELDS.length + 1)}`
  const body = Object.values(rows).map(r => `| ${r.label} | ${FIELDS.map(f => r.grades[f]).join(' | ')} |`)
  return [head, sep, ...body].join('\n')
}

// Where the computed grade differs from the grade written in expected.json
// (the sample-report grade), so each difference can be explained.
export function differences(rows: Record<string, HostResult>): string[] {
  const out: string[] = []
  for (const [host, r] of Object.entries(rows)) {
    for (const f of FIELDS) if (r.grades[f] !== r.reportGrades[f]) out.push(`${r.label} (${host}) ${FIELD_LABEL[f]}: runner ${r.grades[f]}, report ${r.reportGrades[f]}`)
  }
  return out
}

export function toBaseline(stages: Record<string, Record<string, HostResult>>): Baseline {
  const out: Baseline = { stages: {} }
  for (const [stage, rows] of Object.entries(stages)) {
    out.stages[stage] = Object.fromEntries(Object.entries(rows).map(([host, r]) => [host, r.grades]))
  }
  return out
}
