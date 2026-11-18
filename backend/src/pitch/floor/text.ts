import type { Facts } from '../types'
import { BANNED_COPY } from '../../lib/pitchQa'
import { secureSocial } from '../seo/urls'

// Plain-text helpers for the floor page: escaping, the title / H1 / meta
// pattern, the address rule and the few deterministic lines. Nothing here
// invents a fact; every value comes from Facts.

// Text nodes: only what HTML needs. A bare ampersand before a space or punctuation is valid and
// is kept as typed, because the QA readers drop entity references (an escaped ampersand would
// vanish from a review and fail the verbatim test). Quotes need no escaping outside attributes.
export const esc = (s: string): string =>
  s.replace(/&(?=[A-Za-z0-9#])/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

// Attribute values.
export const attr = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
export const article = (word: string): string => (/^[aeiou]/i.test(word) ? 'an' : 'a')
export const words = (s: string): number => s.split(/\s+/).filter(Boolean).length

export const trade = (f: Facts): string => f.business.trade.trim().toLowerCase() || 'local business'
export const bizName = (f: Facts): string => f.business.name.value.trim()
export const bizCity = (f: Facts): string => f.business.city.trim()

export function joinPlaces(places: string[]): string {
  if (places.length < 2) return places.join('')
  return `${places.slice(0, -1).join(', ')} & ${places[places.length - 1]}`
}

// City first, then the listed areas that are not the city, in the order Facts gives them.
function placesFor(f: Facts, max: number): string[] {
  const city = bizCity(f)
  const seen = new Set([city.toLowerCase()])
  const extra = f.areas.map(a => a.value.trim()).filter(a => a && !seen.has(a.toLowerCase()) && seen.add(a.toLowerCase()))
  return [city, ...extra].filter(Boolean).slice(0, max)
}

// "<Trade> in <city and top areas>", as many areas as fit the length.
export function h1Text(f: Facts, limit = 46): string {
  const head = `${cap(trade(f))} in `
  for (let n = 3; n >= 1; n--) {
    const line = head + joinPlaces(placesFor(f, n))
    if (line.length <= limit || n === 1) return line
  }
  return head
}

// "<H1> | <name>" within 60 characters; with a long name the name leads.
export function titleText(f: Facts): string {
  const name = bizName(f)
  for (let n = 3; n >= 1; n--) {
    const t = `${cap(trade(f))} in ${joinPlaces(placesFor(f, n))} | ${name}`
    if (t.length <= 60) return t
  }
  const withCity = `${name} | ${bizCity(f)}`
  return withCity.length <= 60 ? withCity : name.slice(0, 60).trim()
}

export function metaText(f: Facts): string {
  let out = `${bizName(f)}: ${trade(f)} in ${placesFor(f, 2).join(' and ')}.`
  const names = f.services.slice(0, 3).map(s => s.value.name).join(', ')
  const extras = [f.phone ? `Call ${f.phone.value}.` : '', f.hours[0] ? `${f.hours[0].value}.` : '', names ? `Services: ${names}.` : '', 'See services, hours and how to get in touch.']
  for (const e of extras) if (e && `${out} ${e}`.length <= 155) out = `${out} ${e}`
  return out.length <= 155 ? out : `${out.slice(0, 152).trim()}...`
}

// US numbers get +1, anything else keeps its digits.
export function telHref(phone: string): string {
  const d = phone.replace(/\D/g, '')
  const intl = phone.trim().startsWith('+') || d.length > 10 ? d : `1${d}`
  return `tel:+${intl}`
}

// A button label of at most four words (B5 limit); long numbers fall back to "Call us".
export const callLabel = (phone: string): string => (words(phone) <= 2 ? `Call ${phone}` : 'Call us')

// The street is shown unless Facts logs an address conflict that Google did not settle.
export function addressHidden(f: Facts): boolean {
  const open = f.conflicts.some(c => /address/i.test(c.field))
  return open && f.address?.source !== 'google'
}

export interface AddressView { street: string | null; locality: string; full: string }

export function addressView(f: Facts): AddressView {
  const a = f.address?.value
  const city = a?.city?.trim() || bizCity(f)
  const tail = [a?.region?.trim(), a?.postcode?.trim()].filter(Boolean).join(' ')
  const locality = [city, tail].filter(Boolean).join(', ')
  const street = a && !addressHidden(f) ? a.line.trim() : null
  return { street, locality, full: street ? `${street}, ${locality}` : locality }
}

export function ratingLine(f: Facts): string | null {
  if (!f.rating || f.rating.source === 'ai') return null
  const where = f.rating.source === 'google' ? 'on Google' : 'as published on the current site'
  return `${f.rating.value.toFixed(1)} rating ${where}`
}

export function reviewCountLine(f: Facts): string | null {
  if (!f.reviewCount || f.reviewCount.source === 'ai') return null
  return `${f.reviewCount.value} ${f.reviewCount.source === 'google' ? 'Google ' : ''}reviews`
}

// Marketing phrases the QA gate blocks (BANNED_COPY plus the anti-AI phrase list). Client text
// that carries one is left off the page instead of failing the whole page.
const PHRASES = /take it to the next level|world[- ]class|one[- ]stop[- ]shop|cutting[- ]edge|state[- ]of[- ]the[- ]art|game[- ]chang|best[- ]in[- ]class|unparalleled|passionate about/i
export const bannedPhrase = (s: string): boolean => BANNED_COPY.test(s) || PHRASES.test(s)

const PLAIN_TAGLINE = /^[^#!]{12,160}$/

// The client's own tagline, only when it reads as a plain sentence.
export function plainTagline(f: Facts): string | null {
  const t = f.tagline?.value.trim() ?? ''
  return PLAIN_TAGLINE.test(t) && !bannedPhrase(t) ? t : null
}

export const hostOf = (url: string): string => {
  try { return new URL(url).host.replace(/^www\./, '') } catch { return url }
}

const NETWORKS: Array<[RegExp, string]> = [
  [/facebook\.com/i, 'Facebook'], [/instagram\.com/i, 'Instagram'], [/youtube\.com|youtu\.be/i, 'YouTube'],
  [/tiktok\.com/i, 'TikTok'], [/linkedin\.com/i, 'LinkedIn'], [/(twitter|x)\.com/i, 'Twitter'],
  [/yelp\.com/i, 'Yelp'], [/pinterest\.com/i, 'Pinterest'],
]

export function networkName(url: string): string | null {
  return NETWORKS.find(([re]) => re.test(url))?.[1] ?? null
}

// The social links the floor page shows: https, one per network. The JSON-LD sameAs lists the
// same set, so every sameAs URL is also a link on the page.
export function floorSocials(f: Facts): Array<{ url: string; name: string }> {
  const all = f.socials.map(s => ({ url: secureSocial(s.value), name: networkName(s.value) })).filter((s): s is { url: string; name: string } => s.name !== null)
  return all.filter((s, i) => all.findIndex(o => o.name === s.name) === i)
}
