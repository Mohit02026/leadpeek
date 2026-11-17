import type { Facts } from '../types'
import { legacyStage, loadHtml } from './legacyStage'
import { hardFactsStage } from '../hardFacts'
import { runExtract, toStageOutput } from '../extract/goldenStage'
import type { Fixture, StageOutput } from './types'

// The stage registry. A stage reads one fixture (saved pages only, never the
// network) and returns the normalised StageOutput the grader scores.
//
// To add a stage, add one line to STAGES, for example
//   { name: 'extract', run: fx => extractStage(fx) }
// A stage that already produces Facts can wrap its result in fromFacts().

export interface Stage { name: string; run: (fx: Fixture) => Promise<StageOutput> }

export const STAGES: Stage[] = [
  { name: 'legacy', run: legacyStage },
  { name: 'hardfacts', run: hardFactsStage },
  { name: 'extract', run: fx => runExtract(fx, loadHtml(fx)).then(r => toStageOutput(r.kept)) },
]

export function fromFacts(f: Facts): StageOutput {
  return {
    name: f.business.name.value,
    phones: [f.phone, ...f.otherPhones].filter((p): p is NonNullable<typeof p> => !!p).map(p => p.value),
    address: f.address ? [f.address.value.line, f.address.value.city, [f.address.value.region, f.address.value.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ') : null,
    hours: f.hours.map(h => h.value),
    services: f.services.map(s => s.value.name),
    reviews: f.reviews.map(r => ({ author: r.value.author, text: r.value.text })),
    areas: f.areas.map(a => a.value),
    photos: [f.photos.hero, ...f.photos.supporting].filter((p): p is NonNullable<typeof p> => !!p).map(p => ({ url: p.url, width: p.width, height: p.height })),
  }
}
