import { z } from 'zod'
import { Address, Review, sourced } from './types'
import type { Sourced } from './types'
import type { SeoReportData } from '../lib/seoReport'

// Maps the Google Business Profile part of a stored SEO report to Sourced
// values. Every value here has source 'google', the top of the reconcile order.

export const ProfileFacts = z.object({
  name: sourced(z.string().min(1)).nullable(),
  address: sourced(Address).nullable(),
  phone: sourced(z.string().min(7)).nullable(),
  rating: sourced(z.number().min(0).max(5)).nullable(),
  reviewCount: sourced(z.number().int().nonnegative()).nullable(),
  // One line per run of days with identical hours, e.g. "Mon-Fri 8am-5pm".
  hours: z.array(sourced(z.string())),
  categories: z.array(sourced(z.string())),
  website: sourced(z.string().url()).nullable(),
  reviews: z.array(sourced(Review)),
  // Why something is missing or was dropped. Never silent.
  notes: z.array(z.string()),
}).strict()
export type ProfileFacts = z.infer<typeof ProfileFacts>

// Only the stored-report fields this stage reads; the rest of the report is not its business.
const StoredProfile = z.object({
  title: z.string(),
  categories: z.array(z.string()),
  rating: z.number().nullable(),
  reviews: z.number().nullable(),
  address: z.string(),
  phone: z.string(),
  website: z.string(),
  hours: z.array(z.object({ day: z.string(), open: z.string().nullable(), close: z.string().nullable() })).optional(),
}).passthrough()
const StoredReviews = z.array(z.object({
  author: z.string(), text: z.string(), rating: z.number(), date: z.string().optional(),
}).passthrough())

const google = <T>(value: T): Sourced<T> => ({ value, source: 'google' })

export function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  const d = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw.trim()
}

// "1834 Ferguson Ln unit 1000, Austin, TX 78754" -> line, city, region, postcode.
export function parseAddress(raw: string): z.infer<typeof Address> | null {
  const parts = raw.split(',').map(p => p.trim()).filter(Boolean)
  if (!parts.length) return null
  const tail = /^([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/.exec(parts[parts.length - 1])
  if (!tail || parts.length < 3) return { line: parts.join(', ') }
  return { line: parts.slice(0, -2).join(', '), city: parts[parts.length - 2], region: tail[1], postcode: tail[2] }
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const DAY_LABEL: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' }

function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  const suffix = h >= 12 && h < 24 ? 'pm' : 'am'
  const hour = h % 12 === 0 ? 12 : h % 12
  return m ? `${hour}:${String(m).padStart(2, '0')}${suffix}` : `${hour}${suffix}`
}

type Hour = NonNullable<z.infer<typeof StoredProfile>['hours']>

function dayText(hours: Hour, day: string): string {
  const ranges = hours.filter(h => h.day === day)
  if (!ranges.length) return ''
  if (ranges.every(r => r.open === null || r.close === null)) return 'closed'
  return ranges.filter(r => r.open && r.close).map(r => `${clock(r.open as string)}-${clock(r.close as string)}`).join(', ')
}

// Consecutive days with the same text collapse into one line.
export function formatHours(hours: Hour): string[] {
  const lines: string[] = []
  let i = 0
  while (i < DAYS.length) {
    const text = dayText(hours, DAYS[i])
    let j = i
    while (j + 1 < DAYS.length && dayText(hours, DAYS[j + 1]) === text) j += 1
    if (text) lines.push(`${DAY_LABEL[DAYS[i]]}${j > i ? `-${DAY_LABEL[DAYS[j]]}` : ''} ${text}`)
    i = j + 1
  }
  return lines
}

// Words that start a sentence or praise a business without being part of its name.
const LEADING = new Set(['best', 'great', 'good', 'excellent', 'amazing', 'awesome', 'fast', 'quick', 'super', 'top', 'professional', 'friendly', 'very', 'the', 'a', 'highly', 'worth', 'local', 'reliable', 'honest', 'affordable', 'your', 'our', 'their', 'my', 'this', 'that', 'other', 'real', 'new', 'old'])
const TRADE_WORD = '(?:Plumbing|Plumbers?|Electric(?:al)?|Heating|Cooling|HVAC|Roofing|Painting|Contractors?|Construction|Services?|Company|Co\\.|LLC|Inc\\.?|Restoration|Cleaning|Landscaping)'
const NAMED_BUSINESS = new RegExp(`((?:[A-Z][\\w'&.-]*\\s+){1,4})${TRADE_WORD}\\b`, 'g')
const GENERIC = new Set(['plumber', 'plumbers', 'plumbing', 'services', 'service', 'company', 'llc', 'inc', 'co', 'and', 'the'])
const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? []

// A review names another business when it contains "<Capitalised words> Plumbing/
// Electric/..." whose distinctive words are not in our own name. Conservative:
// a false drop only costs one review, a false keep puts a competitor's name on the page.
export function namesOtherBusiness(text: string, ownName: string): boolean {
  const own = new Set(words(ownName).filter(w => !GENERIC.has(w)))
  for (const m of text.matchAll(NAMED_BUSINESS)) {
    const name = words(m[1]).filter(w => !LEADING.has(w))
    if (name.length && !name.some(w => own.has(w))) return true
  }
  return false
}

const MIN_STARS = 4
const MAX_REVIEWS = 12

interface StoredReview { author: string; text: string; rating: number }

// OpenSEO cuts long reviews with an ellipsis, so those are not verbatim.
function dropReason(r: StoredReview, ownName: string): string | null {
  if (r.rating < MIN_STARS) return `${r.rating}-star review not used as a testimonial`
  if (r.text.endsWith('…')) return 'text truncated by the source, not verbatim'
  if (namesOtherBusiness(r.text, ownName)) return 'names another business'
  return null
}

function mapReviews(raw: unknown, ownName: string, notes: string[]): Array<Sourced<Review>> {
  const parsed = StoredReviews.safeParse(raw)
  if (!parsed.success) { if (raw !== undefined) notes.push('stored reviews are malformed and were ignored'); return [] }
  const kept: Array<Sourced<Review>> = []
  for (const r of parsed.data) {
    const reason = dropReason(r, ownName)
    if (reason) notes.push(`review by ${r.author} dropped: ${reason}`)
    else kept.push(google({ author: r.author, text: r.text, rating: r.rating }))
  }
  return kept.slice(0, MAX_REVIEWS)
}

const EMPTY: ProfileFacts = { name: null, address: null, phone: null, rating: null, reviewCount: null, hours: [], categories: [], website: null, reviews: [], notes: [] }

export function profileFacts(report: SeoReportData): ProfileFacts {
  const profile = StoredProfile.safeParse(report.profile)
  if (!profile.success) return ProfileFacts.parse({ ...EMPTY, notes: ['no usable Google profile in the stored report'] })
  const p = profile.data
  const notes: string[] = []
  const address = p.address ? parseAddress(p.address) : null
  if (!p.hours) notes.push('profile has no opening hours')
  return ProfileFacts.parse({
    name: p.title ? google(p.title) : null,
    address: address ? google(address) : null,
    phone: p.phone ? google(formatPhone(p.phone)) : null,
    rating: p.rating === null ? null : google(p.rating),
    reviewCount: p.reviews === null ? null : google(p.reviews),
    hours: formatHours(p.hours ?? []).map(google),
    categories: p.categories.map(google),
    website: /^https?:\/\//.test(p.website) ? google(p.website) : null,
    reviews: mapReviews(report.reviews, p.title, notes),
    notes,
  })
}
