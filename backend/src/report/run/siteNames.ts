import type { HardFacts } from '../../pitch/hardFacts'

// What the business's own home page says about who it is, used to search Google Maps when the bare website address found no
// profile and nothing was typed: names (JSON-LD, og:site_name, title segments, the h1) and phone numbers (10 digits).
// A Maps result is accepted only on its website or its phone, never on a name resemblance (see mapsLookup).

export interface SiteHints { names: string[]; phones: string[] }
export interface HintQuery { text: string; kind: 'name' | 'phone' }

export const MAX_EXTRA_SEARCHES = 3
const MAX_NAMES = 4
const SPLIT = /\s*[|¦–—]\s*|\s+-\s+/
const GENERIC = /^(home|homepage|home page|welcome|official (site|website)|main page|index)$/i
// "Knoxville TN" in a title is a place, not a business.
const PLACE_TAIL = /^[A-Za-z][A-Za-z .'-]*,?\s+[A-Z]{2}(?:\s+\d{5})?$/
const ENTITIES: Record<string, string> = { amp: '&', apos: "'", quot: '"', nbsp: ' ', lt: '<', gt: '>' }
// Second-level endings that make "a.co.uk" one site, not every .co.uk site.
const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac'])

const letters = (s: string): string => s.toLowerCase().replace(/[^a-z]+/g, '')
const keyOf = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '')
const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim()
const unique = (xs: string[], key: (s: string) => string): string[] => xs.filter((x, i) => xs.findIndex(y => key(y) === key(x)) === i)

function decode(s: string): string {
  return s.replace(/&#x([0-9a-f]+);|&#(\d+);|&([a-z]+);/gi, (m: string, hex?: string, dec?: string, name?: string) => {
    if (hex) return String.fromCharCode(parseInt(hex, 16))
    if (dec) return String.fromCharCode(Number(dec))
    return (name && ENTITIES[name.toLowerCase()]) || m
  })
}

export function registrableOf(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.')
  const wide = parts.length >= 3 && parts[parts.length - 1].length === 2 && SECOND_LEVEL.has(parts[parts.length - 2])
  return parts.slice(wide ? -3 : -2).join('.')
}

// The last 10 digits of a US number, or '' when there are fewer.
export function phoneKey(raw: string): string {
  const d = raw.replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : ''
}

function usable(s: string, host: string): boolean {
  if (s.length < 3 || s.length > 80 || !/[a-z]/i.test(s) || GENERIC.test(s) || PLACE_TAIL.test(s)) return false
  if (/^your\s/i.test(s) || /^(https?:|www\.)/i.test(s) || /\.[a-z]{2,}(\/|$)/i.test(s)) return false
  // One word equal to the domain is the domain, not a name worth a search of its own.
  return /\s/.test(s) || (letters(s) !== letters(host) && letters(s) !== letters(host.split('.')[0]))
}

function h1Of(html: string): string | null {
  const m = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)
  return m ? collapse(decode(m[1].replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''))) : null
}

const titleOf = (page: { html: string; title: string }): string => {
  const fromHtml = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(page.html)
  return collapse(decode(page.title || fromHtml?.[1] || ''))
}

export function hintsFromPage(page: { url: string; html: string; title: string }, facts: HardFacts): SiteHints {
  const host = new URL(page.url).hostname.replace(/^www\./, '').toLowerCase()
  const raw = [facts.name?.value, facts.ogSiteName?.value, titleOf(page), h1Of(page.html)]
  const parts = raw.flatMap(r => (r ? r.split(SPLIT) : [])).map(s => collapse(s).replace(/[\s.]+$/, ''))
  const phones = [facts.phone, ...facts.otherPhones].map(p => (p ? phoneKey(p.value) : '')).filter(Boolean)
  return { names: unique(parts.filter(s => usable(s, host)), keyOf).slice(0, MAX_NAMES), phones: unique(phones, s => s) }
}

const formatPhone = (d: string): string => `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`

// The extra searches, in order: name, phone, name, phone ... (never more than MAX_EXTRA_SEARCHES), leaving out any query already run.
export function extraQueries(hints: SiteHints, city: string, already: string[]): HintQuery[] {
  const names = hints.names.map((n): HintQuery => ({ text: city ? `${n} ${city}` : n, kind: 'name' }))
  // Only the page's first number is searched; the others (a web designer's, a second line) are used just to recognise a result.
  const phones = hints.phones.slice(0, 1).map((p): HintQuery => ({ text: formatPhone(p), kind: 'phone' }))
  const mixed = Array.from({ length: Math.max(names.length, phones.length) }, (_, i) => [names[i], phones[i]]).flat().filter((q): q is HintQuery => !!q)
  const done = new Set(already.map(keyOf))
  return mixed.filter(q => !done.has(keyOf(q.text)) && done.add(keyOf(q.text))).slice(0, MAX_EXTRA_SEARCHES)
}

// One sentence naming what was searched, one saying what to add.
export function noProfileMessage(searched: string[]): string {
  const list = searched.map(s => (/^\(\d{3}\) \d{3}-\d{4}$/.test(s) ||/^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : `"${s}"`))
  const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] ?? 'the website address'
  return `No Google Business Profile was found for this website: Google Maps was searched for ${joined} without a match. Add the city, the business name exactly as it appears on Google, or the Google Maps link to the profile, and try again.`
}
