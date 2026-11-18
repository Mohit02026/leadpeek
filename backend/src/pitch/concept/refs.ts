import type { Facts, PhotoVerdict } from '../types'

// What a concept brief may point at. Every fact and photo gets a short ref ("service:2", "photo:1"); the model
// binds sections to refs, never to free text, so code can check that every binding is real.

export interface MenuItem { ref: string; kind: string; text: string }

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

export function factMenu(f: Facts): MenuItem[] {
  const h = f.highlights
  const items: MenuItem[] = []
  const add = (ref: string, kind: string, text: string): void => { items.push({ ref, kind, text }) }
  if (f.phone) add('phone', 'contact', f.phone.value)
  if (f.address) add('address', 'contact', [f.address.value.line, f.address.value.city, f.address.value.region].filter(Boolean).join(', '))
  if (f.hours.length) add('hours', 'contact', f.hours.map(x => x.value).join('; '))
  if (f.tagline) add('tagline', 'brand', f.tagline.value)
  if (f.license) add('license', 'proof', f.license.value)
  if (f.rating) add('rating', 'proof', `${f.rating.value} stars${f.reviewCount ? ` from ${f.reviewCount.value} Google reviews` : ''}`)
  if (h?.founded) add('founded', 'proof', `trading since ${h.founded.value}`)
  f.services.forEach((s, i) => add(`service:${i}`, 'service', s.value.description ? `${s.value.name}: ${clip(s.value.description, 100)}` : s.value.name))
  f.reviews.forEach((r, i) => add(`review:${i}`, 'review', `${r.value.author}: "${clip(r.value.text, 110)}"`))
  f.areas.forEach((a, i) => add(`area:${i}`, 'area', a.value))
  h?.credentials.forEach((c, i) => add(`credential:${i}`, 'proof', c.value))
  h?.team.forEach((t, i) => add(`team:${i}`, 'people', `${t.value.name}, ${t.value.role}`))
  h?.offers.forEach((o, i) => add(`offer:${i}`, 'offer', o.value))
  h?.differentiators.forEach((d, i) => add(`differentiator:${i}`, 'proof', d.value))
  return items
}

export interface PhotoItem { ref: string; photo: PhotoVerdict }

export function photoMenu(f: Facts): PhotoItem[] {
  const all = [...(f.photos.hero ? [f.photos.hero] : []), ...f.photos.supporting]
  return all.map((photo, i) => ({ ref: `photo:${i}`, photo }))
}

export const photoLine = (p: PhotoItem): string =>
  `${p.ref}: ${p.photo.kind}${p.photo.heroSuitable ? ', hero-suitable' : ''}, ${p.photo.width ?? '?'}x${p.photo.height ?? '?'}, "${clip(p.photo.alt, 90)}"`

export const menuLine = (m: MenuItem): string => `${m.ref} [${m.kind}] ${clip(m.text, 150)}`
