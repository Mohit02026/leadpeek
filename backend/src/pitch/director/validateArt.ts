import type { DesignBrief, Facts, Teardown } from '../types'
import type { LedgerRow } from '../../lib/seoFacts'
import { best, contrast, hexToLch } from '../kit/color'
import { archetypeById, archetypeIdOf, infeasible, recentArchetypes } from './archetypes'
import { bodySections, layoutProblems, layoutSignature, signatureDistance } from './layouts'

// Art-direction checks (round b): hero archetype, per-section layout, rhythm,
// accent colour and difference from recent briefs of the same trade.

export interface ArtContext {
  facts: Facts
  ledger: LedgerRow[]
  library: Teardown[]
  recent: DesignBrief[]
  offeredArchetypes?: string[]
  siteColors?: string[]
}

type ArtCheck = (b: DesignBrief, c: ArtContext) => string[]

export const MIN_SIGNATURE_DISTANCE = 0.5
const UI = 3
const BODY = 4.5
export const ON_ACCENT = ['#FFFFFF', '#111111']

const checkArchetype: ArtCheck = (b, c) => {
  if (!b.heroArchetype) return ['heroArchetype is missing; pick one from the archetype list as "id: adaptation"']
  const id = archetypeIdOf(b.heroArchetype)
  const a = archetypeById(id)
  if (!a) return [`hero archetype "${id}" is not in the archetype list`]
  const out: string[] = []
  if (c.offeredArchetypes && !c.offeredArchetypes.includes(id)) out.push(`hero archetype "${id}" was not offered for this client (offered: ${c.offeredArchetypes.join(', ')})`)
  const why = infeasible(a, c.facts)
  if (why) out.push(`hero archetype "${id}" is not feasible: ${why}`)
  if (recentArchetypes(c.recent).has(id)) out.push(`hero archetype "${id}" was used by a recent brief of this trade; pick another`)
  if (b.heroArchetype.slice(id.length + 1).trim().length < 30) out.push('heroArchetype needs 1-2 sentences after the id saying how it is adapted to this client')
  return out
}

const sentences = (s: string): number => s.split(/[.;]+/).map(x => x.trim()).filter(x => x.length > 15).length

const checkRhythm: ArtCheck = (b) => {
  if (!b.rhythm || !b.rhythm.trim()) return ['rhythm is missing; say how grounds, bands, surfaces, density and full-bleed versus contained alternate']
  const need = Math.max(1, Math.ceil(bodySections(b).length / 4))
  return sentences(b.rhythm) >= need ? [] : [`rhythm needs one concrete sentence per 3-4 sections (${need} for ${bodySections(b).length} body sections)`]
}

const groundOf = (t: Teardown | undefined): string | null =>
  t ? [...t.palette].sort((x, y) => y.share - x.share)[0]?.hex ?? null : null

// Same hue family as a source colour; lightness may move (the kit pushes it for contrast).
export function nearColour(a: string, src: string): boolean {
  const x = hexToLch(a), y = hexToLch(src)
  if (x.c < 0.04 && y.c < 0.04) return Math.abs(x.l - y.l) < 0.25
  if (x.c < 0.04 || y.c < 0.04) return false
  const dh = Math.abs(x.h - y.h) % 360
  return Math.min(dh, 360 - dh) <= 20 && Math.abs(x.c - y.c) <= 0.08
}

export type AccentSource = 'hero-photo' | 'references' | 'client-site'

// Which allowed sources contain a colour near the accent.
export function accentSources(hex: string, b: DesignBrief, c: ArtContext): AccentSource[] {
  const refs = b.references.flatMap(r => c.library.find(t => t.id === r.id)?.palette.map(p => p.hex) ?? [])
  const pools: Array<[AccentSource, string[]]> = [['hero-photo', c.facts.photos.hero?.colors ?? []], ['references', refs], ['client-site', c.siteColors ?? []]]
  return pools.filter(([, list]) => list.some(s => nearColour(hex, s))).map(([k]) => k)
}

const checkAccent: ArtCheck = (b, c) => {
  if (!b.accentHex) return ['accentHex is missing; give the single accent as #RRGGBB']
  const out: string[] = []
  if (accentSources(b.accentHex, b, c).length === 0) out.push(`accent ${b.accentHex} is not near any hero-photo colour, reference palette colour or given client-site colour; derive it from one of them`)
  const on = best(ON_ACCENT, b.accentHex)
  if (contrast(on, b.accentHex) < BODY) out.push(`accent ${b.accentHex}: best label colour ${on} reaches ${contrast(on, b.accentHex)}:1, needs ${BODY}:1`)
  const ground = groundOf(c.library.find(t => t.id === b.references[0]?.id))
  if (ground && contrast(b.accentHex, ground) < UI) out.push(`accent ${b.accentHex} on the primary reference ground ${ground} is ${contrast(b.accentHex, ground)}:1, needs ${UI}:1 for links and buttons`)
  return out
}

const checkHistory: ArtCheck = (b, c) => {
  const mine = layoutSignature(b)
  return c.recent.flatMap((r, i) => {
    const d = signatureDistance(mine, layoutSignature(r))
    return d < MIN_SIGNATURE_DISTANCE ? [`section layouts match recent brief ${i + 1} of this trade at ${Math.round((1 - d) * 100)}% of positions; change at least half of them`] : []
  })
}

const checkLayouts: ArtCheck = (b) => layoutProblems(b)

const ART_CHECKS: readonly ArtCheck[] = [checkArchetype, checkLayouts, checkRhythm, checkAccent, checkHistory]

export function validateArt(b: DesignBrief, c: ArtContext): string[] {
  return ART_CHECKS.flatMap(check => check(b, c))
}
