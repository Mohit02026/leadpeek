import type { Facts } from '../types'
import { secureSocial } from '../seo/urls'
import { addressView, phoneDisplay } from './facts'

// JSON-LD for the business, built ONLY from Facts: no street number when the
// address is disputed, no rating unless it comes from Google, no image (C5 counts it unsourced), no price range,
// founding date or any property Facts does not hold.

// The trade is the lead's category as typed ("Plumber", "Med spa", "Veterinary hospital"), so it is matched by word part and
// without regard to case. First match wins, so the narrower names come before the broad ones. Anything else is a plain LocalBusiness.
const TYPES: Array<[RegExp, string]> = [
  [/electric/i, 'Electrician'], [/plumb/i, 'Plumber'], [/paint/i, 'HousePainter'], [/roof/i, 'RoofingContractor'],
  [/hvac|heating|cooling|air condition/i, 'HVACBusiness'], [/chiropract/i, 'Chiropractor'], [/dentist|dental|orthodont/i, 'Dentist'],
  [/veterinar|animal (?:hospital|clinic)|\bvet\b/i, 'VeterinaryCare'], [/locksmith/i, 'Locksmith'], [/florist/i, 'Florist'],
  [/attorney|lawyer|law firm/i, 'LegalService'], [/auto repair|mechanic|auto body/i, 'AutoRepair'],
  [/med(?:ical)? ?spa|massage/i, 'HealthAndBeautyBusiness'], [/\bspa\b/i, 'DaySpa'], [/nail/i, 'NailSalon'], [/salon|\bhair|barber/i, 'HairSalon'],
  [/photograph|event[- ]?planner/i, 'ProfessionalService'],
]

export const schemaType = (trade: string): string => TYPES.find(([re]) => re.test(trade))?.[1] ?? 'LocalBusiness'

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const CODES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']

function dayCode(word: string): string | null {
  const i = DAYS.indexOf(word.slice(0, 3).toLowerCase())
  return i < 0 ? null : CODES[i]
}

function days(part: string): string | null {
  const [a, b] = part.replace(/:$/, '').split(/\s*[-–]\s*/)
  const from = dayCode(a ?? '')
  if (!from) return null
  if (!b) return from
  const to = dayCode(b)
  return to ? `${from}-${to}` : null
}

function clock(t: string, meridiem: string | null): string | null {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(t.trim().replace(/\./g, ''))
  if (!m) return null
  const mer = (m[3] ?? meridiem ?? '').toLowerCase()
  // Without am/pm only a 24-hour "08:00" style time is unambiguous.
  if (!mer) return m[1].length === 2 && m[2] ? `${m[1]}:${m[2]}` : null
  const h = (Number(m[1]) % 12) + (mer === 'pm' ? 12 : 0)
  return `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`
}

function range(r: string): string | null {
  const [a, b] = r.split(/\s*[-–]\s*/)
  if (!a || !b) return null
  const endMer = /(am|pm)\s*$/i.exec(b.replace(/\./g, ''))?.[1] ?? null
  const start = clock(a, endMer), end = clock(b, null)
  return start && end ? `${start}-${end}` : null
}

// "Mon-Fri 8:00 am-5:00 pm" -> ["Mo-Fr 08:00-17:00"]; closed days and anything
// that does not parse cleanly give nothing (never a guess).
export function openingHours(lines: string[]): string[] | null {
  const out: string[] = []
  for (const line of lines) {
    const m = /^([A-Za-z]{3,9}(?:\s*[-–]\s*[A-Za-z]{3,9})?:?)\s+(.+)$/.exec(line.trim())
    if (!m) return null
    if (/closed/i.test(m[2])) continue
    const d = days(m[1])
    const ranges = m[2].split(/\s*[,;]\s*/).map(range)
    if (!d || ranges.some(r => r === null)) return null
    for (const r of ranges) out.push(`${d} ${r}`)
  }
  return out.length ? out : null
}

function address(f: Facts): Record<string, string> | null {
  const a = addressView(f)
  if (!a) return null
  const parts: Record<string, string> = { '@type': 'PostalAddress' }
  if (a.street) parts.streetAddress = a.street
  if (a.city) parts.addressLocality = a.city
  if (a.region) parts.addressRegion = a.region
  if (a.postcode) parts.postalCode = a.postcode
  return parts
}

export function businessJsonLd(f: Facts): Record<string, unknown> {
  const out: Record<string, unknown> = { '@context': 'https://schema.org', '@type': schemaType(f.business.trade), name: f.business.name.value, url: f.business.url }
  const phone = phoneDisplay(f)
  if (phone) out.telephone = phone
  if (f.email) out.email = f.email.value
  const addr = address(f)
  if (addr) out.address = addr
  const hours = openingHours(f.hours.map(h => h.value))
  if (hours) out.openingHours = hours
  if (f.areas.length) out.areaServed = f.areas.map(a => ({ '@type': 'Place', name: a.value }))
  if (f.socials.length) out.sameAs = f.socials.map(s => secureSocial(s.value))
  if (f.rating?.source === 'google' && f.reviewCount?.source === 'google') {
    out.aggregateRating = { '@type': 'AggregateRating', ratingValue: f.rating.value, reviewCount: f.reviewCount.value }
  }
  return out
}

export function jsonLdScript(f: Facts): string {
  return `<script type="application/ld+json">${JSON.stringify(businessJsonLd(f)).replace(/</g, '\\u003c')}</script>`
}
