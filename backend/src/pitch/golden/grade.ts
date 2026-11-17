import { baseKey } from '../../lib/siteImages'
import type { Grade, Grades, StageOutput, Truth } from './types'

// Pure grading rules. Each takes what a stage produced and what is truly on the
// site and returns C/P/W/M/N. Shared first step (presence): nothing true and
// nothing produced is N; something produced with nothing true is W (invented);
// something true and nothing produced is M.

function presence(produced: number, truth: number): Grade | null {
  if (truth === 0) return produced === 0 ? 'N' : 'W'
  return produced === 0 ? 'M' : null
}

const lower = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
// Punctuation-blind form, so "L'essence ... & Salon" and "Lessence ... and Salon" meet.
const squash = (s: string) => lower(s).replace(/&/g, ' and ').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()
const tokens = (s: string) => squash(s).split(' ').filter(Boolean)

// ---- name ----

// A hostname shown as the business name is wrong however close it looks.
const HOSTNAME = /^[\w-]+(\.[\w-]+)*\.(com|net|org|biz|co|us|photography)$/i

// The name is the page headline, so any lost character (apostrophe, ampersand)
// or abbreviation is only partial; only the same text is correct.
export function gradeName(produced: string | null, truth: string | null): Grade {
  const early = presence(produced ? 1 : 0, truth ? 1 : 0)
  if (early || !produced || !truth) return early ?? 'M'
  if (HOSTNAME.test(produced.trim())) return 'W'
  if (lower(produced) === lower(truth)) return 'C'
  if (squash(produced) === squash(truth)) return 'P'
  const a = tokens(produced), b = new Set(tokens(truth))
  const shared = a.filter(t => b.has(t)).length
  return a[0] === tokens(truth)[0] || shared / a.length >= 0.5 ? 'P' : 'W'
}

// ---- phone ----

// Digits only: "+1 (757) 816-7566" and "7578167566" are the same number.
const digits = (s: string) => s.replace(/\D/g, '').slice(-10)

// Extra numbers (a fax, branch lines) make the list partial; the first one is
// what the page shows as the main phone, so it must be a real number.
export function gradePhone(produced: string[], truth: string[]): Grade {
  const early = presence(produced.length, truth.length)
  if (early) return early
  const t = new Set(truth.map(digits)), p = [...new Set(produced.map(digits))]
  if (!p.some(x => t.has(x))) return 'W'
  return t.has(p[0]) && p.every(x => t.has(x)) ? 'C' : 'P'
}

// ---- address ----

const ABBR: Record<string, string> = {
  street: 'st', drive: 'dr', lane: 'ln', road: 'rd', avenue: 'ave', boulevard: 'blvd', court: 'ct', circle: 'cir', place: 'pl', parkway: 'pkwy', highway: 'hwy',
  suite: 'ste', north: 'n', south: 's', east: 'e', west: 'w',
}
const addrTokens = (s: string) => lower(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean).map(t => ABBR[t] ?? t)

// A different street number is a different place, so it is wrong even when
// the rest of the line matches (Conway: 529 vs 567 Comanche Ln NE).
export function gradeAddress(produced: string | null, truth: string | null): Grade {
  const early = presence(produced ? 1 : 0, truth ? 1 : 0)
  if (early || !produced || !truth) return early ?? 'M'
  const a = addrTokens(produced), b = addrTokens(truth)
  if (/^\d/.test(a[0]) && /^\d/.test(b[0]) && a[0] !== b[0]) return 'W'
  const [small, big] = a.length <= b.length ? [a, new Set(b)] : [b, new Set(a)]
  const shared = small.filter(t => big.has(t)).length
  if (shared === small.length) return 'C'
  return shared / small.length >= 0.5 ? 'P' : 'W'
}

// ---- hours ----

const DAY = /\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\b/gi
const RANGE = /\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s*(?:-|–|—|to)\s*\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?/gi
const SINGLE = /\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?/gi
const FILLER = /\b(?:closed|open|today|daily|and|by appointment|24 hours|24\/7|to)\b/gi

// A range must end in am/pm or be 24h with colons; "7 AM-3" is a truncated time.
const rangeIsWhole = (r: string) => /[ap]\.?m\.?$/i.test(r.trim()) || (r.match(/:/g) ?? []).length >= 2

// Clean means the whole string is days, times and "closed" and nothing else:
// a glued next heading ("Closed OU"), a cut-off time, a copyright line or the
// raw schema form ("Mo 09:00-18:00,") would all print as garbage on the page.
export function hoursAreClean(h: string): boolean {
  const ranges = h.match(RANGE) ?? []
  if (!ranges.every(rangeIsWhole)) return false
  const rest = h.replace(RANGE, ' ').replace(SINGLE, ' ').replace(DAY, ' ').replace(FILLER, ' ')
  return rest.replace(/[\s,;:.&/()-]+/g, '') === ''
}

