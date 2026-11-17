import type { Facts } from '../types'
import { addressView, phoneDisplay, phoneHref, photos } from './facts'
import type { Row } from './types'

// The facts subset one section-map row may use, as plain JSON for the prompt.
// Reviews and services are passed whole and verbatim; the builder copies them.

type View = Record<string, unknown>

function services(f: Facts): View[] {
  return f.services.map(s => ({ name: s.value.name, ...(s.value.description ? { description: s.value.description } : {}), ...(s.value.url ? { url: s.value.url } : {}) }))
}

function reviews(f: Facts): View[] {
  return f.reviews.map(r => ({ author: r.value.author, text: r.value.text, ...(r.value.rating ? { rating: r.value.rating } : {}) }))
}

export function factValue(f: Facts, key: string): unknown {
  switch (key) {
    case 'business.name': return f.business.name.value
    case 'business.city': return f.business.city
    case 'phone': return f.phone ? { display: phoneDisplay(f), href: phoneHref(f) } : null
    case 'otherPhones': return f.otherPhones.map(p => p.value)
    case 'email': return f.email ? { display: f.email.value, href: `mailto:${f.email.value}` } : null
    case 'address': return addressView(f)
    case 'hours': return f.hours.map(h => h.value)
    case 'rating': return f.rating ? { value: f.rating.value.toFixed(1), source: f.rating.source, quote: f.rating.quote ?? null } : null
    case 'reviewCount': return f.reviewCount ? { value: f.reviewCount.value, source: f.reviewCount.source, quote: f.reviewCount.quote ?? null } : null
    case 'reviews': return reviews(f)
    case 'services': return services(f)
    case 'areas': return f.areas.map(a => a.value)
    case 'socials': return f.socials.map(s => s.value)
    case 'tagline': return f.tagline?.value ?? null
    case 'license': return f.license?.value ?? null
    case 'photos.hero': return photos(f).filter(p => p.role === 'hero')
    case 'photos.supporting': return photos(f).filter(p => p.role === 'supporting')
    default: return null
  }
}

// Social links are code-owned (icon links); the model only places the slot.
function socialsNote(f: Facts): string | null {
  return f.socials.length ? `${f.socials.length} profile(s); code inserts them as icon links where you put <div data-slot="socials"></div>. Do not write social links yourself.` : null
}

// The row's own keys, plus name, phone and city on every row so the business
// is named and the call action reads the same everywhere.
export function rowFacts(f: Facts, row: Row): View {
  const keys = [...new Set(['business.name', 'business.city', 'phone', ...row.facts])]
  const out: View = { trade: f.business.trade, site: f.business.url }
  for (const k of keys) {
    const v = k === 'socials' ? socialsNote(f) : factValue(f, k)
    if (v !== null && !(Array.isArray(v) && v.length === 0)) out[k] = v
  }
  return out
}

// Facts the hero call needs for the header and hero rows together.
export function heroFacts(f: Facts, header: Row | undefined, hero: Row): View {
  const merged: Row = { ...hero, facts: [...new Set([...(header?.facts ?? []), ...hero.facts, 'services', 'areas'])] }
  return rowFacts(f, merged)
}
