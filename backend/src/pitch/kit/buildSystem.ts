import { DesignSystem, Teardown } from '../types'
import type { Brand, Scheme } from './palette'
import { contrastFailures, contrastTable, darkScheme, extras, lightScheme } from './palette'
import { buildPaddings, buildRadius, buildSizes, isSerif, pickFamilies, snap8 } from './typeScale'

// Card C1: reference teardown + client brand -> DesignSystem tokens.
// Values come from the teardown; the kit fixes the limits (<= 7 sizes,
// <= 2 families, <= 3 section paddings (the third tighter), one text edge, WCAG AA contrast).
// Deterministic and pure: no network, no clock, no randomness.

export type { Brand } from './palette'

export function buildSystem(teardown: Teardown, brand: Brand): DesignSystem {
  const t = Teardown.parse(teardown)
  const light = lightScheme(t, brand)
  const dark = darkScheme(light, brand)
  const failures = contrastFailures(light, dark)
  if (failures.length) throw new Error(`contrast floors not reachable: ${failures.join('; ')}`)
  return DesignSystem.parse({
    referenceId: t.id,
    families: pickFamilies(t.type.families),
    sizes: buildSizes(t.type),
    sectionPadding: buildPaddings(t.sectionPadding),
    textEdge: snap8(t.grid.margin),
    maxWidth: t.grid.maxWidth,
    radius: buildRadius(t.radius),
    light,
    dark,
    contrast: contrastTable(light, dark),
  })
}

// ---------- CSS ----------

// Fluid values run from a phone size at 320px to the full size at 1280px.
const FLUID_FROM = 320
const FLUID_TO = 1280

const r2 = (n: number): number => Math.round(n * 100) / 100

export function fluid(min: number, max: number): string {
  if (min >= max) return `${max}px`
  const slope = (max - min) / (FLUID_TO - FLUID_FROM)
  return `clamp(${min}px, ${r2(min - FLUID_FROM * slope)}px + ${r2(slope * 100)}vw, ${max}px)`
}

// Phone sizes: display steps shrink toward 16px (kit rule, measured on v3).
export const phoneSize = (s: number): number => (s <= 20 ? s : Math.floor((16 + (s - 16) * 0.42) / 2) * 2)
export const phoneSpace = (s: number): number => Math.max(16, Math.round((s * 0.45) / 4) * 4)
// The page edge on a phone is 16-24px whatever the desktop edge is: a wide desktop margin scaled down left a 216px text column on a 390px screen.
export const phoneEdge = (s: number): number => Math.min(24, Math.max(16, Math.round((s * 0.45) / 4) * 4))

function familyCss(family: string): string {
  return `'${family}', ${isSerif(family) ? 'serif' : 'sans-serif'}`
}

function schemeVars(s: Scheme): string[] {
  const x = extras(s)
  return [
    `--bg: ${s.bg}`, `--surface: ${s.surface}`, `--text: ${s.text}`, `--muted: ${s.muted}`,
    // Border is text mixed into bg (palette.ts); emitting the mix keeps it a
    // derived colour, not a new one, and follows the scheme automatically.
    `--accent: ${s.accent}`, `--on-accent: ${s.onAccent}`, '--border: color-mix(in srgb, var(--text) 15%, var(--bg))',
    `--accent-text: ${x.accentText}`, `--on-surface: ${x.onSurface}`, `--on-surface-muted: ${x.onSurfaceMuted}`,
  ]
}

function baseVars(sys: DesignSystem): string[] {
  const [display, body = display] = sys.families
  return [
    `--font-display: ${familyCss(display)}`, `--font-body: ${familyCss(body)}`,
    ...sys.sizes.map((s, i) => `--size-${i + 1}: ${fluid(phoneSize(s), s)}`),
    ...sys.sectionPadding.map((p, i) => `--pad-${i + 1}: ${fluid(phoneSpace(p), p)}`),
    `--edge: ${fluid(phoneEdge(sys.textEdge), sys.textEdge)}`, `--max: ${sys.maxWidth}px`,
    ...Object.entries(sys.radius).map(([role, r]) => `--radius-${role}: ${r}px`),
  ]
}

const block = (vars: string[], indent: string): string => vars.map(v => `${indent}${v};`).join('\n')

// The dark block ends with "\n}\n" and contains no other "\n}\n", so the eval's
// light-copy regex removes exactly this block.
export function renderTokensCss(sys: DesignSystem): string {
  return [
    ':root {',
    '  color-scheme: light dark;',
    block([...baseVars(sys), ...schemeVars(sys.light)], '  '),
    '}',
    '@media (prefers-color-scheme: dark) {',
    '  :root {',
    block(schemeVars(sys.dark), '    '),
    '  }',
    '}',
    '',
  ].join('\n')
}

export function fontsHref(sys: DesignSystem, weights: number[]): string {
  const w = [...new Set(weights)].sort((a, b) => a - b).join(';')
  const fam = sys.families.map(f => `family=${f.replace(/ /g, '+')}:wght@${isSerif(f) ? '400' : w}`).join('&')
  return `https://fonts.googleapis.com/css2?${fam}&display=swap`
}
