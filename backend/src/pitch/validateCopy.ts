import type { Facts } from './types'
import { extractBlocks } from './copy/blocks'
import type { BlockRole, CopyBlock } from './copy/blocks'
import { findBannedClaims } from './copy/bannedClaims'
import { buildFactIndex } from './copy/factIndex'
import type { FactIndex } from './copy/factIndex'
import { checkNames } from './copy/names'
import { checkNumbers } from './copy/numbers'
import { lengthProblem, placeholderHits } from './copy/rules'

// Card B5. Pure code: reads the visible copy of a generated page element by
// element and reports anything Facts does not back. No model, no network.
// Checked text: body text, <title>, meta and og descriptions, img alt. Skipped:
// script, style, JSON-LD, svg and every attribute except alt.

export { fallbackLines } from './copy/fallback'
export type { FallbackLines } from './copy/fallback'
export { BANNED_CLAIMS } from './copy/bannedClaims'
export { LIMITS } from './copy/rules'
export { STRUCTURAL_WORDS, COMMON_WORDS } from './copy/words'

export interface CopyIssue {
  kind: 'banned-claim' | 'unsourced-number' | 'unsourced-name' | 'too-long' | 'placeholder'
  text: string
  message: string
  selector?: string
}

const QUOTED = /[“"]([^”"]{8,})[”"]/g
// The concept label and copyright lines may carry a year.
const LABEL = /redesign concept by|concept by exchange four|©|copyright/i
// Roles whose opening words may be UI labels (names.ts labelPrefix).
const LABEL_START = new Set<BlockRole>(['h1', 'heading', 'cta'])
const clip = (s: string): string => (s.length > 140 ? `${s.slice(0, 137)}...` : s)

// Wording copied from Facts is exempt: quoted reviews, the tagline, service names.
function scrub(text: string, idx: FactIndex): string {
  const unquoted = text.replace(QUOTED, (m, seg: string) => (idx.quoted(seg) ? ' ~ ' : m))
  return idx.strip(unquoted)
}

function issuesFor(b: CopyBlock, idx: FactIndex): CopyIssue[] {
  const out: CopyIssue[] = []
  const add = (kind: CopyIssue['kind'], text: string, message: string): void => { out.push({ kind, text: clip(text), message, selector: b.selector }) }
  for (const h of placeholderHits(b.text)) add('placeholder', h.text, `Remove the ${h.what}`)
  // A verbatim review under an H2 is a quote from Facts, not a section intro written by the model.
  const long = b.role === 'intro' && idx.isReview(b.text) ? null : lengthProblem(b.role, b.text)
  if (long) add('too-long', b.text, `${long}. Shorten it`)
  const text = scrub(b.text, idx)
  for (const h of findBannedClaims(text, idx)) add('banned-claim', h.text, `"${h.text}" is a banned claim (${h.id}): ${h.why} Remove it, or use wording that appears in Facts`)
  for (const n of checkNumbers(text, idx, LABEL.test(b.text))) add('unsourced-number', n.text, `${n.message}. Remove it or use a figure from Facts`)
  for (const name of checkNames(text, idx, LABEL_START.has(b.role))) add('unsourced-name', name, `Proper noun "${name}" is not in Facts. Remove it or use a name from Facts`)
  return out
}

export function validateCopy(html: string, facts: Facts): CopyIssue[] {
  const idx = buildFactIndex(facts)
  const seen = new Set<string>()
  return extractBlocks(html).flatMap(b => issuesFor(b, idx)).filter(i => {
    const key = `${i.kind}|${i.text}|${i.selector}`
    return seen.has(key) ? false : (seen.add(key), true)
  })
}
