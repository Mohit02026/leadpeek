import type { z } from 'zod'
import type { DesignBrief, EvalFailure, Facts, LedgerRowSchema } from '../types'
import type { FactKey } from '../../ai/pitchRubric'
import type { Renderer } from './renderTypes'
import type { VisionOptions } from './visionReview'

// What every check in the measure-fix loop (card C5) receives besides the HTML.

export type LedgerRow = z.infer<typeof LedgerRowSchema>

export interface QaContext {
  facts: Facts
  // The whole ledger; only On-page rows are verified (Part E).
  ledger: LedgerRow[]
  // Section map and references. Without it the section-map adherence check is skipped.
  brief?: DesignBrief
  // URLs that exist on the client's site (crawl). Without it the invented-URL check is skipped.
  knownUrls?: string[]
  // Defaults to a LocalRenderer (installed Chrome). The production render worker (E3) plugs in here.
  renderer?: Renderer
  // Set by loop(); stamped on every failure of this run.
  round?: number
  // Opt-in (C7): run the copy validator (B5) as a block check, so the loop feeds copy
  // issues back to the repair. Off by default: the hand-built reference pages carry
  // known B5 findings and checkQaLoop measures them without it.
  checkCopy?: boolean
  // Opt-in (R4): the vision review of the first screen (needs a renderer with screenshot()).
  // Off by default; unit checks leave it off. A pending handoff propagates out of runChecks.
  vision?: VisionOptions
}

export function fail(
  check: string,
  severity: EvalFailure['severity'],
  message: string,
  extra: Partial<Pick<EvalFailure, 'width' | 'scheme' | 'selector'>> = {},
): EvalFailure {
  return { check, severity, round: 0, message, ...extra }
}

const hasContent = (f: Facts): Array<[FactKey, boolean]> => [
  ['services', f.services.length >= 3],
  ['rating', f.rating !== null],
  ['reviews', f.reviewCount !== null || f.reviews.length > 0],
  // An address with a logged conflict is not shown (the client must confirm it first). The rubric detector needs a postcode, so an address without one is not counted.
  ['address', f.address?.value.postcode !== undefined && !f.conflicts.some(c => c.field === 'address')],
  ['phone', f.phone !== null],
  ['hours', f.hours.length > 0],
]

// The facts a page was GIVEN. The rubric's 'content-depth' counts only these, so a
// type-led page for a client with no rating or reviews is not failed for lacking them.
export function availableFactKeys(f: Facts): FactKey[] {
  return hasContent(f).filter(([, has]) => has).map(([key]) => key)
}

export const decode = (s: string): string =>
  s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&ndash;|&#8211;/g, '-').replace(/&mdash;|&#8212;/g, '-').replace(/&ldquo;|&rdquo;|&#822[01];/g, '"').replace(/&nbsp;/g, ' ')
    .replace(/&rsquo;|&lsquo;|&#821[67];/g, "'").replace(/&hellip;|&#8230;/g, '...')

export const digits = (s: string): string => s.replace(/\D/g, '')
export const last10 = (s: string): string => digits(s).slice(-10)
