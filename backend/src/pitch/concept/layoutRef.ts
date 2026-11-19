import type { BrandAnchors } from '../brand/anchors'
import { sectorOfTrade } from '../autoRefs/trades'
import { loadReferences, originOf, outsideTrade } from '../director/library'
import type { Teardown } from '../types'

// Point 4 of the designer's second skill: ONE real site is chosen for layout only. Its structure, hero composition, photo
// placement and rhythm go to the concept; its colours, fonts, sizes, spacing and radii never do (those stay the client's).
// The pick is code: a reference from outside the client's trade (an in-trade page tends to be the same template), one that
// suits whether the client has a hero photo, not the generic split-hero skeleton, with the closest mood to the client's tone.

const TONE_TO_MOOD: Record<string, string> = { friendly: 'warm', results: 'honest', clinical: 'clinical', premium: 'luxurious', modern: 'minimal', trusted: 'honest', family: 'warm', luxury: 'luxurious', calm: 'calm' }

// A reference from the client's own kind of business is the template the client's rivals already use.
const SAME_KIND: Record<string, RegExp> = { wellness: /wellness|clinic|spa|skin|beauty|health|salon/i, clinical: /clinic|health|medical|dental|care/i, fitness: /fitness|gym|sport|wellness/i, 'home-trades': /home|energy|paint|electric|plumb|construction/i }

function moodScore(t: Teardown, anchors: BrandAnchors): number {
  const want = new Set(anchors.tone.flatMap(w => [w.toLowerCase(), TONE_TO_MOOD[w.toLowerCase()]].filter((x): x is string => !!x)))
  return t.moods.filter(m => want.has(m)).length
}

export function pickLayoutReference(trade: string, anchors: BrandAnchors, hasHeroPhoto: boolean, refs: Teardown[] = loadReferences()): Teardown {
  const usable = refs.filter(t => !t.usesDefaultSkeleton && t.needsPhotos === hasHeroPhoto)
  const kind = SAME_KIND[sectorOfTrade(trade)]
  const far = usable.filter(t => outsideTrade(t, trade) && !(kind && kind.test(originOf(t))))
  const pool = [far, usable.filter(t => outsideTrade(t, trade)), usable, refs].find(p => p.length > 0) ?? refs
  return [...pool].sort((a, b) => moodScore(b, anchors) - moodScore(a, anchors) || a.id.localeCompare(b.id))[0]
}

const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

export function layoutBlock(t: Teardown): string {
  const lines = [
    `One real site, chosen for LAYOUT ONLY: ${t.name} (${t.url}). Take its structure, composition and rhythm. Ignore its colours, fonts, sizes, spacing values and radii: those stay the client's.`,
    `grid: ${t.grid.columns} columns, content up to ${t.grid.maxWidth}px, gutter ${t.grid.gutter}px`,
    `hero composition: ${t.hero.pattern}. ${cut(t.hero.notes, 600)}`,
    `photo placement: ${cut(t.photography, 500)}`,
    `section rhythm: ${cut(t.rhythm, 500)}`,
    `signature interaction: ${cut(t.signatureInteraction, 300)}`,
    `why the layout feels expensive: ${cut(t.whyExpensive, 400)}`,
  ]
  return `<layout_reference>\n${lines.join('\n')}\n</layout_reference>`
}
