import type { Facts, Tier } from '../types'

// What the section map may cite from Facts, and whether each key has content.
// A section may only promise content the facts half actually delivered.

export const FACT_KEYS = [
  'business.name', 'business.city', 'phone', 'otherPhones', 'email', 'address', 'hours', 'rating', 'reviewCount',
  'reviews', 'services', 'areas', 'socials', 'tagline', 'license', 'photos.hero', 'photos.supporting',
] as const
export type FactKey = typeof FACT_KEYS[number]

export const isFactKey = (k: string): k is FactKey => (FACT_KEYS as readonly string[]).includes(k)

function valueOf(f: Facts, key: FactKey): unknown {
  switch (key) {
    case 'business.name': return f.business.name.value
    case 'business.city': return f.business.city
    case 'photos.hero': return f.photos.hero
    case 'photos.supporting': return f.photos.supporting
    default: return f[key]
  }
}

export function hasFact(f: Facts, key: FactKey): boolean {
  const v = valueOf(f, key)
  if (v === null || v === undefined) return false
  if (Array.isArray(v)) return v.length > 0
  if (typeof v === 'string') return v.trim().length > 0
  return true
}

export const presentKeys = (f: Facts): FactKey[] => FACT_KEYS.filter(k => hasFact(f, k))

export const hasHeroPhoto = (f: Facts): boolean => f.photos.hero !== null
export const hasAnyPhoto = (f: Facts): boolean => f.photos.hero !== null || f.photos.supporting.length > 0

// Provisional tier until the tier stage (D1) exists: A = own hero photo,
// B = enough text facts for a type-led page, C = thin.
export function tierFor(f: Facts): Tier {
  if (hasHeroPhoto(f)) return 'A'
  return f.phone && f.services.length >= 3 ? 'B' : 'C'
}

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 3)}...` : s)

// Compact, deterministic view of Facts for the director prompt.
export function factsDigest(f: Facts): Record<string, unknown> {
  return {
    name: f.business.name.value, trade: f.business.trade, city: f.business.city, url: f.business.url,
    phone: f.phone?.value ?? null, email: f.email?.value ?? null,
    address: f.address ? [f.address.value.line, f.address.value.city, f.address.value.region].filter(Boolean).join(', ') : null,
    hours: f.hours.map(h => h.value),
    rating: f.rating?.value ?? null, reviewCount: f.reviewCount?.value ?? null,
    reviews: f.reviews.slice(0, 4).map(r => `${r.value.author}: ${clip(r.value.text, 120)}`),
    reviewsTotal: f.reviews.length,
    services: f.services.map(s => s.value.name),
    areas: f.areas.map(a => a.value),
    tagline: f.tagline?.value ?? null, license: f.license?.value ?? null,
    heroPhoto: f.photos.hero ? { alt: f.photos.hero.alt, kind: f.photos.hero.kind, focal: f.photos.hero.focal, width: f.photos.hero.width, height: f.photos.hero.height } : null,
    supportingPhotos: f.photos.supporting.map(p => ({ alt: p.alt, kind: p.kind })),
    conflicts: f.conflicts.map(c => `${c.field}: ${c.reason}`),
    unknowns: f.unknowns,
  }
}
