import { CacheMissError, HandoffPending, PitchSchemaError, json } from '../../ai/provider'
import type { JsonOptions } from '../../ai/provider'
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
export interface NarrativeResult { narrative: Narrative; narrativeTrail: NarrativeTrailEntry[] }
export interface NarrativeOptions { json?: JsonOptions }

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
function mergeFallback(report: ReportBody, best: Attempt, trail: NarrativeTrailEntry[]): Narrative {
  const fb = fallbackNarrative(report)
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
    setSlot(merged, slot, value)
    trail.push({ attempt: 0, kind: 'fallback', slot, message: reasons.join('; ') })
  }
  return Narrative.parse(merged)
}

export async function writeNarrative(report: ReportBody, opts: NarrativeOptions = {}): Promise<NarrativeResult> {
  const trail: NarrativeTrailEntry[] = []
  const user = narrativeUser(report)
  const first = await ask(user, report, 1, trail, opts)
  if (first.narrative && first.issues.length === 0) {
    trail.push({ attempt: 1, kind: 'accepted', slot: null, message: 'AI narrative accepted on the first call' })
    return { narrative: first.narrative, narrativeTrail: trail }
  }
  for (const i of first.issues) trail.push({ attempt: 1, kind: 'issues', slot: i.slot, message: i.reason })
  const again = first.narrative === null && first.raw === null ? user : repairUser(user, first.raw, first.issues)
  const second = await ask(again, report, 2, trail, opts)
  if (second.narrative && second.issues.length === 0) {
    trail.push({ attempt: 2, kind: 'accepted', slot: null, message: 'AI narrative accepted after one repair round' })
    return { narrative: second.narrative, narrativeTrail: trail }
  }
  for (const i of second.issues) trail.push({ attempt: 2, kind: 'issues', slot: i.slot, message: i.reason })
  const narrative = mergeFallback(report, fewer(first, second), trail)
  const left = validateNarrative(report, narrative)
  for (const i of left) trail.push({ attempt: 0, kind: 'issues', slot: i.slot, message: `template text still fails: ${i.reason}` })
  return { narrative, narrativeTrail: trail }
}
