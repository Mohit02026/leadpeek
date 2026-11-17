import type { DesignBrief, Facts } from '../types'
import { HERO_MIN_WIDTH } from '../classifyPhotos'
import { bySeed } from './seed'

// Hero archetypes are owned by code: the director picks one and adapts it to
// the client and its references; it never invents a composition. Each entry
// says what it demands, so code can drop the ones a client cannot feed.

export type PhotoNeed = 'hero' | 'hero+supporting' | 'none'

export interface Archetype {
  id: string
  name: string
  composition: string
  photo: PhotoNeed
  demands: string
  failsWhen: string
  // Extra content gate beyond photos; returns why the client cannot feed it, or null.
  content?: (f: Facts) => string | null
}

const atLeast = (n: number, label: string, count: (f: Facts) => number) => (f: Facts): string | null =>
  count(f) >= n ? null : `needs at least ${n} ${label} (has ${count(f)})`

export const ARCHETYPES: readonly Archetype[] = [
  { id: 'full-bleed-panel', name: 'Full-bleed photo with solid panel', photo: 'hero',
    composition: 'The hero photo runs edge to edge at fold height; the H1, one line and the phone sit on a solid-colour panel that overlaps one lower corner of the photo.',
    demands: 'one wide own photo with a plain side or band where the panel can sit without covering the subject', failsWhen: 'the panel covers a face or the key subject; a gradient scrim replaces the panel' },
  { id: 'split-oversized-crop', name: 'Asymmetric split with oversized crop', photo: 'hero',
    composition: 'A 5/7 split: type in the narrow column on the ground colour, the photo cropped tight and bleeding off the page edge in the wide column, taller than the type block.',
    demands: 'one own photo whose subject survives a tight crop', failsWhen: 'the split is 50/50 with a framed photo (the default split hero)' },
  { id: 'inset-caption', name: 'Editorial inset photo with caption', photo: 'hero',
    composition: 'The photo sits inset inside the page margins at a fixed aspect, a small caption line under it, and the H1 below the photo, left on the text edge.',
    demands: 'one own photo that reads on its own; a factual caption (place or service)', failsWhen: 'the H1 is small against the photo; the caption is marketing copy' },
  { id: 'framed-colour-field', name: 'Photo framed on a colour field', photo: 'hero',
    composition: 'A flat colour field fills the fold; the photo hangs in it like a print on a wall, off-centre, with the H1 set on the field beside or under it.',
    demands: 'one own photo and an accent or field colour taken from that photo', failsWhen: 'the field colour clashes with the photo; the photo is too small to read at 1440' },
  { id: 'centred-object', name: 'One centred object on a wide ground', photo: 'hero',
    composition: 'One photo, centred and moderately sized, surrounded by wide empty ground; a short centred H1 above it and the phone under it. Confidence comes from emptiness.',
    demands: 'one own photo of a single clear subject', failsWhen: 'the fold fills with extra text, badges or buttons' },
  { id: 'collage-grid', name: 'Collage grid of own photos', photo: 'hero+supporting',
    composition: 'Three to five own photos of different sizes on a loose grid; the H1 occupies one grid cell as type on the ground colour.',
    demands: 'a hero photo plus at least 2 supporting photos of real work', failsWhen: 'the photos are the same size (a gallery strip); stock fills a gap' },
  { id: 'type-poster-figure', name: 'Type poster with drawn figure', photo: 'none',
    composition: 'A poster-like fold: the H1 large on a flat ground, with one simple drawn line figure of the trade object (no people) beside or under it, the phone as plain text.',
    demands: 'a short H1 that names the service and city; a trade object that can be drawn as a single-line figure', failsWhen: 'the figure is decoration with no tie to the trade; more than one figure' },
  { id: 'oversized-wordmark', name: 'Oversized wordmark', photo: 'none',
    composition: 'The business name set edge to edge as a wordmark across the fold, with the H1 (service and city) as a smaller line under it and the phone at the right edge.',
    demands: 'a business name of at most about 20 characters', failsWhen: 'the name is long and wraps to three lines; the H1 is lost under the wordmark',
    content: (f) => (f.business.name.value.length <= 24 ? null : `business name is ${f.business.name.value.length} characters, too long for a wordmark`) },
  { id: 'index-list', name: 'Index-led hero', photo: 'none',
    composition: 'The fold is an index: a short H1 at the top, then the services as a numbered list of large links running down the page, each row a full-width line target.',
    demands: 'at least 4 named services', failsWhen: 'rows are cards; the list repeats the services section below', content: atLeast(4, 'services', f => f.services.length) },
  { id: 'stacked-bands', name: 'Stacked statement bands', photo: 'none',
    composition: 'Two or three full-width bands of different flat colours stacked in the fold, each carrying one short factual statement (service, area, phone).',
    demands: 'three short facts: a service line, an area or city line, the phone', failsWhen: 'every later section also becomes a band; the statements are slogans' },
  { id: 'spec-sheet', name: 'Spec-sheet hero', photo: 'none',
    composition: 'A large name and H1 on the left; on the right a labelled table of facts (hours, area, phone, address or licence) set like a product spec sheet.',
    demands: 'at least 3 of hours, areas, phone, address, license', failsWhen: 'the table invents fields; labels outnumber values',
    content: (f) => { const n = [f.hours.length > 0, f.areas.length > 0, !!f.phone, !!f.address, !!f.license].filter(Boolean).length; return n >= 3 ? null : `needs 3 of hours, areas, phone, address, license (has ${n})` } },
  { id: 'quote-led', name: 'Review quote as the statement', photo: 'none',
    composition: 'One real review quote set large as the fold statement with its author, the H1 as a smaller line above it and the phone below.',
    demands: 'at least 1 real review with a short quotable sentence', failsWhen: 'the quote is shortened into a claim; a rating is invented', content: atLeast(1, 'reviews', f => f.reviews.length) },
  { id: 'area-wall', name: 'Typographic wall of areas', photo: 'none',
    composition: 'The H1 first, then the service-area names set as a dense typographic wall in two weights, the client city in the heavier weight, the phone under the wall.',
    demands: 'at least 3 named service areas', failsWhen: 'areas are invented to fill the wall', content: atLeast(3, 'service areas', f => f.areas.length) },
]

