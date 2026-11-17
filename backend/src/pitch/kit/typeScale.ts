import type { Teardown } from '../types'

// Type, spacing and radius half of buildSystem. Values come from the teardown;
// the kit only snaps them to a clean grid and enforces the fixed limits.

export const MAX_SIZES = 7
export const MAX_PADDINGS = 3
export const MIN_SIZE = 12

// skill/references/modern-bar.md, "Type candidates (Google Fonts)".
export const SANS_CANDIDATES = ['Geist', 'Onest', 'Hanken Grotesk', 'Schibsted Grotesk', 'Familjen Grotesk', 'Albert Sans', 'Figtree', 'Instrument Sans', 'Bricolage Grotesque', 'Unbounded']
export const SERIF_CANDIDATES = ['Newsreader', 'Gloock', 'Young Serif', 'Literata']
export const BANNED_FONTS = ['inter', 'roboto', 'arial', 'system-ui', 'fraunces', 'instrument serif']

// Kit defaults when the reference's face is not a candidate (logged as C1 decision).
const DEFAULT_SANS = 'Hanken Grotesk'
const DEFAULT_SERIF = 'Newsreader'

export const isSerif = (family: string): boolean =>
  SERIF_CANDIDATES.some(c => c.toLowerCase() === family.toLowerCase()) || (/serif|garamond|didot|bodoni|georgia|times/i.test(family) && !/sans/i.test(family))

function toCandidate(family: string): string {
  const all = [...SANS_CANDIDATES, ...SERIF_CANDIDATES]
  const hit = all.find(c => c.toLowerCase() === family.trim().toLowerCase())
  if (hit) return hit
  return isSerif(family) ? DEFAULT_SERIF : DEFAULT_SANS
}

// Order convention: [display, body]. One entry means one family for both.
export function pickFamilies(families: string[]): string[] {
  return [...new Set(families.map(toCandidate))].slice(0, 2)
}

// 2px steps to 24, 4px to 64, 8px above.
export function snapSize(px: number): number {
  const step = px <= 24 ? 2 : px <= 64 ? 4 : 8
  return Math.round(px / step) * step
}

export const snap8 = (px: number): number => Math.max(8, Math.round(px / 8) * 8)

function bodySize(sizes: number[]): number {
  return snapSize([...sizes].sort((a, b) => Math.abs(a - 16) - Math.abs(b - 16))[0])
}

// Drops the step whose neighbour is closest (smallest ratio), never the
// smallest size, the body size or the display size.
function dropClosest(scale: number[], keep: Set<number>): number[] {
  let at = -1
  let bestRatio = Infinity
  for (let i = 1; i < scale.length; i++) {
    const ratio = scale[i] / scale[i - 1]
    const victim = keep.has(scale[i]) ? (keep.has(scale[i - 1]) ? -1 : i - 1) : i
    if (victim >= 0 && ratio < bestRatio - 1e-9) { bestRatio = ratio; at = victim }
  }
  return at < 0 ? scale.slice(0, -1) : scale.filter((_, i) => i !== at)
}

export function buildSizes(type: Teardown['type']): number[] {
  const body = bodySize(type.sizes)
  const display = snapSize(body * type.ratio)
  let scale = [...new Set([...type.sizes.map(snapSize), body, display])]
    .filter(s => s >= MIN_SIZE && s <= display)
    .sort((a, b) => a - b)
  const keep = new Set([scale[0], body, display])
  while (scale.length > MAX_SIZES) scale = dropClosest(scale, keep)
  return scale
}

// Largest padding first; the closest pair merges into its larger value.
// Two values get a third, tighter one for dense bands (--pad-3).
export function buildPaddings(paddings: number[]): number[] {
  let pads = [...new Set(paddings.map(snap8))].sort((a, b) => b - a)
  while (pads.length > MAX_PADDINGS) {
    const gaps = pads.slice(1).map((p, i) => pads[i] / p)
    const i = gaps.indexOf(Math.min(...gaps))
    pads = pads.filter((_, j) => j !== i + 1)
  }
  if (pads.length === 2) {
    const tight = tightPadding(pads[1])
    if (tight < pads[1]) pads = [...pads, tight]
  }
  return pads
}

// About 60% of the smallest reference padding, on the 8px grid, never below 8.
// The caller keeps only results below the smallest padding.
const TIGHT_RATIO = 0.6
export function tightPadding(smallest: number): number {
  return Math.max(8, snap8(smallest * TIGHT_RATIO))
}

// Pill radii stay 999; everything else snaps to 4px.
export function buildRadius(radius: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [role, r] of Object.entries(radius)) out[role] = r >= 999 ? 999 : Math.round(r / 4) * 4
  return out
}
