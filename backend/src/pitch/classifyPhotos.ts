import { z } from 'zod'
import { shortAlt } from './seo/alt'
import { json } from '../ai/provider'
import { PhotoKind, PhotoVerdict } from './types'
import type { ImageCandidate, TrailEntry } from './types'
import { PHOTO_SYSTEM, PHOTO_TASK } from './photos/prompt'

// B4: one vision call decides what each candidate photo shows; plain code then
// applies the size and kind rules and picks the hero and supporting photos.
// The model never picks a photo and never sees a URL it could invent: it answers
// by image number, and code attaches the URL and pixel size from the candidate.

export const MAX_VISION = 10
export const HERO_MIN_WIDTH = 1200
export const SUPPORT_MIN_WIDTH = 600
export const HERO_MIN_RATIO = 1.3
export const MAX_SUPPORTING = 5
const OWN_KINDS: ReadonlySet<string> = new Set(['own-work', 'team', 'premises', 'vehicle'])

export interface PhotoContext { name: string; trade: string }
export interface Selection { hero: PhotoVerdict | null; supporting: PhotoVerdict[]; trail: TrailEntry[] }

const Focal = z.object({ x: z.enum(['left', 'center', 'right']), y: z.enum(['top', 'middle', 'bottom']) }).strict()
const Item = z.object({
  n: z.number().int().min(1).describe('Image number as listed in the request, starting at 1'),
  kind: PhotoKind,
  heroSuitable: z.boolean(),
  focal: Focal,
  alt: z.string().describe('One plain sentence naming only what is visible'),
  reason: z.string().describe('Why this kind and this hero decision, citing visible evidence, in one sentence'),
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(4).describe('Up to 4 dominant colours as visible, largest area first, approximate'),
}).strict()
type Item = z.infer<typeof Item>
export const PhotoAnswer = z.object({ photos: z.array(Item) }).strict()
export type PhotoAnswer = z.infer<typeof PhotoAnswer>

