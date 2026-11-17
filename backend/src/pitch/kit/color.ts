// Colour maths for the design kit: hex <-> OKLCH, WCAG contrast, mixing and
// lightness pushes. Pure functions, no dependencies.

export type Rgb = [number, number, number]
export interface Lch { l: number; c: number; h: number }

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

export function hexToRgb(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) throw new Error(`not a 6-digit hex colour: ${hex}`)
  const n = parseInt(m[1], 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

export function rgbToHex(rgb: Rgb): string {
  return '#' + rgb.map(v => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
}

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

// WCAG 2 relative luminance; the 0.03928 knee matches the render eval.
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100
}

export function hexToLch(hex: string): Lch {
  const [r, g, b] = hexToRgb(hex).map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const h = (Math.atan2(B, A) * 180) / Math.PI
  return { l: L, c: Math.hypot(A, B), h: h < 0 ? h + 360 : h }
}

function lchToLinear({ l: L, c, h }: Lch): Rgb {
  const A = c * Math.cos((h * Math.PI) / 180)
  const B = c * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

const inGamut = (rgb: Rgb): boolean => rgb.every(v => v >= -1e-4 && v <= 1 + 1e-4)

// Out-of-gamut colours keep lightness and hue and lose chroma (binary search).
export function lchToHex(lch: Lch): string {
  const l = clamp01(lch.l)
  if (inGamut(lchToLinear({ ...lch, l }))) return rgbToHex(lchToLinear({ ...lch, l }).map(toGamma) as Rgb)
  let lo = 0
  let hi = lch.c
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (inGamut(lchToLinear({ l, c: mid, h: lch.h }))) lo = mid
    else hi = mid
  }
  return rgbToHex(lchToLinear({ l, c: lo, h: lch.h }).map(toGamma) as Rgb)
}

// Plain sRGB mix, the same as CSS color-mix(in srgb, a t, b).
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a)
  const y = hexToRgb(b)
  return rgbToHex([0, 1, 2].map(i => x[i] * t + y[i] * (1 - t)) as Rgb)
}

// Moves a colour's OKLCH lightness away from `against` in 0.01 steps until the
// contrast reaches `min`, keeping hue and chroma. Returns the input if it passes.
export function pushContrast(color: string, against: string, min: number): string {
  if (contrast(color, against) >= min) return color
  const start = hexToLch(color)
  const dir = hexToLch(against).l > start.l ? -1 : 1
  let out = color
  for (let l = start.l; l >= 0 && l <= 1; l += dir * 0.01) {
    out = lchToHex({ ...start, l })
    if (contrast(out, against) >= min) return out
  }
  return dir < 0 ? '#000000' : '#FFFFFF'
}

// Keeps lightness and chroma of a reference colour, takes another hue.
export function retint(hex: string, hue: number): string {
  return lchToHex({ ...hexToLch(hex), h: hue })
}

export function best(candidates: string[], against: string): string {
  return [...candidates].sort((a, b) => contrast(b, against) - contrast(a, against))[0]
}
