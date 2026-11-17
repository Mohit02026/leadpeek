import type { DesignSystem, Teardown } from '../types'
import { contrast, hexToLch, mix, pushContrast } from '../kit/color'

// Up to two flat colour fields ("bands") taken from the chosen references'
// palettes, for section grounds the reference uses (a yellow hero field, a
// deeper stone band). The DesignSystem has no band role, so these tokens sit
// beside it: light value straight from the reference, dark value a mix into the
// dark ground, text on each picked for WCAG AA.

export interface Band { hex: string; role: string; refId: string; onLight: string; darkMix: number }

const BAND_ROLE = /band|field|panel/i
const MIN_SHARE = 0.03
const BODY = 4.5

function distance(a: string, b: string): number {
  const x = hexToLch(a), y = hexToLch(b)
  const ax = x.c * Math.cos((x.h * Math.PI) / 180), ay = x.c * Math.sin((x.h * Math.PI) / 180)
  const bx = y.c * Math.cos((y.h * Math.PI) / 180), by = y.c * Math.sin((y.h * Math.PI) / 180)
  return Math.hypot(x.l - y.l, ax - bx, ay - by)
}

interface Candidate { hex: string; role: string; share: number; refId: string }

function candidates(refs: Teardown[]): Candidate[] {
  const all = refs.flatMap(t => t.palette.map(p => ({ hex: p.hex.toUpperCase(), role: p.role, share: p.share, refId: t.id })))
  return all.filter(c => c.share >= MIN_SHARE)
    .sort((a, b) => Number(BAND_ROLE.test(b.role)) - Number(BAND_ROLE.test(a.role)) || b.share - a.share)
}

// Strongest mix of the band into the dark ground that still reads with dark text.
function darkMix(hex: string, dark: DesignSystem['dark']): number {
  for (let t = 0.2; t >= 0.06; t -= 0.02) {
    if (contrast(dark.text, mix(hex, dark.bg, t)) >= BODY) return Math.round(t * 100)
  }
  return 6
}

function onText(hex: string, light: DesignSystem['light']): string {
  const best = [light.text, light.bg].sort((a, b) => contrast(b, hex) - contrast(a, hex))[0]
  return contrast(best, hex) >= BODY ? best : pushContrast(light.text, hex, BODY)
}

export function pickBands(refs: Teardown[], sys: DesignSystem): Band[] {
  const taken = [sys.light.bg, sys.light.surface]
  const out: Band[] = []
  for (const c of candidates(refs)) {
    if (out.length === 2) break
    if (taken.some(t => distance(t, c.hex) < 0.03)) continue
    taken.push(c.hex)
    out.push({ hex: c.hex, role: c.role, refId: c.refId, onLight: onText(c.hex, sys.light), darkMix: darkMix(c.hex, sys.dark) })
  }
  return out
}

export function bandVars(bands: Band[], scheme: 'light' | 'dark', sys: DesignSystem): string[] {
  return bands.flatMap((b, i) => scheme === 'light'
    ? [`--band-${i + 1}: ${b.hex}`, `--on-band-${i + 1}: ${b.onLight}`]
    : [`--band-${i + 1}: color-mix(in srgb, ${b.hex} ${b.darkMix}%, ${sys.dark.bg})`, `--on-band-${i + 1}: var(--text)`])
}
