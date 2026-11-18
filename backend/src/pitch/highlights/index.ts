import { json } from '../../ai/pitchJson'
import type { JsonOptions } from '../../ai/pitchJson'
import { CleanPage } from '../types'
import type { ExtractCtx } from '../extract/prompt'
import { HIGHLIGHTS_SYSTEM, buildHighlightsUser } from './prompt'
import { HighlightsRaw } from './schema'

// One Sonnet call on the cleaned pages; validateHighlights decides what survives.
export async function extractHighlights(pages: CleanPage[], ctx: ExtractCtx, opts: JsonOptions = {}): Promise<HighlightsRaw> {
  const checked = pages.map(p => CleanPage.parse(p))
  return json('highlights', HIGHLIGHTS_SYSTEM, buildHighlightsUser(checked, ctx), HighlightsRaw, [], opts)
}

export { Highlights, HighlightsRaw } from './schema'
export { validateHighlights } from './validate'
