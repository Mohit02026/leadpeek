import type { DesignBrief, DesignSystem, Facts, Teardown, TrailEntry } from '../types'
import { DesignSystem as DesignSystemSchema } from '../types'
import { buildSystem, fontsHref, phoneEdge, phoneSize, phoneSpace, renderTokensCss } from '../kit/buildSystem'
import { hexToLch } from '../kit/color'
import { snapSize } from '../kit/typeScale'
import type { Band } from './bands'
import { bandVars, pickBands } from './bands'

// Step 1 of the builder: CODE builds the design system from the first
// reference's teardown and the client's brand, then emits tokens and fonts.

export interface SystemBuild { system: DesignSystem; bands: Band[]; tokensCss: string; fontsHref: string; weights: number[]; trail: TrailEntry[]; locked: boolean }

const ACCENT_ROLE = /accent|button|cta|link|chip/i

// Facts carry no brand colour, so a restrained accent comes from the teardown:
// a swatch the reference itself uses for actions, else its most chromatic small
// swatch, else its ink.
export function deriveAccent(t: Teardown): { hex: string; why: string } {
  const sw = t.palette.map(p => ({ ...p, c: hexToLch(p.hex).c }))
  const action = sw.filter(p => ACCENT_ROLE.test(p.role) && p.c >= 0.04).sort((a, b) => b.c - a.c)[0]
  if (action) return { hex: action.hex, why: `${t.id} action colour "${action.role}"` }
  const small = sw.filter(p => p.share < 0.2 && p.c >= 0.04).sort((a, b) => b.c - a.c)[0]
  if (small) return { hex: small.hex, why: `${t.id} most chromatic small swatch "${small.role}"` }
  const ink = [...sw].sort((a, b) => hexToLch(a.hex).l - hexToLch(b.hex).l)[0]
  return { hex: ink.hex, why: `${t.id} has no chromatic swatch; accent is its ink "${ink.role}"` }
}

// Kit rule (C0, rubric 'type-scale'): the hero H1 is at least 5x body. A quiet
// reference (Aman tops out at 31px) gets one display step added at 5x body.
export function withDisplay(sizes: number[]): number[] {
  const body = [...sizes].sort((a, b) => Math.abs(a - 16) - Math.abs(b - 16))[0]
  const display = snapSize(body * 5)
  if (Math.max(...sizes) >= display) return sizes
  return [...(sizes.length >= 7 ? sizes.slice(0, -1) : sizes), display]
}

function weightsFor(t: Teardown): number[] {
  return [...new Set([...t.type.weights, 400, 700])].filter(w => w >= 300 && w <= 800).sort((a, b) => a - b)
}

// The accent never comes from the client's old site: the director's accentHex
// first, else the most chromatic colour of the hero photo, else the teardown.
export function pickAccent(facts: Facts, brief: DesignBrief, first: Teardown): { hex: string; why: string } {
  if (brief.accentHex) return { hex: brief.accentHex.toUpperCase(), why: 'brief.accentHex from the director' }
  const colors = facts.photos.hero?.colors ?? []
  const vivid = [...colors].map(hex => ({ hex, c: hexToLch(hex).c })).filter(x => x.c >= 0.05).sort((a, b) => b.c - a.c)[0]
  if (vivid) return { hex: vivid.hex.toUpperCase(), why: 'most chromatic colour of the hero photo' }
  return deriveAccent(first)
}

// The design system is derived from the first reference whose palette can reach the kit's contrast floors.
// A black-ground reference cannot (its light scheme has no usable ground), so the next one in the brief is used
// and the trail says so; if none works, the error is thrown.
function systemFrom(refs: Teardown[], accent: string, facts: Facts): { base: ReturnType<typeof buildSystem>; used: Teardown; skipped: string[] } {
  const heroPhotoHex = facts.photos.hero?.colors?.[0]
  const skipped: string[] = []
  let last: unknown = new Error('no reference to build a system from')
  for (const t of refs) {
    try { return { base: buildSystem(t, { accent, name: facts.business.name.value, ...(heroPhotoHex ? { heroPhotoHex } : {}) }), used: t, skipped } } catch (e) {
      if (!/contrast floors not reachable/.test(String((e as Error).message))) throw e
      skipped.push(`${t.id}: ${(e as Error).message}`)
      last = e
    }
  }
  throw last
}

