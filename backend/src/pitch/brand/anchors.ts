import { heroClass, lightness, saturation } from '../autoRefs/derive'
import { photoCoverage } from '../autoRefs/pixels'
import type { Coverage } from '../autoRefs/pixels'
import type { Measure, Row } from '../autoRefs/measureTypes'

// Brand anchors: what the redesign must keep from the client's own homepage, read by code (one capture and the saved
// HTML): ground and text colour, the action (button) colour, a chromatic accent when there is one, the display and body
// type families and whether the display face is a serif, the wordmark or logo, how photographic the first screen is, and
// the tone of the copy. The redesign elevates these; it does not replace them without a stated reason.

export type Ground = 'light' | 'dark'
export type PhotoTreatment = 'photo-led' | 'mixed' | 'type-led'
// logoOnDark: the file name says the logo is the white or light variant, so it only shows on a dark or photo ground.
export interface Wordmark { text: string | null; imageUrl: string | null; logoOnDark: boolean }
export interface BrandAnchors {
  host: string
  groundHex: string
  ground: Ground
  textHex: string | null
  actionHex: string | null
  accentHex: string | null
  monochrome: boolean
  chromatic: Array<{ hex: string; share: number }>
  displayFamily: string | null
  bodyFamily: string | null
  serifDisplay: boolean
  wordmark: Wordmark
  photoTreatment: PhotoTreatment
  tone: string[]
}

const HEX = /^#[0-9a-f]{6}$/i
const SERIF = /serif|garamond|georgia|playfair|times|lyon|cormorant|didot|bodoni|caslon|baskerville|canela|tiempos|signifier|newsreader|freight|domaine|recoleta/i
const GENERIC = /^(sans-serif|serif|monospace|system-ui|-apple-system|arial|helvetica|roboto)$/i

