import { z } from 'zod'
import { json } from '../ai/pitchJson'
import type { JsonOptions } from '../ai/pitchJson'
import type { EvalFailure, TrailEntry } from './types'
import type { Repair } from './qaLoop'
import { displayHtml, REPAIR_SYSTEM, repairUser } from './repair/prompt'
import type { RepairCtx } from './repair/prompt'

// Card C7: the AI repair for the measure-fix loop (C5). The strong model gets the
// assembled page plus its failures and answers with literal find/replace edits. Code
// applies an edit only when its find text occurs exactly once in the page as shown and
// in the real page, outside the code-owned parts; anything else is dropped and logged.
// The loop measures the result; copy, lint and claims are re-checked there.

export const STAGE = 'repair'
export { REPAIR_SYSTEM } from './repair/prompt'

export const RepairReply = z.object({
  edits: z.array(z.object({ find: z.string().min(1), replace: z.string() }).strict()).max(40),
  notes: z.string().min(1),
}).strict()
export type RepairReply = z.infer<typeof RepairReply>

export interface RepairOptions extends RepairCtx { json?: JsonOptions; onTrail?: (e: TrailEntry) => void }

const occurrences = (hay: string, needle: string): number => hay.split(needle).length - 1
const OWNED = [/<script[^>]*application\/ld\+json/i, /concept-label/, /class="skip-link"/, /^\s*:root\b|--size-\d+\s*:/m]

export interface Applied { html: string; applied: number; dropped: string[] }

export function applyEdits(html: string, reply: RepairReply): Applied {
  let page = html
  const dropped: string[] = []
  let applied = 0
  for (const [i, e] of reply.edits.entries()) {
    const why = occurrences(displayHtml(page), e.find) !== 1 ? 'find text is not unique in the page as shown'
      : occurrences(page, e.find) !== 1 ? 'find text is not unique in the page'
        : OWNED.some(re => re.test(e.find)) || /<script\b/i.test(e.replace) ? 'touches a code-owned part or adds a script' : null
    if (why) { dropped.push(`edit ${i + 1}: ${why}`); continue }
    page = page.replace(e.find, () => e.replace)
    applied++
  }
  return { html: page, applied, dropped }
}

const entry = (message: string, data?: Record<string, unknown>): TrailEntry =>
  ({ stage: STAGE, at: new Date().toISOString(), kind: 'decision', message, ...(data ? { data } : {}) })

export function makeRepair(opts: RepairOptions): Repair {
  return async (html: string, failures: EvalFailure[], round: number): Promise<string> => {
    const reply = await json(STAGE, REPAIR_SYSTEM, repairUser(opts, html, failures, round), RepairReply, [], opts.json)
    const out = applyEdits(html, reply)
    opts.onTrail?.(entry(`repair round ${round}: ${out.applied} of ${reply.edits.length} edit(s) applied`, { dropped: out.dropped, notes: reply.notes }))
    return out.html
  }
}