// A pitch is shown as its concept designed it: with lock, the page keeps the one colour scheme the concept chose and ignores the
// visitor's dark-mode setting (a clinical white brand flipping to a murky dark page is not the brand). Without it, light and dark switch.
export function lockToOneScheme(css: string): string {
  return css.replace('color-scheme: light dark;', 'color-scheme: light;').replace(/\n@media \(prefers-color-scheme: dark\) \{[\s\S]*$/, '\n')
}

export function makeSystem(facts: Facts, brief: DesignBrief, teardowns: Teardown[], at: string, opts: { lock?: boolean } = {}): SystemBuild {
  const ordered = brief.references.map(r => teardowns.find(t => t.id === r.id)).filter((t): t is Teardown => !!t)
  const first = ordered[0] ?? teardowns[0]
  const accent = pickAccent(facts, brief, first)
  const heroPhotoHex = facts.photos.hero?.colors?.[0]
  const { base, used, skipped } = systemFrom(ordered.length ? ordered : [first], accent.hex, facts)
  // The director chose the pair from the kit's candidate list to match the reference's type character.
  const system = DesignSystemSchema.parse({ ...base, families: brief.fontPair, sizes: withDisplay(base.sizes) })
  const refs = brief.references.map(r => teardowns.find(t => t.id === r.id)).filter((t): t is Teardown => !!t)
  const bands = pickBands(refs, system)
  const weights = weightsFor(used)
  const entry = (message: string, data?: Record<string, unknown>): TrailEntry => ({ stage: 'builder', at, kind: 'decision', message, ...(data ? { data } : {}) })
  const trail = [
    ...skipped.map(x => entry(`reference left out of the system: ${x}`)),
    entry(`system from ${used.id}; accent ${accent.hex} (${accent.why}; never the old site's colours)${heroPhotoHex ? `; ground tinted toward the hero photo ${heroPhotoHex}` : ''}`),
    entry(`families ${brief.fontPair.join(' + ')} from the brief (teardown faces ${first.type.families.join(', ')} are not Google Fonts)`),
    entry(`sizes ${system.sizes.join('/')}px, section paddings ${system.sectionPadding.join('/')}px, edge ${system.textEdge}px`),
    entry(`bands: ${bands.map(b => `${b.hex} (${b.refId} "${b.role}")`).join(', ') || 'none'}`),
  ]
  const css = tokensCss(system, bands)
  if (opts.lock) trail.push(entry('the page keeps its one concept colour scheme and ignores the visitor dark-mode setting'))
  return { system, bands, tokensCss: opts.lock ? lockToOneScheme(css) : css, fontsHref: fontsHref(system, weights), weights, trail, locked: !!opts.lock }
}

// renderTokensCss plus the band tokens inside the same light and dark blocks,
// so the page keeps exactly one dark-scheme block.
export function tokensCss(sys: DesignSystem, bands: Band[]): string {
  const css = renderTokensCss(sys)
  if (!bands.length) return css
  const light = bandVars(bands, 'light', sys).map(v => `  ${v};`).join('\n')
  const dark = bandVars(bands, 'dark', sys).map(v => `    ${v};`).join('\n')
  return css.replace('\n}\n@media', `\n${light}\n}\n@media`).replace(/\n {2}\}\n\}\n$/, `\n${dark}\n  }\n}\n`)
}

export function bodyIndex(sys: DesignSystem): number {
  const closest = [...sys.sizes].sort((a, b) => Math.abs(a - 16) - Math.abs(b - 16))[0]
  return sys.sizes.indexOf(closest) + 1
}

// The token table the builder prompt shows: names, desktop and phone values.
export function tokenTable(s: SystemBuild): string {
  const sys = s.system
  const sizes = sys.sizes.map((v, i) => `--size-${i + 1}: ${v}px desktop, ${phoneSize(v)}px phone${i + 1 === bodyIndex(sys) ? ' (body)' : ''}`)
  const pads = sys.sectionPadding.map((p, i) => `--pad-${i + 1}: ${p}px desktop, ${phoneSpace(p)}px phone`)
  const colours = ['--bg', '--surface', '--text', '--muted', '--accent', '--on-accent', '--border', '--accent-text', '--on-surface', '--on-surface-muted']
  const bands = s.bands.flatMap((b, i) => [`--band-${i + 1} (${b.hex}, from ${b.refId} "${b.role}")`, `--on-band-${i + 1} (text on band ${i + 1})`])
  return [
    `Fonts: --font-display = ${sys.families[0]}, --font-body = ${sys.families[1] ?? sys.families[0]}; weights loaded: ${s.weights.join(', ')}`,
    'Type sizes (the only sizes allowed):', ...sizes.map(x => `  ${x}`),
    'Section padding (the only three: --pad-1 airy, --pad-2 normal, --pad-3 tight):', ...pads.map(x => `  ${x}`),
    `Text edge: --edge (${sys.textEdge}px desktop, ${phoneEdge(sys.textEdge)}px phone); content width --max (${sys.maxWidth}px)`,
    `Radius by role: ${Object.entries(sys.radius).map(([k, v]) => `--radius-${k} ${v}px`).join(', ')}`,
    `Colours (${s.locked ? 'one fixed scheme, no dark mode' : 'light and dark switch automatically'}): ${colours.join(', ')}`,
    ...(bands.length ? [`Bands (flat fields from the references): ${bands.join(', ')}`] : []),
  ].join('\n')
}
