import { HandoffPending } from '../ai/pitchJson'
import { TIER_LIMITS } from '../lib/pitchEval'
import type { EvalFailure, TrailEntry } from './types'
import { EvalFailure as EvalFailureSchema } from './types'
import { fail, QaContext } from './qa/context'
import { renderFailures } from './qa/renderChecks'
import { staticFailures } from './qa/staticChecks'
import { LocalRenderer } from './qa/localRenderer'
import type { Renderer } from './qa/renderTypes'
import { visionFailures } from './qa/visionReview'
import type { VisionOptions } from './qa/visionReview'
import { autofixKit } from './kit/autofix'
import { tapFix } from './kit/autofixTap'

// Card C5: skill phase 8 as code. runChecks() measures one page; loop() repairs it
// for at most 3 rounds with an injected repair function (the AI builder in production)
// and keeps the best version seen. Still failing = passed:false and the orchestrator
// ships the floor page.

export type { Renderer, RenderReport } from './qa/renderTypes'
export { LocalRenderer } from './qa/localRenderer'
export type { QaContext } from './qa/context'

export type Repair = (html: string, failures: EvalFailure[], round: number) => Promise<string>

export interface LoopOptions { maxRounds?: number; onTrail?: (e: TrailEntry) => void; vision?: VisionOptions | false }
// visionOnly: the page still fails, but only on the AI vision review (a judgement, not a rule). Such a page is
// shippable: the best AI round beats the generic floor page.
export interface LoopResult { html: string; rounds: TrailEntry[]; failures: EvalFailure[]; passed: boolean; visionOnly: boolean; repairRounds: number; bestRound: number }

// All checks for one page. Static checks always run; the render checks run through
// ctx.renderer (default: LocalRenderer on installed Chrome, started and stopped here).
export async function runChecks(html: string, ctx: QaContext): Promise<EvalFailure[]> {
  const own = ctx.renderer ? null : new LocalRenderer()
  const renderer: Renderer = ctx.renderer ?? (own as LocalRenderer)
  let rendered: EvalFailure[]
  let seen: EvalFailure[] = []
  try {
    rendered = renderFailures(await renderer.render(html))
    if (ctx.vision && renderer.screenshot) seen = await visionFailures(html, renderer, ctx.brief, ctx.vision)
  } catch (e) {
    if (e instanceof HandoffPending) throw e
    rendered = [fail('render-error', 'block', `could not render the page: ${(e as Error).message}`)]
  } finally {
    own?.close()
  }
  const round = ctx.round ?? 0
  return [...staticFailures(html, ctx), ...rendered, ...seen].map(f => EvalFailureSchema.parse({ ...f, round }))
}

const blocks = (fs: EvalFailure[]): number => fs.filter(f => f.severity === 'block').length
const onlyVision = (fs: EvalFailure[]): boolean => blocks(fs) > 0 && fs.filter(f => f.severity === 'block').every(f => f.check.startsWith('vision-'))
const better = (a: EvalFailure[], b: EvalFailure[]): boolean => blocks(a) < blocks(b) || (blocks(a) === blocks(b) && a.length < b.length)

function counts(fs: EvalFailure[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const f of fs) out[f.check] = (out[f.check] ?? 0) + 1
  return out
}

function trail(round: number, fs: EvalFailure[], ms: number, repaired: boolean): TrailEntry {
  const b = blocks(fs)
  return {
    stage: 'qaLoop', at: new Date().toISOString(), kind: 'round',
    message: `round ${round}: ${b} block, ${fs.length - b} warn${round === 0 ? ' (initial measurement)' : repaired ? ' after repair' : ' (repair returned the same page)'}`,
    data: { round, block: b, warn: fs.length - b, counts: counts(fs), ms },
  }
}

type Measure = (page: string, round: number, repaired: boolean) => Promise<EvalFailure[]>

function makeMeasure(ctx: QaContext, rounds: TrailEntry[], onTrail?: (e: TrailEntry) => void): Measure {
  // A repair that hands back a page already measured costs no new render.
  const seen = new Map<string, EvalFailure[]>()
  return async (page, round, repaired) => {
    const t0 = Date.now()
    const known = seen.get(page)
    const fs = known ? known.map(f => ({ ...f, round })) : await runChecks(page, { ...ctx, round })
    seen.set(page, fs)
    const entry = trail(round, fs, Date.now() - t0, repaired)
    rounds.push(entry)
    onTrail?.(entry)
    return fs
  }
}

// Repairs run on the best version so far, so a repair that makes things worse is dropped.
async function repairRounds(html: string, measure: Measure, repair: Repair, max: number, rounds: TrailEntry[]): Promise<LoopResult> {
  const fix = (page: string): string => {
    const r = autofixKit(page)
    if (r.changes.length) rounds.push({ stage: 'qaLoop', at: new Date().toISOString(), kind: 'decision', message: `autofix: ${r.changes.length} kit value(s) set (section padding tokens, text on bands)`, data: { changes: r.changes } })
    return r.html
  }
  // Measures a page; tap targets that code can size are fixed and the page measured once more, so a repair round
  // is spent only on what code cannot settle.
  const settle = async (page: string, round: number, repaired: boolean): Promise<{ html: string; failures: EvalFailure[] }> => {
    const failures = await measure(page, round, repaired)
    const t = tapFix(page, failures)
    if (!t.changes.length) return { html: page, failures }
    rounds.push({ stage: 'qaLoop', at: new Date().toISOString(), kind: 'decision', message: `autofix: ${t.changes.length} tap target(s) given a 44px minimum box`, data: { changes: t.changes } })
    return { html: t.html, failures: await measure(t.html, round, true) }
  }
  const start = fix(html)
  const first = await settle(start, 0, false)
  let best = { html: first.html, failures: first.failures, round: 0 }
  let used = 0
  for (let round = 1; round <= max && blocks(best.failures) > 0; round++) {
    used = round
    let next: string
    try { next = fix(await repair(best.html, best.failures, round)) } catch (e) {
      rounds.push({ stage: 'qaLoop', at: new Date().toISOString(), kind: 'obstacle', message: `repair round ${round} threw: ${(e as Error).message}` })
      break
    }
    const settled = await settle(next, round, next !== best.html)
    next = settled.html
    const failures = settled.failures
    if (better(failures, best.failures)) best = { html: next, failures, round }
  }
  return { html: best.html, rounds, failures: best.failures, passed: blocks(best.failures) === 0, visionOnly: onlyVision(best.failures), repairRounds: used, bestRound: best.round }
}

// Tier C is judged on its own copy floor (TT6); the trail says so, so a thin page
// that passes the copy check is explained rather than silently lenient.
function tierTrail(ctx: QaContext): TrailEntry[] {
  if (ctx.brief?.tier !== 'C') return []
  return [{ stage: 'qaLoop', at: new Date().toISOString(), kind: 'decision', message: `tier C: copy floor ${TIER_LIMITS.C.words} words` }]
}

export async function loop(html: string, ctx: QaContext, repair: Repair, opts: LoopOptions = {}): Promise<LoopResult> {
  const own = ctx.renderer ? null : new LocalRenderer()
  const rounds: TrailEntry[] = []
  for (const e of tierTrail(ctx)) { rounds.push(e); opts.onTrail?.(e) }
  try {
    const measure = makeMeasure({ ...ctx, renderer: ctx.renderer ?? own ?? undefined, vision: opts.vision === false ? undefined : opts.vision ?? ctx.vision }, rounds, opts.onTrail)
    return await repairRounds(html, measure, repair, opts.maxRounds ?? 3, rounds)
  } finally {
    own?.close()
  }
}