const hexes = (rows: Row[]): Row[] => rows.filter(r => HEX.test(r.k))
const clean = (f: string): string => f.replace(/["']/g, '').trim()

function families(m: Measure): { display: string | null; body: string | null } {
  const display = (m.type as unknown as { display?: Array<{ fam?: string; size?: number }> }).display ?? []
  const counts = new Map<string, number>()
  for (const d of display) { const f = clean(String(d.fam ?? '')); if (f && !GENERIC.test(f)) counts.set(f, (counts.get(f) ?? 0) + 1) }
  const top = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const body = m.type.families.map(r => clean(r.k)).find(f => f && !GENERIC.test(f)) ?? null
  return { display: top ?? body, body }
}

// Chromatic colours of the page: saturated enough to be a brand colour, not a grey, and not the ground.
// A colour counts as the brand's only when it is used for text (nav, links, headings) or covers at least 2% of the page
// area: a lone small button, like a third-party popup's blue "Click Here", is not the brand.
function chromatic(m: Measure, ground: string): Array<{ hex: string; share: number }> {
  const lists = [hexes(m.colors.page), hexes(m.textColors), hexes(m.detail.buttonFills as Row[])]
  const share = new Map<string, number>()
  for (const rows of lists) for (const r of rows) share.set(r.k.toLowerCase(), (share.get(r.k.toLowerCase()) ?? 0) + Math.max(r.share, 0.001))
  const inText = new Set(hexes(m.textColors).map(r => r.k.toLowerCase()))
  const pageShare = new Map(hexes(m.colors.page).map(r => [r.k.toLowerCase(), r.share]))
  return [...share].filter(([hex]) => saturation(hex) >= 0.18 && hex !== ground.toLowerCase() && (inText.has(hex) || (pageShare.get(hex) ?? 0) >= 0.02))
    .map(([hex, sh]) => ({ hex, share: Math.round(sh * 1000) / 1000 })).sort((a, b) => b.share - a.share).slice(0, 4)
}

const TONES: Array<[string, RegExp]> = [
  ['clinical', /\b(medical|clinic|clinical|physician|doctor|nurse|provider|injector|certified|licensed|fda|safe|safety)\b/gi],
  ['luxury', /\b(luxury|luxurious|premium|exclusive|indulge|serene|sanctuary|bespoke|elegant|refined)\b/gi],
  ['friendly', /\b(welcome|family|friendly|caring|warm|comfortable|community|personal|local)\b/gi],
  ['results', /\b(results|proven|transform|rejuvenate|restore|visible|glow|younger)\b/gi],
]
export function toneOf(text: string): string[] {
  return TONES.map(([k, re]) => [k, (text.match(re) ?? []).length] as const).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k)
}

const attr = (tag: string, name: string): string => new RegExp(`${name}=["']([^"']*)["']`, 'i').exec(tag)?.[1] ?? ''

// The logo image: an <img> whose src, alt or class says logo or wordmark, inside the page header when there is one.
export function findWordmark(html: string, base: string, name: string): Wordmark {
  const header = /<header\b[\s\S]*?<\/header>/i.exec(html)?.[0] ?? html.slice(0, 20000)
  const tags = [...header.matchAll(/<img\b[^>]*>/gi)].map(m => m[0])
  const logo = tags.find(t => /logo|wordmark|brand/i.test(`${attr(t, 'src')} ${attr(t, 'alt')} ${attr(t, 'class')}`)) ?? tags[0]
  let imageUrl: string | null = null
  const src = logo ? (attr(logo, 'src') || attr(logo, 'data-src')) : ''
  if (src && !src.startsWith('data:')) { try { imageUrl = new URL(src, base).href } catch { imageUrl = null } }
  const logoOnDark = !!imageUrl && /(?:white|light|reverse|negative|inverse)/i.test(imageUrl.split('/').pop() ?? '')
  return { text: name, imageUrl, logoOnDark }
}

// A full-bleed hero (photo or video) makes the page photo-led; a split or inset hero, or a photo-heavy first screen, mixed.
export function treatmentOf(m: Measure, photo: Coverage | null): PhotoTreatment {
  const cls = heroClass(m, photo ?? undefined)
  // A darkened photo reads as smooth to the pixel test, so a first screen that the DOM also shows as mostly image counts.
  const foldImage = m.colors.fold.find(r => r.k === 'image')?.share ?? 0
  if (cls === 'full-bleed' || (foldImage >= 0.5 && (m.heroMedia?.share ?? 0) >= 0.5)) return 'photo-led'
  if (cls === 'split' || cls === 'inset' || (photo?.share ?? 0) >= 0.12) return 'mixed'
  return 'type-led'
}

const channel = (v: number): number => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
const luminance = (hex: string): number => 0.2126 * channel(parseInt(hex.slice(1, 3), 16)) + 0.7152 * channel(parseInt(hex.slice(3, 5), 16)) + 0.0722 * channel(parseInt(hex.slice(5, 7), 16))
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// The most used text colour that is readable on the ground; white headline text over a hero photo does not count.
function textOn(m: Measure, ground: string): string | null {
  return hexes(m.textColors).map(r => r.k.toLowerCase()).find(h => contrast(h, ground) >= 4.5) ?? null
}

export interface AnchorInput { host: string; measure: Measure; png: Buffer | null; html: string; text: string; name: string; base: string }

export function deriveAnchors(i: AnchorInput): BrandAnchors {
  const m = i.measure
  const groundHex = (hexes(m.colors.page)[0]?.k ?? '#ffffff').toLowerCase()
  const accents = chromatic(m, groundHex)
  // The action colour: the first button fill that is neutral (black, white, grey) or a confirmed brand colour.
  const action = hexes(m.detail.buttonFills as Row[]).map(r => r.k.toLowerCase()).find(h => saturation(h) < 0.18 || accents.some(a => a.hex === h)) ?? null
  const fam = families(m)
  const photo = i.png ? photoCoverage(i.png) : null
  return {
    host: i.host, groundHex, ground: lightness(groundHex) >= 0.45 ? 'light' : 'dark',
    textHex: textOn(m, groundHex), actionHex: action,
    accentHex: accents[0]?.hex ?? null, monochrome: accents.length === 0, chromatic: accents,
    displayFamily: fam.display, bodyFamily: fam.body, serifDisplay: !!fam.display && SERIF.test(fam.display),
    wordmark: findWordmark(i.html, i.base, i.name), photoTreatment: treatmentOf(m, photo), tone: toneOf(i.text),
  }
}
