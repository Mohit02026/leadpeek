import type { Anchors } from './anchors'
import { ALL_REFERENCES } from './references'

// A layout direction per business, so pages for similar businesses do not come out as the same page. Code picks one from the
// client's own look (light or dark ground, serif or sans type, muted or vivid colour) and a seed (the business plus how many versions
// it already has, so "make a new version" tries a different direction). The direction sets only the layout idea; colour, type,
// copy and motion stay the model's to judge. The same seed also picks which few references the model sees.

export interface Direction { name: string; idea: string; ground: 'light' | 'dark' | 'any'; type: 'serif' | 'sans' | 'any'; vivid: boolean | 'any' }

export const DIRECTIONS: Direction[] = [
  { name: 'Editorial magazine', idea: 'An asymmetric two-column grid like a magazine spread: a strong running headline, pull quotes, small labels, and photos in varied crops that break the columns.', ground: 'light', type: 'serif', vivid: false },
  { name: 'Split screen', idea: 'The screen is divided in two: a full-height photo on one side and the content on the other, with each section swapping sides as the page continues.', ground: 'any', type: 'any', vivid: 'any' },
  { name: 'Colour-block poster', idea: 'Large flat blocks of the brand colour, a bold tightly set sans headline, hard-edged rectangular photo crops, and strong contrast between blocks.', ground: 'any', type: 'sans', vivid: true },
  { name: 'Quiet gallery', idea: 'A plain ground with generous space, small type, and photos shown like framed prints with captions; calm, slow, and unhurried.', ground: 'light', type: 'any', vivid: false },
  { name: 'Layered cards', idea: 'Soft cards layered over full-width photography with gentle depth, clear hierarchy, and friendly rounded shapes.', ground: 'any', type: 'sans', vivid: 'any' },
  { name: 'Film strip', idea: 'The page reads as a sequence of full-bleed frames, each one a photo with a short caption, like a contact sheet or a film reel.', ground: 'dark', type: 'any', vivid: 'any' },
  { name: 'Dark and immersive', idea: 'A dark ground with full-bleed photography, text set over calm areas of each photo, and one glowing accent colour.', ground: 'dark', type: 'any', vivid: 'any' },
  { name: 'Index and ledger', idea: 'The page is organised like a clean index: services and facts laid out as ruled rows with numerals, with photography inserted between the rows.', ground: 'light', type: 'any', vivid: false },
  { name: 'Soft and organic', idea: 'Rounded, organic shapes and curved image masks, warm colour fields, and a friendly pairing of a serif with a sans.', ground: 'light', type: 'any', vivid: 'any' },
  { name: 'Bold statement', idea: 'One huge confident statement in a heavy sans as the page\'s anchor, with photography and short blocks arranged around it in a tight grid.', ground: 'any', type: 'sans', vivid: true },
]

export interface Traits { ground: 'light' | 'dark'; type: 'serif' | 'sans' | 'unknown'; vivid: boolean }

const lum = (hex: string): number => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 }
const chroma = (hex: string): number => { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (Math.max(r, g, b) - Math.min(r, g, b)) / 255 }

export function traitsOf(a: Partial<Anchors> & { serifHeadings?: boolean | null }): Traits {
  const ground = a.groundHex && /^#[0-9a-f]{6}$/i.test(a.groundHex) && lum(a.groundHex) < 0.4 ? 'dark' : 'light'
  const accent = a.accentHex && /^#[0-9a-f]{6}$/i.test(a.accentHex) ? chroma(a.accentHex) : 0
  return { ground, type: a.serifHeadings === true ? 'serif' : a.serifHeadings === false ? 'sans' : 'unknown', vivid: accent > 0.45 }
}

// Small deterministic generator from a text seed (the same seed always gives the same picks).
function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19) }
  let s = h >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

const fit = (d: Direction, t: Traits): number =>
  (d.ground === 'any' ? 1 : d.ground === t.ground ? 2 : 0) + (d.type === 'any' || t.type === 'unknown' ? 1 : d.type === t.type ? 2 : 0) + (d.vivid === 'any' ? 1 : d.vivid === t.vivid ? 2 : 0)

// One of the six best-fitting directions, chosen by the seed.
export function pickDirection(t: Traits, seed: string): Direction {
  const best = [...DIRECTIONS].sort((a, b) => fit(b, t) - fit(a, t)).slice(0, 6)
  return best[Math.floor(rng(`d:${seed}`)() * best.length)]
}

// A few references chosen by the seed from all that we hold.
export function pickReferences(seed: string, n = 4): Array<Record<string, any>> {
  const r = rng(`r:${seed}`)
  const pool = [...ALL_REFERENCES]
  const out: Array<Record<string, any>> = []
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0])
  return out
}