const numbersIn = (xs: string[]) => new Set(xs.join(' ').match(/\d+/g) ?? [])

// Dirty hours are partial (the true hours are in there, wrapped in junk). Clean
// hours whose numbers are not in the truth are wrong, not partial.
export function gradeHours(produced: string[], truth: string[]): Grade {
  const early = presence(produced.length, truth.length)
  if (early) return early
  if (!produced.every(hoursAreClean)) return 'P'
  const t = numbersIn(truth)
  return [...numbersIn(produced)].every(n => t.has(n)) ? 'C' : 'W'
}

// ---- lists: services and areas ----

// Words that name the trade, not the service ("Wedding Photography" and
// "Wedding" are the same service; a bare "Services" menu label is nothing).
const GENERIC = new Set(['photography', 'services', 'service'])
const core = (s: string) => tokens(s).filter(t => !GENERIC.has(t))

// Two names match when their core words are equal, when every core word of the
// produced name is in the true name ("Portrait" in "Portrait/Headshot"), or when
// a true name of 2+ words is wholly inside the produced one. A name with no core
// words never matches.
function sameName(produced: string, truth: string): boolean {
  const a = core(produced), b = core(truth)
  if (!a.length || !b.length) return false
  if (a.join(' ') === b.join(' ')) return true
  const inTruth = a.every(t => b.includes(t))
  const inProduced = b.length >= 2 && b.every(t => a.includes(t))
  return inTruth || inProduced
}

export interface Overlap { real: number; junk: number; covered: number }

// real = produced entries that name a distinct true item; junk = everything
// else, repeats included, because a repeat would print twice on the page.
export function overlap(produced: string[], truth: string[]): Overlap {
  const used = new Set<number>()
  let real = 0
  for (const p of produced) {
    const i = truth.findIndex((t, idx) => !used.has(idx) && sameName(p, t))
    if (i >= 0) { used.add(i); real++ }
  }
  return { real, junk: produced.length - real, covered: used.size }
}

// C needs no junk and most of the real list; W when real names are a minority
// of what would be printed (a page of menu labels with two services in it).
export function gradeList(produced: string[], truth: string[]): Grade {
  const early = presence(produced.length, truth.length)
  if (early) return early
  const o = overlap(produced, truth)
  if (o.real === 0 || o.real / produced.length < 1 / 3) return 'W'
  return o.junk === 0 && o.covered / truth.length >= 0.8 ? 'C' : 'P'
}

// "Rio Rancho, NM" and "Rio Rancho" are the same area.
export const areaName = (s: string) => s.replace(/,\s*[A-Za-z]{2}\s*$/, '')

// ---- reviews ----

// Not verbatim: undecoded entity, elided excerpt, or the author glued on the end.
export function reviewIsDirty(r: { author: string; text: string }): boolean {
  const text = r.text.trim()
  return /&#?\w+;/.test(text) || /(\.\.\.|…)$/.test(text) || (r.author.length > 2 && lower(text).endsWith(lower(r.author)))
}

export function gradeReviews(produced: StageOutput['reviews'], truth: Truth): Grade {
  const early = presence(produced.length, Math.max(truth.reviews.length, truth.reviewCount))
  if (early) return early
  const authors = new Set(truth.reviews.map(r => squash(r.author)).filter(Boolean))
  const matched = authors.size ? produced.filter(r => authors.has(squash(r.author))).length : produced.length
  if (matched === 0) return 'W'
  const whole = matched === produced.length && !produced.some(reviewIsDirty)
  return whole && matched >= Math.min(3, truth.reviews.length || 3) ? 'C' : 'P'
}

// ---- photos ----

// Produced photos are compared with the true own photos by file, ignoring the
// size suffixes CDNs add. When the truth only says "own photos exist", any
// produced photo is accepted.
export function gradePhotos(produced: StageOutput['photos'], truth: Truth): Grade {
  const early = presence(produced.length, truth.hasPhotos ? 1 : 0)
  if (early) return early
  if (!truth.photos) return 'C'
  const own = new Set(truth.photos.map(baseKey))
  const hits = produced.filter(p => own.has(baseKey(p.url))).length
  if (hits === 0) return 'W'
  return hits === produced.length ? 'C' : 'P'
}

export function gradeAll(out: StageOutput, truth: Truth): Grades {
  return {
    name: gradeName(out.name, truth.name),
    phone: gradePhone(out.phones, truth.phones),
    address: gradeAddress(out.address, truth.address),
    hours: gradeHours(out.hours, truth.hours),
    services: gradeList(out.services, truth.services),
    reviews: gradeReviews(out.reviews, truth),
    areas: gradeList(out.areas.map(areaName), truth.areas.map(areaName)),
    photos: gradePhotos(out.photos, truth),
  }
}
