import type { DesignSystem, Teardown } from '../types'
import { best, contrast, hexToLch, lchToHex, mix, pushContrast, retint } from './color'

// Palette half of buildSystem. The reference sets lightness, chroma and
// proportions of each role; the client's brand sets the hue of the chromatic
// roles and is used as-is only for the small accent role.

export type Scheme = DesignSystem['light']
export interface Brand { accent: string; heroPhotoHex?: string; name: string }

// Tokens the CSS needs beyond the seven Scheme roles. Always derived from a
// Scheme, so they never drift from it.
export interface Extras { accentText: string; onSurface: string; onSurfaceMuted: string }

// Contrast floors (WCAG AA): body text 4.5, large text and UI 3.
export const BODY = 4.5
export const UI = 3

// Dark ground: the brand hue at a fixed deep lightness and low chroma (kit rule).
const DARK_GROUND = { l: 0.18, c: 0.025 }

type Swatch = Teardown['palette'][number]

function role(palette: Swatch[], name: string): string | undefined {
  return palette.find(p => p.role.toLowerCase() === name)?.hex.toUpperCase()
}

function ground(palette: Swatch[]): string {
  const byShare = [...palette].sort((a, b) => b.share - a.share)
  return role(palette, 'ground') ?? byShare[0].hex.toUpperCase()
}

function ink(palette: Swatch[]): string {
  const byLightness = [...palette].sort((a, b) => hexToLch(a.hex).l - hexToLch(b.hex).l)
  return role(palette, 'ink') ?? byLightness[0].hex.toUpperCase()
}

// Accent: the brand colour, nudged only as far as contrast requires.
function fitAccent(brand: string, bg: string, on: string[]): { accent: string; onAccent: string } {
  let accent = pushContrast(brand.toUpperCase(), bg, UI)
  const onAccent = best(on, accent)
  if (contrast(onAccent, accent) >= BODY) return { accent, onAccent }
  // A mid-tone brand colour (a tan, a sage) cannot hold 4.5 against a grey text colour and 3 against the ground at once;
  // pure black or white as the label colour keeps the brand colour as it is.
  const plain = best(['#000000', '#FFFFFF'], accent)
  if (contrast(plain, accent) >= BODY) return { accent, onAccent: plain }
  accent = pushContrast(accent, onAccent, BODY)
  return { accent, onAccent }
}

export function lightScheme(t: Teardown, brand: Brand): Scheme {
  const hue = hexToLch(brand.accent).h
  const refGround = ground(t.palette)
  const bg = brand.heroPhotoHex ? retint(refGround, hexToLch(brand.heroPhotoHex).h) : refGround
  const text = pushContrast(retint(ink(t.palette), hue), bg, BODY)
  const refMuted = role(t.palette, 'muted') ?? mix(ink(t.palette), refGround, 0.65)
  const muted = pushContrast(retint(refMuted, hue), bg, BODY)
  const { accent, onAccent } = fitAccent(brand.accent, bg, [bg, text])
  const surface = retint(role(t.palette, 'band') ?? ink(t.palette), hue)
  const border = mix(text, bg, 0.15)
  return { bg, surface, text, muted, accent, onAccent, border }
}

export function darkScheme(light: Scheme, brand: Brand): Scheme {
  const hue = hexToLch(brand.accent).h
  const bg = lchToHex({ ...DARK_GROUND, h: hue })
  const text = pushContrast(light.bg, bg, BODY)
  const muted = pushContrast(lchToHex({ ...hexToLch(light.muted), l: 0.75 }), bg, BODY)
  const { accent, onAccent } = fitAccent(brand.accent, bg, [text, bg])
  const surface = lchToHex({ l: DARK_GROUND.l + 0.05, c: DARK_GROUND.c + 0.01, h: hue })
  const border = mix(text, bg, 0.15)
  return { bg, surface, text, muted, accent, onAccent, border }
}

export function extras(s: Scheme): Extras {
  const accentText = pushContrast(s.accent, s.bg, BODY)
  const onSurface = best([s.bg, s.text], s.surface)
  // Reuse muted when it already reads on the band: fewer colours in the system.
  const onSurfaceMuted = contrast(s.muted, s.surface) >= BODY ? s.muted : pushContrast(mix(onSurface, s.surface, 0.75), s.surface, BODY)
  return { accentText, onSurface, onSurfaceMuted }
}

// Every text/background pair the tokens allow, with its floor.
export function pairs(s: Scheme): Array<{ pair: string; fg: string; bg: string; min: number }> {
  const x = extras(s)
  return [
    { pair: 'text/bg', fg: s.text, bg: s.bg, min: BODY },
    { pair: 'muted/bg', fg: s.muted, bg: s.bg, min: BODY },
    { pair: 'accentText/bg', fg: x.accentText, bg: s.bg, min: BODY },
    { pair: 'accent/bg (UI)', fg: s.accent, bg: s.bg, min: UI },
    { pair: 'onAccent/accent', fg: s.onAccent, bg: s.accent, min: BODY },
    { pair: 'onSurface/surface', fg: x.onSurface, bg: s.surface, min: BODY },
    { pair: 'onSurfaceMuted/surface', fg: x.onSurfaceMuted, bg: s.surface, min: BODY },
  ]
}

export function contrastTable(light: Scheme, dark: Scheme): DesignSystem['contrast'] {
  const rows = (name: string, s: Scheme) => pairs(s).map(p => ({ pair: `${name} ${p.pair}`, ratio: contrast(p.fg, p.bg) }))
  return [...rows('light', light), ...rows('dark', dark)]
}

export function contrastFailures(light: Scheme, dark: Scheme): string[] {
  const check = (name: string, s: Scheme) =>
    pairs(s).filter(p => contrast(p.fg, p.bg) < p.min).map(p => `${name} ${p.pair} ${contrast(p.fg, p.bg)} < ${p.min}`)
  return [...check('light', light), ...check('dark', dark)]
}
