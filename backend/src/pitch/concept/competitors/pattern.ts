import { heroClass } from '../../autoRefs/derive'
import type { HeroClass } from '../../autoRefs/derive'
import type { Measure } from '../../autoRefs/measureTypes'
import { photoCoverage } from '../../autoRefs/pixels'
import { deriveAnchors } from '../../brand/anchors'
import type { Rival } from './pick'

// A rival's homepage reduced to what a designer would compare: ground, accent, type character, hero composition and
// how photographic the first screen is. Measured by code from one capture; no model has looked at it.

export const DIMENSIONS = ['colour', 'typography', 'imagery', 'layout'] as const
export type Dimension = (typeof DIMENSIONS)[number]

export interface RivalPattern extends Rival {
  ground: 'light' | 'dark'
  groundHex: string
  accentHex: string | null
  displayFamily: string | null
  serifDisplay: boolean
  hero: HeroClass
  photoTreatment: 'photo-led' | 'mixed' | 'type-led'
  summary: string
}

export function patternOf(rival: Rival, measure: Measure, png: Buffer | null): RivalPattern {
  const a = deriveAnchors({ host: rival.domain, measure, png, html: '', text: '', name: rival.name, base: rival.url })
  const hero = heroClass(measure, png ? photoCoverage(png) : undefined)
  const summary = [
    `${a.ground} ground (${a.groundHex})`,
    a.accentHex ? `accent ${a.accentHex}` : 'no accent colour (monochrome)',
    `${a.serifDisplay ? 'serif' : 'sans'} display type${a.displayFamily ? ` (${a.displayFamily})` : ''}`,
    `${a.photoTreatment} first screen, ${hero} hero`,
  ].join('; ')
  return { ...rival, ground: a.ground, groundHex: a.groundHex, accentHex: a.accentHex, displayFamily: a.displayFamily, serifDisplay: a.serifDisplay, hero, photoTreatment: a.photoTreatment, summary }
}

// The four dimensions the Brand Bible agent compares: colour, typography, imagery style, layout approach.
// Returns the dimensions in which a concept's plan already differs from this rival, by the measured facts it can check.
export function measuredDifferences(p: RivalPattern, plan: { ground: 'light' | 'dark'; typeCharacter: 'serif' | 'sans' }): Dimension[] {
  const out: Dimension[] = []
  if (p.ground !== plan.ground) out.push('colour')
  if (p.serifDisplay !== (plan.typeCharacter === 'serif')) out.push('typography')
  return out
}
