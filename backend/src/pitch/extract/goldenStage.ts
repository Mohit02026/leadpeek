import { cleanHtml } from '../fetchSite'
import { extractFacts } from '../extract'
import type { ExtractCtx } from '../extract'
import { validateExtraction } from '../validateExtraction'
import type { CleanPage, Extraction, TrailEntry } from '../types'
import type { ExtractAnswer } from './answer'
import type { Fixture, StageOutput } from '../golden/types'

// Golden-set adapter for B2: saved pages -> cleanHtml -> extractFacts (replay
// cache, offline) -> validateExtraction -> the grader's fields.

// Trade and city per golden host, from the sample table in sample-report.md
// (Juan & Only and Dwayne Morris from log.md). Not truth: only prompt context.
const CONTEXT: Record<string, { trade: string; city: string }> = {
  'columbuspregnancymassage.com': { trade: 'Massage Therapist', city: 'Columbus, OH' },
  'www.conwayelectric.com': { trade: 'Electrician', city: 'Albuquerque, NM' },
  'www.trianglecrc.com': { trade: 'Chiropractor', city: 'Raleigh, NC' },
  'www.lessencedayspa.com': { trade: 'Spa', city: 'Reno, NV' },
  'www.americanplumbingla.com': { trade: 'Plumber', city: 'Baton Rouge, LA' },
  'www.stephen.photography': { trade: 'Photographer', city: 'Richmond, VA' },
  'crystalclearpainting.com': { trade: 'Painter', city: 'Salt Lake City, UT' },
  'www.circleofeventsfresno.com': { trade: 'Event Planner', city: 'Fresno, CA' },
  'juanandonlyplumber.com': { trade: 'Plumber', city: 'Round Rock, TX' },
  'www.dwaynemorrisphotography.com': { trade: 'Photographer', city: 'Richmond, VA' },
}

export function fixturePages(fx: Fixture, html: Array<{ url: string; html: string }>): CleanPage[] {
  return html.map((h, i) => cleanHtml(h.html, h.url, fx.pages[i]?.status ?? null))
}

export const fixtureCtx = (fx: Fixture): ExtractCtx => ({ name: fx.label, ...(CONTEXT[fx.host] ?? { trade: 'Local business', city: 'unknown' }) })

export interface ExtractRun { pages: CleanPage[]; raw: ExtractAnswer; kept: Extraction; trail: TrailEntry[] }

export async function runExtract(fx: Fixture, html: Array<{ url: string; html: string }>): Promise<ExtractRun> {
  const pages = fixturePages(fx, html)
  const ctx = fixtureCtx(fx)
  const raw = await extractFacts(pages, ctx)
  const { extraction, trail } = validateExtraction(raw, pages, { business: ctx.name, at: 'golden', city: ctx.city })
  return { pages, raw, kept: extraction, trail }
}

export function toStageOutput(e: Extraction): StageOutput {
  return {
    name: null, phones: [], address: null, photos: [],
    hours: e.hours.map(h => h.value),
    services: e.services.map(s => s.value.name),
    reviews: e.reviews.map(r => ({ author: r.value.author, text: r.value.text })),
    areas: e.areas.map(a => a.value),
  }
}