export { PHOTO_SYSTEM }

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}...` : s)
const fileOf = (url: string): string => { try { return decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '') } catch { return url } }
const pathOf = (url: string): string => { try { return new URL(url).pathname || '/' } catch { return url } }
const size = (c: ImageCandidate): string => (c.width && c.height ? `${c.width}x${c.height}` : 'size unknown')

function userPrompt(cands: ImageCandidate[], ctx: PhotoContext): string {
  const rows = cands.map((c, i) => `${i + 1}. file: ${clip(fileOf(c.url), 80)} | alt on site: ${JSON.stringify(clip(c.alt, 100))} | nearest heading: ${JSON.stringify(clip(c.nearestHeading ?? '', 80))} | found on page: ${clip(pathOf(c.page), 60)} | ${size(c)}`)
  return [
    `<business>${ctx.name}, a ${ctx.trade}.</business>`,
    `<images count="${cands.length}">`,
    'Attached in this order. Site context from the website code, may be wrong:',
    ...rows,
    '</images>',
    PHOTO_TASK,
  ].join('\n')
}

function toVerdict(c: ImageCandidate, i: Item | undefined): PhotoVerdict {
  const base = { url: c.url, width: c.width, height: c.height }
  if (!i) return { ...base, kind: 'graphic', heroSuitable: false, focal: { x: 'center', y: 'middle' }, alt: '', reason: 'The model returned no answer for this image.' }
  const colors = i.colors.map(h => h.toUpperCase())
  return { ...base, kind: i.kind, heroSuitable: i.heroSuitable && OWN_KINDS.has(i.kind), focal: i.focal, alt: shortAlt(i.alt), reason: i.reason.trim(), ...(colors.length ? { colors } : {}) }
}

// One vision call for at most 10 candidates. Images go as URL references; an
// unreachable image is the model's problem to report, not ours to hide.
export async function classifyPhotos(candidates: ImageCandidate[], ctx: PhotoContext): Promise<PhotoVerdict[]> {
  const cands = candidates.slice(0, MAX_VISION)
  if (cands.length === 0) return []
  const answer = await json('photos', PHOTO_SYSTEM, userPrompt(cands, ctx), PhotoAnswer, cands.map(c => c.url))
  const byN = new Map(answer.photos.map(p => [p.n, p]))
  return cands.map((c, i) => PhotoVerdict.parse(toVerdict(c, byN.get(i + 1))))
}

// ---------- hints, not verdicts ----------

const LOGO_FILE = /logo|wordmark|brandmark/i
// A4 flags "logo" from the file name or from a JSON-LD "logo" key. A file whose own
// name says nothing about a logo may be a real photo the site declared as its logo
// (Juan & Only). Keep it in play as 'logo-hint' and let the vision call decide.
export function demoteLogoHints(candidates: ImageCandidate[]): ImageCandidate[] {
  return candidates.map(c => {
    if (!c.flags.includes('logo')) return c
    let file = ''
    try { file = decodeURIComponent(new URL(c.url).pathname.split('/').pop() ?? '') } catch { file = c.url }
    if (LOGO_FILE.test(file)) return c
    return { ...c, flags: [...c.flags.filter(f => f !== 'logo'), 'logo-hint'] }
  })
}

// ---------- selection (pure code) ----------

// Sizes, formats and hashes of one photo share this key.
export function photoKey(url: string): string {
  let p = url
  try { p = decodeURIComponent(new URL(url).pathname) } catch { /* keep raw */ }
  const file = (p.split('/').pop() ?? p).toLowerCase().replace(/&quot;.*$/, '')
  return file.replace(/^(x?large|medium|lqip)_/, '').replace(/\.(jpe?g|png|webp|avif|gif)$/, '').replace(/(_[a-z0-9]{7})$/, '').replace(/-(scaled|\d{2,4}x\d{2,4}|\d{2,4}[wh]|[0-9a-f]{8})/g, '')
}

const ratioOf = (v: PhotoVerdict): number => (v.width && v.height ? v.width / v.height : 0)
const drop = (v: PhotoVerdict, role: string, why: string): TrailEntry =>
  ({ stage: 'photos', at: new Date().toISOString(), kind: 'drop', message: `${role}: ${why}`, data: { url: v.url, kindVerdict: v.kind } })
const decide = (message: string, v: PhotoVerdict): TrailEntry =>
  ({ stage: 'photos', at: new Date().toISOString(), kind: 'decision', message, data: { url: v.url, reason: v.reason } })

// Why a verdict cannot be used at all, or null.
function unusable(v: PhotoVerdict): string | null {
  if (!OWN_KINDS.has(v.kind)) return `kind ${v.kind} is never used (${v.reason})`
  if (!v.alt) return 'no alt text'
  return null
}

// Why a verdict cannot be the hero, or null. A near-square photo may still crop to
// a wide band when its subject sits in the middle row.
export function heroBlock(v: PhotoVerdict): string | null {
  if (!v.heroSuitable) return `not hero suitable (${v.reason})`
  if (!v.width || !v.height) return 'size unknown'
  if (v.width < HERO_MIN_WIDTH) return `${v.width}px wide, hero needs ${HERO_MIN_WIDTH}`
  const r = ratioOf(v)
  if (r >= HERO_MIN_RATIO) return null
  return r >= 1 && v.focal.y === 'middle' ? null : `ratio ${r.toFixed(2)} is below ${HERO_MIN_RATIO} and the subject is not in the middle row`
}

// Bigger and wider first, A4 order breaks ties (sort is stable).
// Kind and subject matter count too: a treatment or work photo sells the business better than a group shot outside the building.
const KIND_BONUS: Partial<Record<PhotoVerdict['kind'], number>> = { 'own-work': 8, premises: 4, team: 2 }
const EXTERIOR = /\b(exterior|outside|outdoors?|storefront|building|siding|entrance|facade|parking)\b/i
const subjectScore = (v: PhotoVerdict): number => (KIND_BONUS[v.kind] ?? 0) - (EXTERIOR.test(v.alt) ? 6 : 0)
const heroScore = (v: PhotoVerdict): number => subjectScore(v) + Math.min(v.width ?? 0, 2500) / 100 + (ratioOf(v) >= 1.5 && ratioOf(v) <= 2.3 ? 10 : ratioOf(v) >= HERO_MIN_RATIO ? 5 : 0)

export function selectPhotos(verdicts: PhotoVerdict[]): Selection {
  const trail: TrailEntry[] = []
  const seen = new Set<string>()
  const usable: PhotoVerdict[] = []
  for (const v of verdicts) {
    const why = unusable(v) ?? (seen.has(photoKey(v.url)) ? 'same photo as one already kept' : null)
    if (why) { trail.push(drop(v, 'excluded', why)); continue }
    seen.add(photoKey(v.url))
    usable.push(v)
  }
  const eligible = usable.filter(v => !heroBlock(v)).sort((a, b) => heroScore(b) - heroScore(a))
  const hero = eligible[0] ?? null
  usable.filter(v => v !== hero && heroBlock(v)).forEach(v => trail.push(drop(v, 'hero', heroBlock(v) ?? '')))
  eligible.slice(1).forEach(v => trail.push(drop(v, 'hero', 'a better hero was chosen')))
  if (hero) trail.push(decide('hero chosen', hero))
  const supporting: PhotoVerdict[] = []
  for (const v of usable) {
    if (v === hero) continue
    const why = (v.width ?? 0) < SUPPORT_MIN_WIDTH ? `${v.width ?? 'unknown'}px wide, supporting needs ${SUPPORT_MIN_WIDTH}` : supporting.length >= MAX_SUPPORTING ? `more than ${MAX_SUPPORTING} supporting photos` : null
    if (why) trail.push(drop(v, 'supporting', why))
    else { supporting.push(v); trail.push(decide('supporting chosen', v)) }
  }
  return { hero, supporting, trail }
}
