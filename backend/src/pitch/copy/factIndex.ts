import type { Facts } from '../types'
import { STATE_NAMES } from './words'

// Everything the validator may compare page copy against, derived once from
// Facts: allowed numbers, phone numbers and name words, the text that can back
// a claim, and a strip() that removes wording quoted verbatim from Facts.

export interface FactIndex {
  numbers: ReadonlySet<string>
  phones: readonly string[]
  claimText: string
  hasLicense: boolean
  hasWord: (word: string) => boolean
  strip: (text: string) => string
  quoted: (segment: string) => boolean
  // Opening hours on record: their day abbreviations are then accepted as words.
  hasHours: boolean
  // A whole review as written, ignoring quote marks and spacing.
  isReview: (text: string) => boolean
}

// Quote marks and spacing vary between the page and the source; the words must not.
const reviewForm = (s: string): string => s.replace(/[“”"‘’']/g, '').replace(/\s+/g, ' ').trim()

export const NUM_RE = /\d+(?:[.,]\d+)*/g
// Minutes on the hour carry no information: 8:00 am and 8am are the same figure.
export const prepNumbers = (s: string): string => s.replace(/(\d):00(?!\d)/g, '$1')
export const normNumber = (tok: string): string => String(Number(tok.replace(/,/g, '')))
export const normText = (s: string): string => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim()
const alnum = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const last10 = (s: string): string => s.replace(/\D/g, '').slice(-10)
const present = (s: string | undefined | null): s is string => !!s && s.trim() !== ''

interface Sources { verbatim: string[]; numberSrc: string[]; wordSrc: string[]; claimSrc: string[]; reviewTexts: string[] }

function quotesOf(f: Facts): string[] {
  const one: Array<{ quote?: string } | null> = [f.phone, f.email, f.address, f.rating, f.reviewCount, f.tagline, f.license]
  const many: Array<{ quote?: string }> = [...f.otherPhones, ...f.hours, ...f.reviews, ...f.services, ...f.areas, ...f.socials]
  return [...one, ...many].map(s => s?.quote).filter(present)
}

// What the second reading found (founded year, credentials, team, offers, differentiators), with the quotes it came from.
function highlightText(f: Facts): { text: string[]; quotes: string[] } {
  const h = f.highlights
  if (!h) return { text: [], quotes: [] }
  const items = [...h.credentials, ...h.offers, ...h.differentiators]
  const text = [h.brandName?.value, h.founded ? `since ${h.founded.value} ${h.founded.value}` : undefined, ...items.map(i => i.value), ...h.team.flatMap(t => [t.value.name, t.value.role])].filter(present)
  const quotes = [h.brandName, h.founded, ...items, ...h.team].map(i => i?.quote).filter(present)
  return { text, quotes }
}

function collect(f: Facts): Sources {
  const hl = highlightText(f)
  const a = f.address?.value
  const addr = a ? [a.line, a.city, a.region, a.postcode].filter(present) : []
  const region = a?.region ? STATE_NAMES[a.region.toUpperCase()] : undefined
  const services = f.services.flatMap(s => [s.value.name, s.value.description]).filter(present)
  const reviewTexts = f.reviews.map(r => r.value.text)
  const quotes = [...quotesOf(f), ...hl.quotes]
  const handles = f.socials.flatMap(s => s.value.split(/[^A-Za-z]+/))
  const phones = [f.phone, ...f.otherPhones].filter(Boolean).map(p => p?.value ?? '')
  const rating = f.rating ? [String(f.rating.value), f.rating.value.toFixed(1)] : []
  return {
    verbatim: [f.business.name.value, f.tagline?.value, f.license?.value, ...hl.text, ...services, ...reviewTexts, ...f.hours.map(h => h.value), ...quotes, a?.line].filter(present),
    numberSrc: [...phones, f.email?.value, ...addr, ...f.hours.map(h => h.value), ...rating, String(f.reviewCount?.value ?? ''), f.license?.value, f.tagline?.value,
      ...quotes, ...services, ...reviewTexts, ...f.reviews.map(r => String(r.value.rating ?? '')), ...f.areas.map(x => x.value), f.business.name.value, ...hl.text,
      String(f.services.length), String(f.areas.length), String(f.reviews.length)].filter(present),
    wordSrc: [f.business.name.value, f.business.trade, f.business.city, f.business.domain.split('.')[0], ...addr, region, ...services, ...f.areas.map(x => x.value), ...hl.text,
      ...f.reviews.map(r => r.value.author), f.tagline?.value, f.license?.value, ...f.hours.map(h => h.value), ...handles, f.email?.value.split(/[^A-Za-z]+/).join(' ')].filter(present),
    claimSrc: [f.tagline?.value, f.license?.value, ...quotes, ...reviewTexts, ...services, ...hl.text].filter(present),
    reviewTexts,
  }
}

const stem = (w: string): string => w.replace(/['’]s$/, '').replace(/s$/, '')

function flexible(s: string): RegExp {
  const body = s.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
    .replace(/['‘’]/g, "['‘’]").replace(/[‐-―]/g, '-').replace(/&/g, '(?:&|and)')
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'giu')
}

export function buildFactIndex(f: Facts): FactIndex {
  const src = collect(f)
  const numbers = new Set(src.numberSrc.flatMap(s => (prepNumbers(s).match(NUM_RE) ?? []).map(normNumber)))
  const words = new Set(src.wordSrc.flatMap(s => (s.match(/\p{L}[\p{L}'’]*/gu) ?? []).map(w => stem(w.toLowerCase()))))
  const strippers = [...new Set(src.verbatim.filter(s => s.trim().length >= 3))].sort((x, y) => y.length - x.length).map(flexible)
  const reviewKeys = [...src.reviewTexts, f.tagline?.value ?? ''].map(alnum).filter(Boolean)
  const reviewForms = new Set(src.reviewTexts.map(reviewForm).filter(Boolean))
  return {
    hasHours: f.hours.length > 0,
    isReview: text => reviewForms.has(reviewForm(text)),
    numbers,
    phones: [f.phone, ...f.otherPhones].filter(Boolean).map(p => last10(p?.value ?? '')),
    claimText: normText(src.claimSrc.join(' | ')),
    hasLicense: !!f.license,
    hasWord: w => words.has(stem(w.toLowerCase())),
    // The marker keeps a stripped span from turning the next word into a sentence start.
    strip: text => strippers.reduce((t, re) => t.replace(re, ' ~ '), text),
    quoted: seg => { const k = alnum(seg); return k.split(' ').length >= 3 && reviewKeys.some(r => r.includes(k)) },
  }
}
