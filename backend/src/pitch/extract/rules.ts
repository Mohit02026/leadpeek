import { isPlaceholder, normalise } from '../fetch/text'
import { words } from './match'

// Labelling rules for the extraction validator: what a service, an area, an
// hours line and a review must not look like. Each returns a drop reason or null.

// Navigation labels and calls to action (O10), compared on lower-case words.
const NAV_LABELS = new Set([
  'home', 'about', 'about us', 'our story', 'services', 'service', 'our services', 'all services', 'view services', 'view all services',
  'gallery', 'portfolio', 'blog', 'news', 'contact', 'contact us', 'reviews', 'testimonials', 'faq', 'faqs', 'menu', 'more',
  'shop', 'store', 'careers', 'locations', 'service areas', 'areas we serve', 'appointments', 'appointment', 'gift certificates',
  'gift certificate', 'gift cards', 'credentials', 'view my credentials', 'all events', 'events', 'pricing', 'prices', 'specials',
  'book now', 'book online', 'book', 'schedule', 'schedule now', 'schedule online', 'schedule an appointment', 'schedule a consultation',
  'learn more', 'read more', 'see more', 'view more', 'click here', 'call us now', 'call now', 'call today', 'call us', 'get a quote',
  'get started', 'free estimate', 'request a quote', 'request an appointment', 'bookings', 'booking', 'our work', 'our team', 'team',
  'what we do', 'home page', 'main menu', 'skip to content',
])

// A label that starts like a button ("Book: Your Pelvic Floor Sucks", "Call (505) ...").
const CTA_START = /^(?:book|schedule|call|contact|learn|view|read|get|request|click|see|shop|buy|order|sign up|subscribe|download|follow)\b/i

// Marketing claims are not services (O10, B5 ban list).
const CLAIM = /\b(?:licensed|insured|bonded|guarantee[ds]?|24\/7|24 hours|family[- ]owned|free estimates?|best|#1|number one|award[- ]winning|satisfaction)\b/i

const squashWords = (s: string) => words(s).join(' ')

export function labelReason(value: string, business?: string): string | null {
  const w = squashWords(value)
  if (!w) return 'empty after normalising'
  if (NAV_LABELS.has(w)) return 'navigation or CTA label'
  if (CTA_START.test(normalise(value))) return 'starts like a call to action'
  if (business && w === squashWords(business)) return 'the business name'
  if (isPlaceholder(value)) return 'template placeholder'
  return null
}

export function serviceReason(name: string, business?: string): string | null {
  const label = labelReason(name, business)
  if (label) return label
  if (CLAIM.test(name)) return 'marketing claim, not a service'
  if (words(name).length > 8) return 'too long to be a service name'
  return null
}

// "Plumber In Baton Rouge", "Plumbers near Zachary": the place after in/near.
const IN_PLACE = /\b(?:[Ii]n|[Nn]ear|[Ss]erving)\s+((?:[A-Z][\w.'-]*)(?:\s+(?:[A-Z][\w.'-]*|of|de|la))*)\s*(?:,\s*[A-Z]{2})?\s*$/

// The place a service name points at: a trailing "in <Place>" or a known area
// at its end ("Electric Panel Install Rio Rancho"). null when it is a plain service.
export function placeOf(name: string, areas: string[]): string | null {
  const n = normalise(name)
  const m = IN_PLACE.exec(n)
  if (m) return m[1]
  const lw = squashWords(n)
  for (const a of areas) {
    const aw = squashWords(a)
    if (aw && (lw === aw || lw.endsWith(` ${aw}`))) return a
  }
  return null
}

export function areaReason(value: string, business?: string): string | null {
  const label = labelReason(value, business)
  if (label) return label
  if (!/[A-Za-z]/.test(value) || /\d{3,}/.test(value)) return 'not a place name'
  if (/^(?:nationwide|worldwide|usa|united states|surrounding areas?|and surrounding areas?)$/i.test(normalise(value))) return 'not a specific place'
  if (words(value).length > 6) return 'too long to be a place name'
  return null
}

// ---------- hours ----------

const TIME_CUT = /\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?\s*(?:-|to)\s*\d{1,2}(?::\d{2})?(?![\d:]|\s*[ap]\.?m)/i
const TAIL_JUNK = /(?:^|\s)(?![AaPp][Mm]\b)[A-Za-z]{1,2}$/
const HOURS_WORD = /\b(?:mon|tue|wed|thu|fri|sat|sun|daily|weekdays?|weekends?|open|closed|appointment|24 hours)/i

// Dirty hours: replacement character, a cut-off time ("7 AM-3"), a 1-2 letter
// fragment of the next word at the end ("Closed OU"), a copyright line, a
// phone number, or no day or time word at all.
export function hoursReason(value: string): string | null {
  const v = value.trim()
  if (/�/.test(v)) return 'replacement character in hours'
  if (TIME_CUT.test(v)) return 'time cut off mid-range'
  if (TAIL_JUNK.test(v) && !/\b(?:to|or|by)$/i.test(v)) return 'fragment of the next word glued on'
  if (/©|\(c\)|copyright|\b(?:19|20)\d{2}\b/i.test(v)) return 'copyright line or year in hours'
  if (/\d{3}[\s.)-]*\d{3}[\s.-]*\d{4}/.test(v)) return 'phone number in hours'
  if (!HOURS_WORD.test(v) && !/\d/.test(v)) return 'no day or time in hours'
  if (/^[A-Z][a-z]\s\d{2}:\d{2}/.test(v)) return 'schema.org format, not visible hours'
  return null
}

// ---------- reviews ----------

const DEMO_AUTHOR = /^(?:john|jane) (?:doe|smith)$|customer name|client name|your name|^name$|^author$|^anonymous$|testimonial|lorem/i

export function authorReason(author: string): string | null {
  const a = normalise(author).replace(/^[-–—~\s]+/, '')
  if (!a) return 'empty author'
  if (DEMO_AUTHOR.test(a) || isPlaceholder(a)) return 'placeholder or demo author'
  if (a.length > 60) return 'author too long to be a name'
  return null
}

export const cleanAuthor = (author: string): string => normalise(author).replace(/^[-–—~\s]+/, '').replace(/[,\s]+$/, '')

// A leading or trailing ellipsis means the site shows an excerpt.
export function trimEllipsis(text: string): { text: string; cut: boolean } {
  const t = normalise(text)
  const s = t.replace(/^(?:\.\.\.|…)\s*/, '').replace(/\s*(?:\.\.\.|…)\s*["']?$/, '')
  return { text: s, cut: s !== t }
}

// Cut an excerpt back to its last whole sentence (verbatim part only).
export function lastSentence(text: string): string {
  const m = /^[\s\S]*[.!?](?=["')\]]?(?:\s|$))["')\]]?/.exec(text)
  return m ? m[0].trim() : ''
}

// "... great work. Chad Hatchel" -> author glued on the end (O22).
export function stripAuthor(text: string, author: string): string {
  const a = cleanAuthor(author)
  if (a.length < 3) return text
  const re = new RegExp(`[\\s,;:–—-]*${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i')
  return text.replace(re, '').trim()
}
