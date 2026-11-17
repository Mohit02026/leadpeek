import { json } from '../ai/pitchJson'
import type { JsonOptions } from '../ai/pitchJson'
import { CleanPage } from './types'
import { ExtractAnswer } from './extract/answer'
import { EXTRACT_SYSTEM, buildUser } from './extract/prompt'
import type { ExtractCtx } from './extract/prompt'

// Stage B2, the AI half: one model call reads the cleaned pages and returns
// services, areas, hours and reviews, each with a verbatim quote and the url
// it came from. validateExtraction (pure code) decides what survives.
//
// In handoff mode this throws HandoffPending until a response file exists;
// in replay mode (the default) a missing cache entry is a CacheMissError.

export type { ExtractCtx } from './extract/prompt'
export { EXTRACT_SYSTEM, buildUser } from './extract/prompt'

export { ExtractAnswer, ScanEntry } from './extract/answer'

// Returns the model's answer: the scan plus the Extraction. Pass it straight to
// validateExtraction, which checks the scan and keeps only the Extraction.
export async function extractFacts(pages: CleanPage[], ctx: ExtractCtx, opts: JsonOptions = {}): Promise<ExtractAnswer> {
  const checked = pages.map(p => CleanPage.parse(p))
  const user = buildUser(checked, ctx)
  return json('extract', EXTRACT_SYSTEM, user, ExtractAnswer, [], opts)
}
