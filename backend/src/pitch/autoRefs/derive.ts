import { Teardown } from '../types'
import type { Measure, Row } from './measureTypes'
import type { Coverage } from './pixels'
import { sectorOfText, tradesOfSector } from './trades'

// Code-only teardown: turns a reference's measurement into a Teardown record. Nothing is
// judged by a model. Where the hand-written teardowns say why a site feels expensive, this
// states what was measured. The hero class comes from how much of the first screen is image
// and where the H1 sits; moods from palette, type and spacing rules.

export type HeroClass = 'full-bleed' | 'split' | 'inset' | 'type'
// photo: photographic coverage of the first-screen screenshot (pixels.ts), when the PNG is available.
export interface DeriveMeta { id: string; name: string; text: string; prior: number; screenshot: string; photo?: Coverage }

const num = (rows: Row[], min = -Infinity, max = Infinity): number[] =>
  rows.map(r => Number(r.k)).filter(n => Number.isFinite(n) && n >= min && n <= max)

const top = (rows: Row[], fallback: number, min?: number, max?: number): number => num(rows, min, max)[0] ?? fallback
const hexes = (rows: Row[]): Row[] => rows.filter(r => /^#[0-9a-f]{6}$/i.test(r.k))
const imageShare = (rows: Row[]): number => rows.find(r => r.k === 'image')?.share ?? 0

export function lightness(hex: string): number {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}

export function saturation(hex: string): number {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
  const mx = Math.max(...c)
  return mx === 0 ? 0 : (mx - Math.min(...c)) / mx
}

// Pixels decide photo versus no photo (a page-wide texture is not a photo); the DOM measure catches a
// dark video background, which pixels read as smooth. Without a screenshot it falls back to the DOM alone.
export function heroClass(m: Measure, photo?: Coverage): HeroClass {
  const hm = m.heroMedia
  const lopsided = (c: { left: number; right: number }): boolean => Math.abs(c.left - c.right) >= 0.35
  if (photo) {
    if (photo.share >= 0.5) return lopsided(photo) ? 'split' : 'full-bleed'
    if (photo.share >= 0.09) return lopsided(photo) ? 'split' : hm && hm.share >= 0.5 && !lopsided(hm) ? 'full-bleed' : 'inset'
    return hm && hm.share >= 0.5 && !lopsided(hm) && m.detail.videos > 0 ? 'full-bleed' : 'type'
  }
  if (hm) {
    if (hm.share >= 0.5 && !lopsided(hm)) return 'full-bleed'
    return hm.share >= 0.15 ? (lopsided(hm) ? 'split' : 'inset') : 'type'
  }
  const fold = imageShare(m.colors.fold)
  if (fold >= 0.55 || (m.detail.videos > 0 && fold >= 0.3)) return 'full-bleed'
  if (fold >= 0.2) return 'split'
  return fold >= 0.06 ? 'inset' : 'type'
}

const ground = (m: Measure): string => hexes(m.colors.page)[0]?.k ?? '#ffffff'

function needsPhotos(m: Measure, cls: HeroClass, photo?: Coverage): boolean {
  // A full-bleed or split hero is carried by media (photo or video); a client without any cannot feed it.
  if (cls === 'full-bleed' || cls === 'split') return true
  const page = imageShare(m.colors.page)
  if (photo) return photo.share >= 0.09 || (page >= 0.2 && m.detail.largeImages >= 40)
  return page >= 0.2 || imageShare(m.colors.fold) >= 0.45 || m.detail.largeImages >= 14
}

function heroPattern(m: Measure, cls: HeroClass): string {
  const centred = m.h1 && Math.abs(m.h1.left + m.h1.width / 2 - 720) < 120
  const giant = Number.parseFloat(m.h1?.size ?? '0') >= 90
  if (cls === 'full-bleed') return `full-bleed photo/video, ${m.h1 ? (centred ? 'centred' : 'left-aligned') : 'overlaid'} headline`
  if (cls === 'split') return 'split photo/text'
  if (cls === 'inset') return 'inset photo or panel under a quiet header'
  return `type-only${giant ? ' giant' : ''} statement on ${lightness(ground(m)) > 0.5 ? 'a light' : 'a dark'} colour`
}

const SERIF = /serif|garamond|georgia|playfair|times|lyon|cormorant|didot|bodoni|caslon|baskerville|merriweather|lora|canela|tiempos|signifier|display/i
const families = (m: Measure): string[] => m.type.families.map(r => r.k).filter(k => k && !/^(sans-serif|serif|monospace|system-ui|-apple-system)$/i.test(k)).slice(0, 2)

function moods(m: Measure, cls: HeroClass): string[] {
  const g = ground(m)
  const accent = hexes(m.colors.page).find(r => saturation(r.k) > 0.45)
  const out: string[] = []
  const serif = families(m).some(f => SERIF.test(f))
  if (m.type.uppercaseShare >= 0.2 || (serif && lightness(g) < 0.3)) out.push('luxurious')
  if (!accent && top(m.layout.sectionPaddings, 0, 24) >= 80) out.push('calm')
  if (serif && cls !== 'full-bleed') out.push('editorial')
  if (hexes(m.colors.page).length <= 3) out.push('minimal')
  if (accent && saturation(accent.k) > 0.6) out.push('bold')
  if (accent && top(m.radius.button, 0) >= 16) out.push('playful')
  if (lightness(g) > 0.9 && !serif && !accent) out.push('clinical')
  const c = g.length === 7 ? [1, 3, 5].map(i => parseInt(g.slice(i, i + 2), 16)) : [255, 255, 255]
  if (c[0] > c[2] + 6 && lightness(g) > 0.5) out.push('warm')
  return [...new Set(out.length ? out : ['honest'])].slice(0, 4)
}

function skeletonScore(m: Measure, cls: HeroClass): number {
  const cards = m.detail.cardShadows + m.detail.cardBorders
  const cols = top(m.layout.rowColumns, 0, 2, 12)
  const r = top(m.radius.card, 0)
  return Number(cls === 'split') + Number(cards >= 6) + Number(cols === 3) + Number(r >= 8 && r <= 24)
}

function palette(m: Measure): Teardown['palette'] {
  const rows = hexes(m.colors.page).slice(0, 6)
  const out = rows.map((r, i) => {
    const l = lightness(r.k)
    const role = i === 0 ? 'page ground' : saturation(r.k) > 0.35 ? 'accent colour' : l > 0.8 ? 'light panel' : l < 0.2 ? 'dark panel' : 'neutral panel'
    return { role, hex: r.k.toLowerCase(), share: Math.round(r.share * 1000) / 1000 }
  })
  const text = hexes(m.textColors)[0]
  return text ? [...out, { role: 'body text', hex: text.k.toLowerCase(), share: 0 }] : out
}

function sizes(m: Measure): number[] {
  const all = [...new Set(num(m.type.sizes, 9, 220).map(Math.round))].sort((a, b) => a - b)
  return all.length > 9 ? all.slice(0, 1).concat(all.slice(-8)) : all
}

function bodySize(m: Measure): number {
  return num(m.type.sizes.filter(r => Number(r.k) <= 24), 9, 24)[0] ?? 16
}

function radius(m: Measure): Record<string, number> {
  const r = (rows: Row[]): number => top(rows, 0, 0, 999)
  // Pills count only when they are the usual button shape: a pair of round social icons among square buttons is not the brand's button.
  const pill = r(m.radius.button) === 999
  return { button: pill ? 0 : r(m.radius.button), ...(pill ? { buttonPill: 999 } : {}), input: r(m.radius.input), image: r(m.radius.image), card: r(m.radius.card) }
}

function interaction(m: Measure): string {
  const d = m.detail
  const libs = d.libs.length ? `libraries: ${d.libs.join(', ')}` : 'no animation library detected'
  return `${libs}; ${d.animatedElements} animated elements, ${d.videos} video, ${d.canvases} canvas`
}

function describe(m: Measure, cls: HeroClass): Pick<Teardown, 'photography' | 'rhythm' | 'navigation' | 'detail' | 'whyExpensive'> {
  const fam = families(m)[0] ?? 'unknown'
  const gaps = num(m.layout.verticalGaps, 24).slice(0, 3).join(', ')
  const img = Math.round(imageShare(m.colors.page) * 100)
  const biggest = Math.max(...sizes(m), 0)
  return {
    photography: `${m.detail.largeImages} large image elements; images cover ${img}% of sampled page area and ${Math.round(imageShare(m.colors.fold) * 100)}% of the first screen.`,
    rhythm: `${m.docHeight}px tall; vertical gaps between blocks ${gaps || 'not measured'}px; rows of ${num(m.layout.rowColumns, 2, 12).slice(0, 3).join('/') || 'no'} columns; ${cls} hero.`,
    navigation: `${m.nav.linksInTopBar} links in the top bar, ${m.nav.menuButton ? 'a menu button' : 'no menu button'}, ${m.nav.stickyOnScroll ? 'sticky on scroll' : 'not sticky'}.`,
    detail: `card shadows ${m.detail.cardShadows}, card borders ${m.detail.cardBorders}; radius button ${top(m.radius.button, 0)}, card ${top(m.radius.card, 0)}, image ${top(m.radius.image, 0)}; uppercase text ${Math.round(m.type.uppercaseShare * 100)}%.`,
    whyExpensive: `Measured, not judged: ${fam} display up to ${biggest}px, ${top(m.layout.sectionPaddings, 80, 24)}px section padding, ${hexes(m.colors.page).length} page colours.`,
  }
}

const slug = (s: string): string => s.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
export const idOfUrl = slug

export function deriveTeardown(m: Measure, meta: DeriveMeta): { teardown: Teardown | null; reason: string | null } {
  if (m.blocked) return { teardown: null, reason: `blocked: ${m.blocked}` }
  if (!m.loadedInTime || m.docHeight < 1200) return { teardown: null, reason: 'did not load fully' }
  const sz = sizes(m)
  if (sz.length < 3 || families(m).length === 0) return { teardown: null, reason: 'too little text to measure type' }
  const cls = heroClass(m, meta.photo)
  const sector = sectorOfText(meta.text)
  const body = bodySize(m)
  const cand = {
    id: meta.id, name: meta.name.slice(0, 80), url: m.url.replace(/\?.*$/, ''), screenshot: meta.screenshot, capturedAt: (m.capturedAt || new Date().toISOString()).slice(0, 10),
    trades: [`origin:${sector}`, ...tradesOfSector(sector)], moods: moods(m, cls),
    needsPhotos: needsPhotos(m, cls, meta.photo),
    usesDefaultSkeleton: skeletonScore(m, cls) >= 3,
    grid: { columns: top(m.layout.rowColumns, 12, 2, 12), maxWidth: top(m.layout.maxWidths, 1280, 900, 1920), margin: top(m.textEdges, 40, 16, 200), gutter: top(m.layout.gaps, 24, 8, 120) },
    type: { families: families(m), sizes: sz, ratio: Math.round((Math.max(...sz) / body) * 100) / 100, weights: num(m.type.weights, 100, 900).slice(0, 3).length ? num(m.type.weights, 100, 900).slice(0, 3) : [400] },
    palette: palette(m), radius: radius(m),
    sectionPadding: [...new Set(num(m.layout.sectionPaddings, 24, 400))].slice(0, 3).length ? [...new Set(num(m.layout.sectionPaddings, 24, 400))].slice(0, 3) : [80],
    hero: { pattern: heroPattern(m, cls), notes: `Measured: ${Math.round((meta.photo?.share ?? imageShare(m.colors.fold)) * 100)}% of the first screen is photographic; H1 ${m.h1 ? `${m.h1.size ?? '?'} at x ${m.h1.left}` : 'not found'}.` },
    signatureInteraction: interaction(m), source: 'auto' as const, prior: Math.min(30, meta.prior),
    ...describe(m, cls),
  }
  const parsed = Teardown.safeParse(cand)
  return parsed.success ? { teardown: parsed.data, reason: null } : { teardown: null, reason: parsed.error.issues[0]?.message ?? 'invalid' }
}
