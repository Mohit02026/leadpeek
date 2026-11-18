import type { Facts, Teardown, Tier } from '../types'
import { bySeed } from '../director/seed'
import { lightness } from './derive'
import { GENERAL, moodsOfTrade, sectorOfTrade, sectorOfText } from './trades'

// Automatic reference selection: no model, no human. Hard filters first, then a weighted score
// whose every component is recorded, then three picks that must differ in structure and include
// at least one reference from outside the client's sector. References supply structure and
// rhythm vocabulary; the concept still comes from the client's facts and photos.

export interface ClientProfile { trade: string; sector: string; tier: Tier; hasHeroPhoto: boolean; photoCount: number; groundLightness: number | null; seed: string }
export interface Scored { ref: Teardown; score: number; parts: Record<string, number>; hero: string }
export interface AutoPick { picked: Scored[]; dropped: Array<{ id: string; reason: string }>; ranked: Scored[] }

export function profileOf(facts: Facts, tier: Tier, seed: string): ClientProfile {
  const colors = facts.photos.hero?.colors ?? []
  const avg = colors.length ? colors.reduce((s, c) => s + lightness(c), 0) / colors.length : null
  return {
    trade: facts.business.trade, sector: sectorOfTrade(facts.business.trade), tier, seed,
    hasHeroPhoto: facts.photos.hero !== null, photoCount: (facts.photos.hero ? 1 : 0) + facts.photos.supporting.length, groundLightness: avg,
  }
}

export function heroOf(pattern: string): string {
  if (/full-bleed|edge-to-edge/i.test(pattern)) return 'full-bleed'
  if (/split/i.test(pattern)) return 'split'
  if (/inset|framed|panel|cover/i.test(pattern)) return 'inset'
  return 'type'
}

const originSector = (t: Teardown): string => {
  const o = t.trades.find(x => x.startsWith('origin:'))?.slice(7) ?? ''
  return t.source === 'auto' ? o : sectorOfText(o.replace(/-/g, ' '))
}
export const isOutside = (t: Teardown, p: ClientProfile): boolean => originSector(t) !== p.sector || p.sector === GENERAL

const groundOf = (t: Teardown): number => lightness(t.palette[0]?.hex ?? '#ffffff')
const SERIF = /serif|garamond|georgia|playfair|times|lyon|cormorant|didot|bodoni|caslon|baskerville|canela|tiempos|display/i

export function dropReason(t: Teardown, p: ClientProfile, recent: ReadonlySet<string>): string | null {
  if (t.usesDefaultSkeleton) return 'uses the default skeleton'
  if (t.needsPhotos && !p.hasHeroPhoto) return 'needs photos and the client has no hero photo'
  if (t.needsPhotos && p.photoCount < 2 && t.hero.pattern.includes('photo') && heroOf(t.hero.pattern) === 'full-bleed' && p.tier === 'C') return 'photo-led hero for a tier C client'
  if (recent.has(t.id)) return 'used by one of the client trade\'s recent briefs'
  return null
}

export function scoreOf(t: Teardown, p: ClientProfile): Scored {
  const tagged = t.trades.filter(x => !x.startsWith('origin:')).includes(p.trade)
  const mine = moodsOfTrade(p.trade)
  const parts: Record<string, number> = {
    trade: tagged || originSector(t) === p.sector ? 40 : 0,
    sectorOrigin: originSector(t) === p.sector ? 10 : 0,
    mood: Math.min(3, t.moods.filter(m => mine.includes(m)).length) * 6,
    photos: p.hasHeroPhoto === t.needsPhotos ? 8 : 0,
    ground: p.groundLightness !== null && Math.abs(groundOf(t) - p.groundLightness) < 0.35 ? 6 : 0,
    prior: t.prior ?? (t.source === 'auto' ? 5 : 12),
  }
  return { ref: t, parts, score: Object.values(parts).reduce((a, b) => a + b, 0), hero: heroOf(t.hero.pattern) }
}

function distance(a: Teardown, b: Teardown): number {
  const bucket = (n: number): number => (n <= 3 ? 0 : n <= 6 ? 1 : 2)
  const serif = (t: Teardown): boolean => t.type.families.some(f => SERIF.test(f))
  return Number(heroOf(a.hero.pattern) !== heroOf(b.hero.pattern)) + Number(groundOf(a) < 0.35 !== groundOf(b) < 0.35) +
    Number(serif(a) !== serif(b)) + Number(bucket(a.grid.columns) !== bucket(b.grid.columns))
}

// Maximal marginal relevance: each further pick is the best score minus a penalty for being
// structurally close to what is already picked (up to SIMILAR points for an identical structure).
// A strong, slightly similar reference beats a weak, very different one; the third pick must come
// from outside the client's sector when the first two did not.
const SIMILAR = 15
const DIMENSIONS = 4

function adjusted(s: Scored, picked: Scored[]): number {
  const closest = Math.min(...picked.map(x => distance(x.ref, s.ref)))
  return s.score - SIMILAR * (1 - closest / DIMENSIONS)
}

function best(from: Scored[], picked: Scored[]): Scored | undefined {
  return [...from].sort((x, y) => adjusted(y, picked) - adjusted(x, picked))[0]
}

function pickThree(ranked: Scored[], p: ClientProfile): Scored[] {
  const first = ranked[0]
  if (!first) return []
  const picked = [first]
  let left = ranked.filter(s => s !== first)
  for (let n = 1; n < 3 && left.length > 0; n++) {
    const mustBeOutside = n === 2 && !picked.some(s => isOutside(s.ref, p)) && left.some(s => isOutside(s.ref, p))
    const next = best(mustBeOutside ? left.filter(s => isOutside(s.ref, p)) : left, picked)
    if (!next) break
    picked.push(next)
    left = left.filter(s => s !== next)
  }
  return picked
}

export function autoSelect(library: Teardown[], p: ClientProfile, recent: ReadonlySet<string> = new Set()): AutoPick {
  const dropped: AutoPick['dropped'] = []
  const pool: Teardown[] = []
  for (const t of library) {
    const why = dropReason(t, p, recent)
    if (why) dropped.push({ id: t.id, reason: why })
    else pool.push(t)
  }
  const tie = bySeed(p.seed)
  const ranked = pool.map(t => scoreOf(t, p)).sort((a, b) => b.score - a.score || tie(a.ref.id, b.ref.id))
  const picked = pickThree(ranked, p)
  for (const s of ranked) if (!picked.includes(s)) dropped.push({ id: s.ref.id, reason: 'ranked below the picks' })
  return { picked, dropped, ranked }
}
