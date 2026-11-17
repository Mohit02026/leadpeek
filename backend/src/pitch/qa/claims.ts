import type { EvalFailure, Facts } from '../types'
import { visibleText } from '../../lib/pitchQa'
import { decode, fail, last10 } from './context'
import { claimKey, parseHours, specClaim } from './hours'

// Functional test, "repeated claims agree" (qa-environment.md): every phone, email and
// opening-hours string on the page, in the body, the meta tags and the JSON-LD, must
// equal the Facts value. Plus: no JSON-LD property the Facts cannot support.

export function jsonLdBlocks(html: string): string[] {
  return [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1])
}

function metaContent(html: string, name: string): string {
  return decode(new RegExp(`<meta[^>]+name=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i').exec(html)?.[1] ?? '')
}

function corpus(html: string): string {
  const title = decode(/<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '')
  return [decode(visibleText(html)), title, metaContent(html, 'description')].join(' \n ')
}

const PHONE = /(?:\+?1[ .-])?(?:\(\d{3}\)\s?|\d{3}[ .-])\d{3}[ .-]\d{4}/g
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g

function phoneFailures(html: string, f: Facts): EvalFailure[] {
  const phones = [f.phone, ...f.otherPhones].filter((p): p is NonNullable<typeof p> => p !== null)
  const allowed = new Set(phones.map(p => last10(p.value)))
  const found = new Map<string, string>()
  for (const m of corpus(html).matchAll(PHONE)) found.set(last10(m[0]), m[0])
  for (const m of html.matchAll(/href=["']tel:([^"']*)["']/gi)) found.set(last10(m[1]), `tel:${m[1]}`)
  for (const b of jsonLdBlocks(html)) for (const m of b.matchAll(/"telephone"\s*:\s*"([^"]*)"/g)) found.set(last10(m[1]), `JSON-LD ${m[1]}`)
  return [...found].filter(([k]) => !allowed.has(k)).map(([, shown]) => fail('claim-phone', 'block', `phone "${shown}" is not the Facts phone (${f.phone?.value ?? 'none'})`))
}

function emailFailures(html: string, f: Facts): EvalFailure[] {
  const allowed = f.email?.value.toLowerCase()
  const found = new Set<string>()
  for (const m of corpus(html).matchAll(EMAIL)) found.add(m[0].toLowerCase())
  for (const m of html.matchAll(/href=["']mailto:([^"'?]*)/gi)) found.add(m[1].toLowerCase())
  return [...found].filter(e => e !== allowed).map(e => fail('claim-email', 'block', `email "${e}" is not the Facts email (${allowed ?? 'none'})`))
}

function factHours(f: Facts): Set<string> {
  return new Set(f.hours.flatMap(h => parseHours(h.value)).map(claimKey))
}

function hourFailures(html: string, f: Facts): EvalFailure[] {
  const allowed = factHours(f)
  const out = parseHours(corpus(html)).filter(c => !allowed.has(claimKey(c)))
  return out.map(c => fail('claim-hours', 'block', `opening hours on the page (days ${c.days}, ${c.open / 60}h to ${c.close / 60}h) are not in Facts hours: ${f.hours.map(h => h.value).join('; ') || 'none'}`))
}

type Json = Record<string, unknown>
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined ? [] : [v])
const nameOf = (v: unknown): string => String(typeof v === 'object' && v ? (v as Json).name ?? '' : v).trim().toLowerCase()

function nodes(value: unknown): Json[] {
  if (Array.isArray(value)) return value.flatMap(nodes)
  if (typeof value !== 'object' || !value) return []
  const o = value as Json
  return [o, ...nodes(o['@graph'])]
}

// Property -> does Facts hold what it would claim?
const SUPPORT: Record<string, (f: Facts) => boolean> = {
  telephone: f => f.phone !== null, email: f => f.email !== null, address: f => f.address !== null,
  openingHoursSpecification: f => f.hours.length > 0, openingHours: f => f.hours.length > 0,
  areaServed: f => f.areas.length > 0, sameAs: f => f.socials.length > 0,
  aggregateRating: f => f.rating !== null && f.reviewCount !== null, review: f => f.reviews.length > 0,
}
const NEUTRAL = new Set(['@context', '@type', '@id', 'name', 'url', 'description', 'mainEntityOfPage', 'mainEntity', 'itemListElement', 'breadcrumb', 'potentialAction', 'inLanguage', 'isPartOf', 'knowsAbout', 'hasOfferCatalog', 'makesOffer'])
const NEVER = new Set(['priceRange', 'geo', 'foundingDate', 'numberOfEmployees', 'award', 'hasMap', 'paymentAccepted', 'currenciesAccepted', 'slogan', 'image', 'logo', 'photo'])

function addressProblems(addr: unknown, f: Facts): string[] {
  const a = (addr ?? {}) as Json
  const want = f.address?.value
  if (!want) return []
  const eq = (x: unknown, y?: string): boolean => x === undefined || (y !== undefined && String(x).toLowerCase() === y.toLowerCase())
  const out: string[] = []
  if (!eq(a.addressLocality, want.city)) out.push(`addressLocality "${a.addressLocality}" is not "${want.city}"`)
  if (!eq(a.addressRegion, want.region)) out.push(`addressRegion "${a.addressRegion}" is not "${want.region}"`)
  if (!eq(a.postalCode, want.postcode)) out.push(`postalCode "${a.postalCode}" is not "${want.postcode}"`)
  if (a.streetAddress !== undefined && !want.line.toLowerCase().includes(String(a.streetAddress).toLowerCase())) out.push(`streetAddress "${a.streetAddress}" is not in Facts "${want.line}"`)
  return out
}

function nodeProblems(n: Json, f: Facts): Array<[string, string]> {
  const out: Array<[string, string]> = []
  for (const key of Object.keys(n)) {
    if (NEUTRAL.has(key)) continue
    if (NEVER.has(key)) out.push([key, `"${key}" has no source in Facts`])
    else if (SUPPORT[key] && !SUPPORT[key](f)) out.push([key, `"${key}" is claimed but Facts has no matching value`])
    else if (!SUPPORT[key]) out.push([key, `unknown property "${key}"`])
  }
  const areas = new Set(f.areas.map(a => a.value.toLowerCase()))
  for (const a of asList(n.areaServed)) if (areas.size && !areas.has(nameOf(a))) out.push(['areaServed', `areaServed "${nameOf(a)}" is not in Facts areas`])
  for (const p of addressProblems(n.address, f)) out.push(['address', p])
  for (const s of asList(n.openingHoursSpecification)) {
    const o = (s ?? {}) as Json
    const c = specClaim(o.dayOfWeek, o.opens, o.closes)
    if (!c || !factHours(f).has(claimKey(c))) out.push(['openingHoursSpecification', 'an openingHoursSpecification entry does not match Facts hours'])
  }
  return out
}

export function jsonLdFailures(html: string, f: Facts): EvalFailure[] {
  const out: EvalFailure[] = []
  for (const raw of jsonLdBlocks(html)) {
    let parsed: unknown
    try { parsed = JSON.parse(raw) } catch (e) { out.push(fail('seo-jsonld', 'block', `JSON-LD does not parse: ${(e as Error).message}`, { selector: 'script[type="application/ld+json"]' })); continue }
    for (const n of nodes(parsed)) {
      for (const [key, msg] of nodeProblems(n, f)) {
        const unknown = msg.startsWith('unknown')
        out.push(fail('jsonld-unsourced', unknown ? 'warn' : 'block', `JSON-LD ${msg}`, { selector: `jsonld.${key}` }))
      }
    }
  }
  return out
}

export function claimFailures(html: string, f: Facts): EvalFailure[] {
  return [...phoneFailures(html, f), ...emailFailures(html, f), ...hourFailures(html, f), ...jsonLdFailures(html, f)]
}
