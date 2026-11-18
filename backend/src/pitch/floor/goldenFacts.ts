import { existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { z } from 'zod'
import { Facts, Highlights, Tier } from '../types'

// Check-only (scripts/checkFloor.ts): Facts for every golden site. The four
// hand-verified sites use their facts.json. For the other six, expected.json
// truth is converted into a valid Facts (source 'page'). No network.

export const GOLDEN = join(__dirname, '..', '..', '..', '..', 'research', 'pitch-pipeline', 'golden')

const Expected = z.object({ host: z.string().optional(), tier: Tier, truth: z.record(z.unknown()) }).passthrough()

// expected.json has no trade or city, so they are listed here (from sample-report.md).
const META: Record<string, { trade: string; city: string }> = {
  'columbuspregnancymassage.com': { trade: 'massage therapist', city: 'Columbus' },
  'crystalclearpainting.com': { trade: 'painter', city: 'Salt Lake City' },
  'www.americanplumbingla.com': { trade: 'plumber', city: 'Baton Rouge' },
  'www.circleofeventsfresno.com': { trade: 'event planner', city: 'Fresno' },
  'www.dwaynemorrisphotography.com': { trade: 'photographer', city: 'Richmond' },
  'www.lessencedayspa.com': { trade: 'day spa', city: 'Reno' },
}

const read = (host: string, file: string): unknown => JSON.parse(readFileSync(join(GOLDEN, host, file), 'utf8'))
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(str).filter((s): s is string => s !== null) : [])
const page = <T>(value: T, url: string): { value: T; source: 'page'; url: string } => ({ value, source: 'page', url })

const DAY2: Record<string, string> = { mo: 'Mon', tu: 'Tue', we: 'Wed', th: 'Thu', fr: 'Fri', sa: 'Sat', su: 'Sun' }

function clock(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`
}

// "Mo 09:00-18:00" (JSON-LD form) becomes "Mon 9:00 am-6:00 pm". A line with no day name,
// such as "Open today 08:00 am", is dropped: a partial week is worse than none (log O16).
export function normHours(raw: string): string | null {
  const iso = /^(Mo|Tu|We|Th|Fr|Sa|Su)\s+(\d\d:\d\d)-(\d\d:\d\d)$/.exec(raw)
  const text = iso ? `${DAY2[iso[1].toLowerCase()]} ${clock(iso[2])}-${clock(iso[3])}` : raw.replace(/[\u2013\u2014]/g, '-')
  return /\b(mon|tue|wed|thu|fri|sat|sun)/i.test(text) ? text : null
}

function address(truth: Record<string, unknown>): { line: string; city?: string; region?: string; postcode?: string } | null {
  const a = truth.address
  if (!a || typeof a !== 'object') return null
  const o = a as Record<string, unknown>
  const line = str(o.line)
  if (!line) return null
  return { line, ...(str(o.city) ? { city: str(o.city) as string } : {}), ...(str(o.region) ? { region: str(o.region) as string } : {}), ...(str(o.postcode) ? { postcode: str(o.postcode) as string } : {}) }
}

function heroPhoto(host: string, truth: Record<string, unknown>, name: string): unknown {
  const raw = str(truth.heroPhoto)
  if (!raw) return null
  const url = raw.replace(/&quot;.*$/, '')
  const sizesFile = join(GOLDEN, host, 'image-sizes.json')
  const sizes = existsSync(sizesFile) ? (read(host, 'image-sizes.json') as Record<string, { width?: number; height?: number }>) : {}
  const size = sizes[url]
  return {
    url, kind: 'own-work', heroSuitable: true, focal: { x: 'center', y: 'middle' }, alt: `Photo from the work of ${name}`,
    width: size?.width ?? null, height: size?.height ?? null, reason: 'expected.json truth.heroPhoto',
  }
}

function phones(truth: Record<string, unknown>): string[] {
  const one = str(truth.phone)
  return one ? [one] : strs(truth.phones)
}

function reviews(truth: Record<string, unknown>, url: string): unknown[] {
  const list = Array.isArray(truth.reviews) ? truth.reviews : []
  return list.flatMap(r => {
    const o = r as Record<string, unknown>
    const author = str(o.author)
    const text = str(o.text)
    return author && text ? [page({ author, text }, url)] : []
  })
}

function fromTruth(host: string, truth: Record<string, unknown>): Facts {
  const meta = META[host]
  if (!meta) throw new Error(`no trade/city entry for ${host} in goldenFacts META`)
  const url = `https://${host}/`
  const name = str(truth.name) ?? host
  const [first, ...rest] = phones(truth)
  const addr = address(truth)
  return Facts.parse({
    business: { name: page(name, url), trade: meta.trade, city: meta.city, domain: host.replace(/^www\./, ''), url },
    phone: first ? page(first, url) : null,
    otherPhones: rest.map(p => page(p, url)),
    email: null,
    address: addr ? page(addr, url) : null,
    hours: strs(truth.hours).map(normHours).filter((h): h is string => h !== null).map(h => page(h, url)),
    rating: null, reviewCount: null,
    reviews: reviews(truth, url),
    services: strs(truth.services).map(n => page({ name: n }, url)),
    areas: strs(truth.areas).map(a => page(a, url)),
    socials: [], tagline: null, license: null,
    photos: { hero: heroPhoto(host, truth, name), supporting: [] },
    conflicts: [], unknowns: [],
  })
}

export interface GoldenSite { host: string; tier: Tier; facts: Facts; handVerified: boolean }

export function goldenHosts(): string[] {
  return ['columbuspregnancymassage.com', 'crystalclearpainting.com', 'juanandonlyplumber.com', 'www.americanplumbingla.com', 'www.circleofeventsfresno.com',
    'www.conwayelectric.com', 'www.dwaynemorrisphotography.com', 'www.lessencedayspa.com', 'www.stephen.photography', 'www.trianglecrc.com']
}

export function loadGolden(host: string): GoldenSite {
  const expected = Expected.parse(read(host, 'expected.json'))
  const hand = existsSync(join(GOLDEN, host, 'facts.json'))
  const base = hand ? Facts.parse(read(host, 'facts.json')) : fromTruth(host, expected.truth)
  // highlights.json (scripts/addHighlights.ts) is kept apart so a truth-built client stays truth-built.
  const hl = existsSync(join(GOLDEN, host, 'highlights.json')) ? Highlights.parse(read(host, 'highlights.json')) : null
  const facts = hl && !base.highlights ? { ...base, highlights: hl } : base
  return { host, tier: expected.tier, facts, handVerified: hand }
}
