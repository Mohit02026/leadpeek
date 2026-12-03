import { Narrative } from '../types'
import type { ReportBody } from './corpus'
import { aiCheckText, backlinksText, otherNamesText, profilesText, websiteText } from './fallbackPages'
import { coverText, gridsText, measurementsText, nextStepText, planText, standingText, summaryText } from './fallbackSummary'
import { profileChecksText } from './fallbackProfile'

// Deterministic template narrative, built from the report data only. The stage
// uses it per slot when the AI text fails validation twice, or whole when the
// call itself fails. It is checked by the same validator as AI text.

export function fallbackNarrative(r: ReportBody): Narrative {
  return Narrative.parse({
    cover: coverText(r),
    summary: summaryText(r),
    standing: standingText(r),
    grids: gridsText(r),
    otherNames: otherNamesText(r),
    profiles: profilesText(r),
    backlinks: backlinksText(r),
    aiCheck: aiCheckText(r),
    website: websiteText(r),
    plan: planText(r),
    measurements: measurementsText(r),
    nextStep: nextStepText(r),
    profileChecks: profileChecksText(r),
  })
}

type Json = Record<string, unknown>

// Writes `value` into `target` at a slot path such as "grids.captions[1].text".
// A path that names a list ("plan.steps") replaces the whole list. A path whose parent is missing places nothing; onMiss says so.
export function setSlot(target: Json, path: string, value: unknown, onMiss?: (message: string) => void): void {
  const parts = path.split(/[.[\]]+/).filter(Boolean)
  let cur: Json | unknown[] = target
  for (const p of parts.slice(0, -1)) {
    const next = (cur as Json)[p]
    if (next === null || typeof next !== 'object') { onMiss?.(`template text for ${path} could not be placed: "${p}" is missing from the AI reply`); return }
    cur = next as Json
  }
  ;(cur as Json)[parts[parts.length - 1]] = value
}

export function getSlot(source: unknown, path: string): unknown {
  let cur: unknown = source
  for (const p of path.split(/[.[\]]+/).filter(Boolean)) {
    if (cur === null || typeof cur !== 'object') return undefined
    cur = (cur as Json)[p]
  }
  return cur
}
