import fs from 'node:fs'
import path from 'node:path'
import { extractContent } from '../../lib/siteContent'
import type { SiteContent } from '../../lib/siteContent'
import { addImages, distinctPhotos, extractImages, isStock, rankImages } from '../../lib/siteImages'
import type { ImageMap } from '../../lib/siteImages'
import type { Fixture, StageOutput } from './types'

// Today's extractor, replayed offline over the saved pages. The merge is a copy
// of the one in scripts/probeSite.ts (that file runs main() on import, so it
// cannot be imported); keep the two in step so the grades match the probe.

const uniq = <T,>(xs: T[], key: (x: T) => string) => { const s = new Set<string>(); return xs.filter(x => !s.has(key(x)) && s.add(key(x))) }

export function merge(a: SiteContent, b: SiteContent): SiteContent {
  return {
    ...a, name: a.name ?? b.name, address: a.address ?? b.address, rating: a.rating ?? b.rating,
    phones: [...new Set([...a.phones, ...b.phones])], emails: [...new Set([...a.emails, ...b.emails])], hours: a.hours.length ? a.hours : b.hours,
    socials: [...new Set([...a.socials, ...b.socials])].slice(0, 8), schemaTypes: [...new Set([...a.schemaTypes, ...b.schemaTypes])],
    services: a.services.length >= 4 ? a.services : uniq([...a.services, ...b.services], s => s.name.toLowerCase()).slice(0, 12),
    reviews: uniq([...a.reviews, ...b.reviews], r => r.text).slice(0, 12), cities: uniq([...a.cities, ...b.cities], c => c.name).slice(0, 14),
  }
}

const brandWords = (label: string) => label.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3)

// The probe sizes images over the network; offline there are no sizes, so only
// the parsing, same-host filter, stock filter and ranking run. That is enough
// to reproduce the "0 photos" result of the host filter (obstacle O9).
function photosOf(fx: Fixture, htmls: Array<{ url: string; html: string }>): StageOutput['photos'] {
  const host = new URL(fx.site).hostname
  const map: ImageMap = new Map()
  for (const p of htmls) addImages(map, extractImages(p.html, p.url), p.url, host)
  const ranked = rankImages(map, fx.site, brandWords(fx.label)).filter(i => !isStock(i) && i.score > 0)
  return distinctPhotos(ranked).slice(0, 6).map(i => ({ url: i.url, width: i.width, height: i.height }))
}

export function toOutput(c: SiteContent | null, photos: StageOutput['photos']): StageOutput {
  return {
    name: c?.name ?? null,
    phones: c?.phones ?? [],
    address: c?.address ?? null,
    hours: c?.hours ?? [],
    services: (c?.services ?? []).map(s => s.name),
    reviews: (c?.reviews ?? []).map(r => ({ author: r.author, text: r.text })),
    areas: (c?.cities ?? []).map(x => x.name),
    photos,
  }
}

export function loadHtml(fx: Fixture): Array<{ url: string; html: string }> {
  return fx.pages.map(p => ({ url: p.url, html: fs.readFileSync(path.join(fx.dir, 'pages', p.file), 'utf8') }))
}

export async function legacyStage(fx: Fixture): Promise<StageOutput> {
  const pages = loadHtml(fx)
  let content: SiteContent | null = null
  for (const p of pages) {
    const c = extractContent(p.html, p.url)
    content = content ? merge(content, c) : c
  }
  return toOutput(content, photosOf(fx, pages))
}
