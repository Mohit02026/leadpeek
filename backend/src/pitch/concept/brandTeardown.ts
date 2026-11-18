import { deriveTeardown, saturation } from '../autoRefs/derive'
import type { Measure } from '../autoRefs/measureTypes'
import type { BrandAnchors } from '../brand/anchors'
import { contrast, hexToLch, lchToHex, mix } from '../kit/color'
import { Teardown } from '../types'
import type { ConceptBrief } from './schema'

// The client's own homepage as the reference of its pitch: grid, type scale, radius and section padding as
// measured by code, with the palette and the type pair the concept chose. The system builder reads it exactly as
// it reads any teardown, so the page keeps the client's proportions and colours (elevated, not replaced).

export const brandId = (host: string): string => `brand-${host.replace(/^www\./, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()}`

const DEEP = { l: 0.18, c: 0.025 }

// Ground and ink of the concept. The client's own pair when the ground stays; a deep tinted ground with a pale ink when the concept leaves it.
function groundAndInk(c: ConceptBrief, a: BrandAnchors): { ground: string; ink: string } {
  // The client's buttons and logo set their identity: a strong neutral action colour (black) is the ink, not the grey of their body text.
  const brandInk = a.actionHex && saturation(a.actionHex) < 0.18 && contrast(a.actionHex, a.groundHex) >= 10 ? a.actionHex : null
  if (c.ground === a.ground) return { ground: a.groundHex, ink: brandInk ?? a.textHex ?? (a.ground === 'light' ? '#2b2b2b' : '#f2efe9') }
  const hue = hexToLch(a.accentHex ?? a.actionHex ?? a.textHex ?? '#808080').h
  if (c.ground === 'dark') { const ground = lchToHex({ ...DEEP, h: hue }); return { ground, ink: mix('#ffffff', ground, 0.06) } }
  return { ground: '#f7f5f0', ink: a.textHex && hexToLch(a.textHex).l < 0.4 ? a.textHex : '#262626' }
}

function palette(c: ConceptBrief, a: BrandAnchors): Teardown['palette'] {
  const { ground, ink } = groundAndInk(c, a)
  return [
    { role: 'ground', hex: ground, share: 0.8 },
    { role: 'ink', hex: ink, share: 0.1 },
    { role: 'muted', hex: mix(ink, ground, 0.45), share: 0.03 },
    { role: 'band', hex: mix(ground, ink, 0.07), share: 0.05 },
    ...(a.accentHex ? [{ role: 'accent', hex: a.accentHex, share: 0.02 }] : []),
  ]
}

const FALLBACK_SIZES = [14, 16, 18, 24, 32, 48, 72]

// A teardown for a homepage that could not be measured: plain proportions, still the client's colours and the concept's fonts.
function plain(id: string, name: string, url: string, at: string): Teardown {
  return Teardown.parse({
    id, name, url, screenshot: '', capturedAt: at, trades: [], moods: [], needsPhotos: false, usesDefaultSkeleton: false,
    grid: { columns: 12, maxWidth: 1200, margin: 64, gutter: 24 },
    type: { families: ['Hanken Grotesk'], sizes: FALLBACK_SIZES, ratio: 4.5, weights: [400, 600] },
    palette: [{ role: 'ground', hex: '#ffffff', share: 1 }], radius: { button: 4, card: 4, image: 0 }, sectionPadding: [112, 80, 48],
    hero: { pattern: 'none measured', notes: 'The client homepage could not be measured; plain proportions.' },
    photography: 'unknown', rhythm: 'unknown', navigation: 'unknown', signatureInteraction: 'none', detail: 'none', whyExpensive: 'The client\'s own brand colours and a chosen type pair.',
  })
}

export interface BrandMeta { host: string; name: string; url: string; text: string; screenshot: string; at: string }

export function brandTeardown(measure: Measure | null, anchors: BrandAnchors, concept: ConceptBrief, meta: BrandMeta): Teardown {
  const id = brandId(meta.host)
  const derived = measure ? deriveTeardown(measure, { id, name: meta.name, text: meta.text, prior: 0, screenshot: meta.screenshot }).teardown : null
  const base = derived ?? plain(id, meta.name, meta.url, meta.at)
  return Teardown.parse({
    ...base, id, name: `${meta.name} (the client's own homepage, elevated)`, url: meta.url, screenshot: meta.screenshot,
    moods: concept.tone, palette: palette(concept, anchors), type: { ...base.type, families: concept.fontPair },
    source: undefined, prior: undefined,
  })
}