export const archetypeById = (id: string): Archetype | undefined => ARCHETYPES.find(a => a.id === id)

// Reads the id from "id: adaptation" (the brief's heroArchetype format).
export const archetypeIdOf = (text: string): string => text.split(':')[0].trim().toLowerCase()

function photoBlock(a: Archetype, f: Facts): string | null {
  if (a.photo === 'none') return null
  const h = f.photos.hero
  if (!h || !h.heroSuitable) return 'needs a hero-suitable own photo; the client has none'
  if ((h.width ?? 0) < HERO_MIN_WIDTH) return `needs a hero photo at least ${HERO_MIN_WIDTH}px wide (have ${h.width ?? 'unknown'})`
  if (a.photo === 'hero+supporting' && f.photos.supporting.length < 2) return `needs 2 supporting photos (have ${f.photos.supporting.length})`
  return null
}

// Why this client cannot feed the archetype, or null when it can.
export function infeasible(a: Archetype, f: Facts): string | null {
  return photoBlock(a, f) ?? a.content?.(f) ?? null
}

export function recentArchetypes(recent: DesignBrief[]): Set<string> {
  return new Set(recent.map(b => (b.heroArchetype ? archetypeIdOf(b.heroArchetype) : '')).filter(Boolean))
}

export const OFFER_MAX = 5

export interface ArchetypeOffer { offered: Archetype[]; dropped: Array<{ id: string; reason: string }> }

// Feasible, not used by a recent brief of the trade; photo-led first when the
// client has a usable hero photo, type-led first otherwise; the seed breaks ties.
export function offerArchetypes(f: Facts, recent: DesignBrief[], seed: string): ArchetypeOffer {
  const used = recentArchetypes(recent)
  const dropped: ArchetypeOffer['dropped'] = []
  const pool = ARCHETYPES.filter(a => {
    const why = infeasible(a, f) ?? (used.has(a.id) ? 'used by a recent brief of this trade' : null)
    if (why) dropped.push({ id: a.id, reason: why })
    return !why
  })
  const photoLed = pool.some(a => a.photo !== 'none')
  const order = bySeed(seed)
  pool.sort((a, b) => Number(photoLed && b.photo !== 'none') - Number(photoLed && a.photo !== 'none') || order(a.id, b.id))
  for (const a of pool.slice(OFFER_MAX)) dropped.push({ id: a.id, reason: 'ranked below the offer cut for this client' })
  return { offered: pool.slice(0, OFFER_MAX), dropped }
}
