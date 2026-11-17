import fs from 'node:fs'
import path from 'node:path'
import { RUBRIC } from '../../ai/pitchRubric'
import { evalStatic } from '../../lib/pitchEval'
import { kitLint } from '../kit/kitLint'
import { copyCheck } from '../build/copyCheck'
import { availableFactKeys } from '../qa/context'
import type { DesignBrief, EvalFailure, Facts, TrailEntry } from '../types'

// Trial only (card C7): what results.json records per site.

export interface CriterionResult { id: string; title: string; checker: string; result: 'pass' | 'fail' | 'pending user'; detail: string }

const RENDER_IDS = new Set(['overflow', 'tap', 'contrast', 'fold'])

// The 17 automatic criteria (13 static + 4 rendered) and the 2 human ones.
export function rubric(html: string, facts: Facts, brief: DesignBrief, failures: EvalFailure[]): CriterionResult[] {
  const stat = new Map(evalStatic(html, availableFactKeys(facts), { tier: brief.tier }).map(r => [r.id, r]))
  return RUBRIC.map(c => {
    if (c.checker === 'human') return { id: c.id, title: c.title, checker: c.checker, result: 'pending user' as const, detail: 'the user judges this from the side-by-side' }
    if (RENDER_IDS.has(c.id)) {
      const n = failures.filter(f => f.check === c.id && f.severity === 'block').length
      return { id: c.id, title: c.title, checker: c.checker, result: n ? 'fail' as const : 'pass' as const, detail: n ? `${n} block failure(s)` : 'measured at 9 widths x 2 schemes' }
    }
    const r = stat.get(c.id)
    return { id: c.id, title: c.title, checker: c.checker, result: r?.ok ? 'pass' as const : 'fail' as const, detail: r?.detail ?? 'not evaluated' }
  })
}

const countBy = (fs: EvalFailure[]): Record<string, number> => fs.reduce<Record<string, number>>((o, f) => ({ ...o, [f.check]: (o[f.check] ?? 0) + 1 }), {})

export function finalChecks(html: string, facts: Facts, failures: EvalFailure[]): Record<string, unknown> {
  const blocks = failures.filter(f => f.severity === 'block')
  return {
    kitLint: kitLint(html).length,
    copyIssues: copyCheck(html, facts).map(i => `${i.kind}: ${i.text}`),
    blockFailures: blocks.length,
    blockByCheck: countBy(blocks),
    warnByCheck: countBy(failures.filter(f => f.severity === 'warn')),
    blockSamples: [...new Set(blocks.map(f => `${f.check}: ${f.message}`))].slice(0, 15),
  }
}

export function loopTrail(rounds: TrailEntry[]): Array<Record<string, unknown>> {
  return rounds.filter(r => r.kind === 'round').map(r => ({ round: r.data?.round, block: r.data?.block, warn: r.data?.warn, byCheck: r.data?.counts, message: r.message }))
}

// Builder and repair calls of this site: one cache entry per distinct answered prompt.
export function callSizes(cacheDir: string, handoffDir: string): Record<string, { calls: number; requestChars: number; responseChars: number }> {
  const out: Record<string, { calls: number; requestChars: number; responseChars: number }> = {}
  if (!fs.existsSync(cacheDir)) return out
  for (const file of fs.readdirSync(cacheDir).filter(f => /^[0-9a-f]{64}\.json$/.test(f))) {
    const e = JSON.parse(fs.readFileSync(path.join(cacheDir, file), 'utf8')) as { stage: string; key: string; response: unknown }
    const req = path.join(handoffDir, `${e.key}.request.json`)
    const r = fs.existsSync(req) ? (JSON.parse(fs.readFileSync(req, 'utf8')) as { system?: string; user?: string }) : {}
    const o = (out[e.stage] ??= { calls: 0, requestChars: 0, responseChars: 0 })
    o.calls++
    o.requestChars += (r.system ?? '').length + (r.user ?? '').length
    // Builder replies are tagged text (a string); JSON stages are measured as serialised JSON.
    o.responseChars += typeof e.response === 'string' ? e.response.length : JSON.stringify(e.response).length
  }
  return out
}

export function buildTrail(trail: TrailEntry[]): Record<string, unknown> {
  const rounds = trail.filter(t => t.kind === 'round').map(t => t.message)
  return {
    heroAttempts: rounds.filter(m => /^hero attempt/.test(m)).length,
    sectionRebuilds: rounds.filter(m => /one rebuild/.test(m)).length,
    floorBlocks: trail.filter(t => t.kind === 'floor').map(t => t.message),
    rounds,
  }
}
