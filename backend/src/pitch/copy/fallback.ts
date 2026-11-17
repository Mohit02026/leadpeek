import type { Facts } from '../types'
import { findBannedClaims } from './bannedClaims'
import { wordCount } from './rules'

// Plain lines built only from Facts, used when the model's copy fails
// validation twice. Every figure and name is a Facts value; nothing is
// described beyond what Facts states.

export interface FallbackLines { heroLine: string; metaDescription: string; ctaLabel: string; sectionIntros: Record<string, string> }

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
const article = (s: string): string => (/^[aeiou]/i.test(s) ? 'an' : 'a')
const list = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
// A service or tagline that itself carries a banned claim is left out, even though Facts says it.
const clean = (s: string): boolean => findBannedClaims(s, { hasLicense: false, claimText: '' }).length === 0

interface Basics { name: string; trade: string; city: string; region: string; phone: string; email: string }

function basics(f: Facts): Basics {
  return {
    name: f.business.name.value, trade: f.business.trade.trim().toLowerCase(), city: f.business.city.trim(),
    region: f.address?.value.region?.trim() ?? '', phone: f.phone?.value ?? '', email: f.email?.value ?? '',
  }
}

const place = (b: Basics): string => (b.city ? ` in ${b.city}${b.region ? `, ${b.region}` : ''}` : '')

function heroLine(b: Basics): string {
  return b.trade ? `${cap(b.trade)}${place(b)}` : `${b.name}${place(b)}`
}

function metaDescription(f: Facts, b: Basics): string {
  const base = `${b.name}: ${b.trade || 'local business'}${place(b)}.`
  const extras = [b.phone ? `Call ${b.phone}.` : '', f.hours[0] ? `Hours: ${f.hours[0].value}.` : '']
  return extras.reduce((s, e) => (e && `${s} ${e}`.length <= 155 ? `${s} ${e}` : s), base)
}

function ctaLabel(b: Basics): string {
  const call = `Call ${b.phone}`
  if (b.phone) return wordCount(call) <= 4 ? call : 'Call us'
  return b.email ? 'Email us' : 'Contact us'
}

function contactLine(b: Basics): string {
  if (b.phone) return `Call ${b.phone}${b.email ? ` or write to ${b.email}` : ''}.`
  return b.email ? `Write to ${b.email}.` : `Contact ${b.name}${place(b)}.`
}

function aboutLine(f: Facts, b: Basics): string {
  const base = b.trade ? `${b.name} is ${article(b.trade)} ${b.trade}${place(b)}.` : `${b.name}${place(b)}.`
  const tag = f.tagline?.value.trim()
  return tag && clean(tag) && wordCount(`${base} ${tag}`) <= 45 ? `${base} ${tag}` : base
}

export function fallbackLines(facts: Facts): FallbackLines {
  const b = basics(facts)
  const services = facts.services.map(s => s.value.name).filter(n => clean(n) && wordCount(n) <= 6).slice(0, 3)
  const areas = facts.areas.map(a => a.value).filter(a => wordCount(a) <= 4).slice(0, 6)
  const rated = facts.rating && facts.reviewCount ? `Rated ${facts.rating.value} from ${facts.reviewCount.value} reviews.` : ''
  const generic = `${b.name}${place(b)}.`
  return {
    heroLine: heroLine(b),
    metaDescription: metaDescription(facts, b),
    ctaLabel: ctaLabel(b),
    sectionIntros: {
      proof: rated || generic,
      services: services.length ? `${b.name} offers ${list(services)}.` : `Call ${b.name} to talk through the work you need.`,
      reviews: facts.reviews.length ? `What customers wrote about ${b.name}.` : rated || generic,
      areas: `${b.name} works in ${areas.length ? list(areas) : b.city || 'the local area'}.`,
      about: aboutLine(facts, b),
      gallery: `Photos from ${b.name}.`,
      contact: contactLine(b),
      faq: b.phone ? `Questions about the work? Call ${b.phone}.` : `Questions about the work? Contact ${b.name}.`,
    },
  }
}
