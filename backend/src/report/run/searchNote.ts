import type { TreatmentPlan } from '../collect/treatments'
import type { RunConfig } from './config'

// The page 13 note that says what the report searched for: the phrases that were searched (with their monthly volume when it was
// measured), the business type when the user typed it, and the phrases left out for having no volume. It is a caveat in meta.caveats, so
// the saved data and the PDF carry it with no extra step.

// The most a caveat may hold (types/meta.ts).
const MAX_CHARS = 320
const SHOWN = [6, 4, 3, 2, 1]

const unique = (items: string[]): string[] => [...new Set(items)]

function listOf(items: string[], shown: number): string {
  return items.length > shown ? `${items.slice(0, shown).join(', ')} and ${items.length - shown} more` : items.join(', ')
}

function phrasesOf(plan: TreatmentPlan): string[] {
  const seen = new Set<string>()
  return plan.pairs.flatMap(p => {
    if (seen.has(p.cityQuery)) return []
    seen.add(p.cityQuery)
    return [p.volume ? `${p.cityQuery} (${p.volume.toLocaleString('en-US')}/mo)` : p.cityQuery]
  })
}

// Shortens the lists until the sentence fits; a note that still does not fit is cut, never dropped.
export function searchNote(config: RunConfig, plan: TreatmentPlan): string | null {
  if (!plan.pairs.length) return null
  const phrases = phrasesOf(plan)
  const dead = unique(plan.dropped.map(d => d.query))
  const build = (shown: number): string => [
    ...(config.searchAs ? [`Business type searched as typed: "${config.searchAs}".`] : []),
    `Phrases searched: ${listOf(phrases, shown)}.`,
    ...(dead.length ? [`Left out, no search volume: ${listOf(dead, Math.min(shown, 3))}.`] : []),
  ].join(' ')
  for (const shown of SHOWN) {
    const note = build(shown)
    if (note.length <= MAX_CHARS) return note
  }
  return `${build(1).slice(0, MAX_CHARS - 3)}...`
}
