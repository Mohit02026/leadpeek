import type { EvalFailure } from '../types'
import type { JudgeResult } from './schema'

// One revision pass driven by the judge. The judge's failed checklist items and its concrete fixes become repair
// failures; the repair model edits the page; code re-measures it (a revision that breaks the QA rules is dropped),
// the judge looks again, and the better page is kept. At most one revision: a second would chase the judge's noise.

export interface ReviseDeps {
  repair: (html: string, failures: EvalFailure[], round: number) => Promise<string>
  // The QA measure for the revised page: it must have no blocking failure.
  blocks: (html: string) => Promise<number>
  judge: (html: string) => Promise<JudgeResult>
}

export interface ReviseResult {
  html: string
  before: JudgeResult
  after: JudgeResult | null
  kept: 'original' | 'revised'
  note: string
}

export function judgeFailures(r: JudgeResult): EvalFailure[] {
  const item = r.failed.map(f => ({ check: `judge-${f.id}`, severity: 'block' as const, round: 1, message: f.why }))
  const fix = r.fixes.map(f => ({ check: 'judge-fix', severity: 'block' as const, round: 1, message: `${f.region}: ${f.change}` }))
  return [...item, ...fix]
}

// A revision is kept when it wins where the original did not, beats the original, or passes more items while still winning.
export function better(after: JudgeResult, before: JudgeResult): boolean {
  if (after.beats && !before.beats) return true
  if (after.winner === 'ours' && before.winner !== 'ours') return true
  return after.winner === 'ours' && before.winner === 'ours' && after.passed > before.passed
}

export async function reviseByJudge(html: string, before: JudgeResult, deps: ReviseDeps): Promise<ReviseResult> {
  if (before.beats) return { html, before, after: null, kept: 'original', note: 'the page already beats the original; no revision' }
  const revised = await deps.repair(html, judgeFailures(before), 1)
  if (revised === html) return { html, before, after: null, kept: 'original', note: 'the repair returned the same page' }
  const blocks = await deps.blocks(revised)
  if (blocks > 0) return { html, before, after: null, kept: 'original', note: `the revision broke ${blocks} QA rule(s) and was dropped` }
  const after = await deps.judge(revised)
  const keep = better(after, before)
  return { html: keep ? revised : html, before, after, kept: keep ? 'revised' : 'original', note: `judge ${before.passed}/${before.total} (${before.winner}) -> ${after.passed}/${after.total} (${after.winner}); ${keep ? 'revision kept' : 'original kept'}` }
}
