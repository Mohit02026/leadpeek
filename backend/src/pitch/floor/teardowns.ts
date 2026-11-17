import { buildSystem } from '../kit/buildSystem'
import { DesignSystem, Teardown } from '../types'
import type { Tier } from '../types'
import sweetgreenJson from '../references/sweetgreen.json'
import rewiringJson from '../references/rewiring-america.json'
import mymindJson from '../references/mymind.json'

// Card C6: one fixed, neutral reference per tier, so the floor look is stable
// between runs. Each reference comes from the library; three numbers are
// overridden and logged (log.md, C6):
//  - type.ratio: the rubric needs a hero at least 5x the body size, and the
//    teardowns' own ratios give 4.4 to 4.5 for A and a huge 7 for C;
//  - sectionPadding: library values of 160 to 200px make a long plain page;
//  - grid.margin: one 40px text edge on every tier.
// Photo-led (A): sweetgreen, warm cream and deep green, photo hero.
// Type-led (B): rewiring-america, bold type, honest and direct, suits trades.
// Minimal (C): mymind, calm and quiet, with a serif display face.

interface TierSpec {
  base: unknown
  accent: string
  ratio: number
  padding: number[]
  families?: string[]
  headWeight: number
}

const SPEC: Record<Tier, TierSpec> = {
  A: { base: sweetgreenJson, accent: '#2F6B4F', ratio: 5.2, padding: [112, 72], headWeight: 700 },
  B: { base: rewiringJson, accent: '#B4531C', ratio: 5.63, padding: [120, 80], headWeight: 700 },
  C: { base: mymindJson, accent: '#2E6F73', ratio: 5.5, padding: [104, 64], families: ['Newsreader', 'Hanken Grotesk'], headWeight: 400 },
}

const MARGIN = 40

export function floorTeardown(tier: Tier): Teardown {
  const spec = SPEC[tier]
  const base = Teardown.parse(spec.base)
  return Teardown.parse({
    ...base,
    type: { ...base.type, ratio: spec.ratio, families: spec.families ?? base.type.families },
    sectionPadding: spec.padding,
    grid: { ...base.grid, margin: MARGIN },
  })
}

const cache = new Map<Tier, DesignSystem>()

// Pure and deterministic: the same tier always returns the same system.
export function floorSystem(tier: Tier): DesignSystem {
  const hit = cache.get(tier)
  if (hit) return hit
  const sys = buildSystem(floorTeardown(tier), { accent: SPEC[tier].accent, name: `floor-${tier}` })
  cache.set(tier, sys)
  return sys
}

export const headWeight = (tier: Tier): number => SPEC[tier].headWeight
