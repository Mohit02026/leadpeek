import { CacheMissError, HandoffPending, PitchSchemaError, json } from '../../ai/provider'
import type { JsonOptions } from '../../ai/provider'
import { anthropicTransport } from '../../ai/pitchTransport'
import type { Transport } from '../../ai/pitchTransport'
import { Narrative } from '../types'
import type { ReportBody } from './corpus'
import { fallbackNarrative, getSlot, setSlot } from './fallback'
import { NARRATIVE_SYSTEM, narrativeUser, repairUser } from './prompt'
import { validateNarrative } from './validate'
import type { NarrativeIssue } from './validate'

// Stage 'report-narrative': one structured call that returns the narrative
// slots, a code validator, one repair round that sends the issues back (two
// calls at most), and template sentences for every slot that still fails.
// Model per stage: STAGE_MODELS in ai/pitchTransport.ts, or PITCH_MODEL_REPORT_NARRATIVE.
// Modes: PITCH_AI_MODE live | record | replay | handoff, as for every pitch stage.

export const STAGE = 'report-narrative'

export type TrailKind = 'call' | 'issues' | 'fallback' | 'accepted'
export interface NarrativeTrailEntry { attempt: number; kind: TrailKind; slot: string | null; message: string }
// unresolved: issues the validator still finds in the returned narrative (template text included). The text is returned anyway so the
// run completes; the caller decides whether to warn about it.
export interface NarrativeResult { narrative: Narrative; narrativeTrail: NarrativeTrailEntry[]; unresolved: NarrativeIssue[] }
// template: the sentences used for slots the model got wrong; the report's own fallback unless a test supplies one.
export interface NarrativeOptions { json?: JsonOptions; template?: (report: ReportBody) => Narrative }

interface Attempt { narrative: Narrative | null; raw: unknown; issues: NarrativeIssue[] }

async function ask(user: string, report: ReportBody, attempt: number, trail: NarrativeTrailEntry[], opts: NarrativeOptions): Promise<Attempt> {
  try {
    const narrative = await json(STAGE, NARRATIVE_SYSTEM, user, Narrative, [], opts.json)
    const issues = validateNarrative(report, narrative)
    trail.push({ attempt, kind: 'call', slot: null, message: issues.length ? `reply parsed, ${issues.length} validator issues` : 'reply parsed, no validator issues' })
    return { narrative, raw: narrative, issues }
  } catch (e) {
    if (e instanceof HandoffPending || e instanceof CacheMissError) throw e
    const message = e instanceof Error ? e.message : String(e)
    trail.push({ attempt, kind: 'call', slot: null, message: `call failed: ${message}` })
    const schema = e instanceof PitchSchemaError
    return { narrative: null, raw: schema ? e.rawText : null, issues: schema ? [{ slot: '(schema)', reason: e.issues }] : [] }
  }
}

const fewer = (a: Attempt, b: Attempt): Attempt =>
  !b.narrative ? a : !a.narrative ? b : b.issues.length <= a.issues.length ? b : a

function groupBySlot(issues: NarrativeIssue[]): Map<string, string[]> {
  const m = new Map<string, string[]>()
  for (const i of issues) m.set(i.slot, [...(m.get(i.slot) ?? []), i.reason])
  return m
}

// Every slot with an issue takes the template text; everything else keeps the AI text.
function mergeFallback(report: ReportBody, best: Attempt, trail: NarrativeTrailEntry[], template: (r: ReportBody) => Narrative): Narrative {
  const fb = template(report)
  if (!best.narrative) {
    trail.push({ attempt: 0, kind: 'fallback', slot: '*', message: 'no usable AI reply, every slot is template text' })
    return fb
  }
  const merged = JSON.parse(JSON.stringify(best.narrative)) as Record<string, unknown>
  for (const [slot, reasons] of groupBySlot(best.issues)) {
    const value = getSlot(fb, slot)
    if (value === undefined) {
      trail.push({ attempt: 0, kind: 'fallback', slot: '*', message: `issue at unknown slot ${slot}, every slot is template text` })
      return fb
    }
    setSlot(merged, slot, value, message => trail.push({ attempt: 0, kind: 'fallback', slot, message }))
    trail.push({ attempt: 0, kind: 'fallback', slot, message: reasons.join('; ') })
  }
  return Narrative.parse(merged)
}

// Template text for the whole narrative or the failing slots, then one last check so text that still fails is reported, not hidden.
function finish(report: ReportBody, best: Attempt, trail: NarrativeTrailEntry[], opts: NarrativeOptions): NarrativeResult {
  const narrative = mergeFallback(report, best, trail, opts.template ?? fallbackNarrative)
  const unresolved = validateNarrative(report, narrative)
  for (const i of unresolved) trail.push({ attempt: 0, kind: 'issues', slot: i.slot, message: `template text still fails: ${i.reason}` })
  return { narrative, narrativeTrail: trail, unresolved }
}

// Counts every model call this narrative makes, the ones json() sends on its own included.
function counting(given: NarrativeOptions): { opts: NarrativeOptions; calls: () => number } {
  let n = 0
  const base = given.json?.transport ?? anthropicTransport
  const transport: Transport = req => { n++; return base(req) }
  return { opts: { ...given, json: { ...given.json, transport } }, calls: () => n }
}

export async function writeNarrative(report: ReportBody, given: NarrativeOptions = {}): Promise<NarrativeResult> {
  const trail: NarrativeTrailEntry[] = []
  const user = narrativeUser(report)
  const { opts, calls } = counting(given)
  const first = await ask(user, report, 1, trail, opts)
  if (first.narrative && first.issues.length === 0) {
    trail.push({ attempt: 1, kind: 'accepted', slot: null, message: 'AI narrative accepted on the first call' })
    return { narrative: first.narrative, narrativeTrail: trail, unresolved: [] }
  }
  // A call that failed without a reply to repair (timeout, 4xx, cut-off) would only be sent again unchanged and paid for twice.
  // json() already sends a reply that does not fit the schema back once on its own, so a first ask can have cost two calls. A repair
  // round (up to two more) would pass the shared limit of three calls in all: the template stands in then.
  if (calls() > 1 || (first.narrative === null && first.raw === null)) return finish(report, first, trail, opts)
  for (const i of first.issues) trail.push({ attempt: 1, kind: 'issues', slot: i.slot, message: i.reason })
  const second = await ask(repairUser(user, first.raw, first.issues), report, 2, trail, opts)
  if (second.narrative && second.issues.length === 0) {
    trail.push({ attempt: 2, kind: 'accepted', slot: null, message: 'AI narrative accepted after one repair round' })
    return { narrative: second.narrative, narrativeTrail: trail, unresolved: [] }
  }
  for (const i of second.issues) trail.push({ attempt: 2, kind: 'issues', slot: i.slot, message: i.reason })
  return finish(report, fewer(first, second), trail, opts)
}
