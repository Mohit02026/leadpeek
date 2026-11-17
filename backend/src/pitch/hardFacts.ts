import { z } from 'zod'
import { plain } from '../lib/siteContent'
import { Address, sourced } from './types'
import type { SourceKind } from './types'
import { HOSTNAME, placeholderReason, socialFacts } from './hardFactsSocial'
import type { Drop } from './hardFactsSocial'
import { loadHtml } from './golden/legacyStage'
import type { Fixture, StageOutput } from './golden/types'

// Stage A2: machine-readable facts read straight from raw HTML. No AI, no
// network. Every value carries the page url and a verbatim snippet that proves
// it. Placeholder, fax and junk values are dropped and listed in `dropped`
// (these become TrailEntry rows later).

export interface RawPage { url: string; html: string }
const Dropped = z.object({ field: z.string(), value: z.string(), reason: z.string() }).strict()
export type Dropped = z.infer<typeof Dropped>

export const HardFactsSchema = z.object({
  name: sourced(z.string().min(1)).nullable(),
  ogSiteName: sourced(z.string().min(1)).nullable(),
  phone: sourced(z.string().min(7)).nullable(),
  otherPhones: z.array(sourced(z.string().min(7))),
  emails: z.array(sourced(z.string().min(3))),
  address: sourced(Address).nullable(),
  hours: z.array(sourced(z.string().min(1))),
  rating: sourced(z.number().min(0).max(5)).nullable(),
  reviewCount: sourced(z.number().int().nonnegative()).nullable(),
  areaServed: z.array(sourced(z.string().min(1))),
  socials: z.array(sourced(z.string().url())),
  dropped: z.array(Dropped),
}).strict()
export type HardFacts = z.infer<typeof HardFactsSchema>
type Src<T> = { value: T; source: SourceKind; quote: string; url: string }

type Json = Record<string, unknown>
const arr = (v: unknown): unknown[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v])
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? plain(v) : null)
const clip = (s: string, n = 240) => s.slice(0, n)

// ---------- JSON-LD ----------

interface LdNode { n: Json; raw: string; url: string }
const LD_SCRIPT = /<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi
const NOT_BUSINESS = /^(?:WebSite|WebPage|BreadcrumbList|ListItem|ImageObject|Article|BlogPosting|SearchAction|Review|Product|FAQPage|Question|Answer|ItemList|CollectionPage|AboutPage|ContactPage|SiteNavigationElement|Person|VideoObject|Offer|Service)$/i
const NAMED = /business|organization|plumber|electrician|dentist|salon|spa|store|restaurant|clinic|physician|attorney|contractor|roofing|hvac|gym|studio|repair|cleaning|veterinar|accountant|realestate|painter|landscap|professionalservice|chiropract|photograph/i

function ldNodes(p: RawPage): LdNode[] {
  const out: LdNode[] = []
  for (const m of p.html.matchAll(LD_SCRIPT)) {
    let parsed: unknown
    try { parsed = JSON.parse(m[1].trim()) } catch { try { parsed = JSON.parse(m[1].replace(/[\u0000-\u001f]+/g, ' ').trim()) } catch { continue } }
    for (const top of arr(parsed)) {
      if (typeof top !== 'object' || !top) continue
      for (const n of arr((top as Json)['@graph'] ?? top)) if (typeof n === 'object' && n) out.push({ n: n as Json, raw: m[1], url: p.url })
    }
  }
  return out
}

const typesOf = (n: Json) => arr(n['@type']).filter((t): t is string => typeof t === 'string')
const isBusiness = (n: Json) => { const t = typesOf(n); return t.length ? t.some(x => !NOT_BUSINESS.test(x)) : !!(n.telephone || n.address) }
const isNamed = (n: Json) => typesOf(n).some(t => NAMED.test(t))

// Verbatim snippet of the script text starting at the key.
function ldQuote(raw: string, key: string): string {
  const i = raw.indexOf(`"${key}"`)
  return clip(raw.slice(Math.max(i, 0)).trim(), 140)
}

// Most frequent value first; later distinct values are logged as conflicts (O15).
function rankedPick<T>(items: Array<{ key: string; item: T }>, field: string, show: (t: T) => string, drop: Drop): T | null {
  const m = new Map<string, { item: T; n: number }>()
  for (const { key, item } of items) { const e = m.get(key); if (e) e.n++; else m.set(key, { item, n: 1 }) }
  const sorted = [...m.values()].sort((a, b) => b.n - a.n)
  for (const e of sorted.slice(1)) drop(field, show(e.item), 'conflicts with a more frequent jsonld value, kept the other')
  return sorted[0]?.item ?? null
}

function parseAddress(v: unknown): z.infer<typeof Address> | null {
  if (typeof v === 'string') {
    const joined = v.split(/\r?\n/).map(s => s.trim()).filter(Boolean).filter(l => !/^(?:united states|usa|us)$/i.test(l)).join(', ')
    const m = /^(.+?),\s*([^,]+),\s*([A-Z]{2}),?\s*(\d{5}(?:-\d{4})?)?\s*$/.exec(joined)
    return joined ? (m ? { line: m[1], city: m[2], region: m[3], ...(m[4] ? { postcode: m[4] } : {}) } : { line: joined }) : null
  }
  if (typeof v !== 'object' || !v) return null
  const a = v as Json, line = str(a.streetAddress)
  const opt = (x: unknown) => (typeof x === 'string' || typeof x === 'number') && String(x).trim() ? String(x).trim() : undefined
  return line ? { line, city: opt(a.addressLocality), region: opt(a.addressRegion), postcode: opt(a.postalCode) } : null
}

function hoursOf(n: Json): string[] {
  const plainHours = arr(n.openingHours).flatMap(h => arr(h)).map(str).filter((s): s is string => !!s)
  const spec = arr(n.openingHoursSpecification).filter((s): s is Json => typeof s === 'object' && !!s).map(s => {
    const days = arr(s.dayOfWeek).map(d => String(d).replace(/^.*\//, '')).join(', ')
    return `${days} ${String(s.opens ?? '')}-${String(s.closes ?? '')}`.trim()
  })
  return [...plainHours, ...spec].filter(h => h.length > 3)
}

const areaNames = (v: unknown): string[] => arr(v).flatMap(a => (typeof a === 'string' ? [a] : typeof a === 'object' && a ? arr((a as Json).name) : [])).map(str).filter((s): s is string => !!s)

function ldFacts(nodes: LdNode[], drop: Drop) {
  const biz = nodes.filter(x => isBusiness(x.n))
  const ev = <T,>(x: LdNode, key: string, value: T): Src<T> => ({ value, source: 'jsonld', quote: ldQuote(x.raw, key), url: x.url })
  const name = rankedPick(biz.filter(x => isNamed(x.n) && str(x.n.name)).map(x => ({ key: str(x.n.name)!.toLowerCase(), item: ev(x, 'name', str(x.n.name)!) })), 'name', s => s.value, drop)
  const address = rankedPick(biz.flatMap(x => { const a = parseAddress(x.n.address); return a ? [{ key: JSON.stringify(a).toLowerCase(), item: ev(x, 'address', a) }] : [] }), 'address', s => s.value.line, drop)
  const hoursNode = biz.find(x => hoursOf(x.n).length)
  const hours = hoursNode ? [...new Set(hoursOf(hoursNode.n))].slice(0, 14).map(h => ev(hoursNode, arr(hoursNode.n.openingHours).length ? 'openingHours' : 'openingHoursSpecification', h)) : []
  const rated = biz.map(x => ({ x, a: x.n.aggregateRating as Json | undefined })).find(r => r.a && Number(r.a.ratingValue) > 0 && Number(r.a.ratingValue) <= 5)
  const count = rated ? Math.round(Number(rated.a!.reviewCount ?? rated.a!.ratingCount)) : 0
  const areas = new Map<string, Src<string>>()
  for (const x of biz) for (const a of areaNames(x.n.areaServed)) if (!areas.has(a.toLowerCase())) areas.set(a.toLowerCase(), ev(x, 'areaServed', a))
  return {
    name, address, hours,
    rating: rated ? ev(rated.x, 'ratingValue', Number(rated.a!.ratingValue)) : null,
    reviewCount: rated && count > 0 ? ev(rated.x, rated.a!.reviewCount !== undefined ? 'reviewCount' : 'ratingCount', count) : null,
    areaServed: [...areas.values()].slice(0, 20),
  }
}

// ---------- phones ----------

interface PhoneHit { digits: string; source: SourceKind; url: string; quote: string; header: boolean }
const NUM = /(?<!\d)(?:\(\d{3}\)\s*|\d{3}[ .-])\d{3}[ .-]\d{4}(?!\d)/g
const RANGES = /<(header|nav)\b[\s\S]*?<\/\1>/gi

// US numbers become 10 digits; other numbers keep their digits (8 to 15).
export function normalisePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, '')
  if (d.length === 11 && d[0] === '1') d = d.slice(1)
  return d.length >= 8 && d.length <= 15 ? d : null
}
const fakePhone = (d: string) => /^\d{3}555\d{4}$/.test(d) || /^(\d)\1{9}$/.test(d) || d === '1234567890' || d === '0123456789'

// "Fax:" right before the number (after the previous number, if any), "(fax)" after it, unless it is "phone/fax".
function isFaxLabel(before: string, after: string): boolean {
  const last = [...before.matchAll(NUM)].pop()
  const tail = (last ? before.slice(last.index! + last[0].length) : before).slice(-30)
  const label = `${tail} ${after.slice(0, 12)}`
  if (/(?:phone|tel|call|voice)\W{0,3}(?:\/|&|and)\W{0,3}fax|fax\W{0,3}(?:\/|&|and)\W{0,3}(?:phone|tel|voice)/i.test(label)) return false
  return /\bfax\b|\bf\s*[:.]\s*$/i.test(tail) || /^\W{0,3}(?:\(\s*fax\s*\)|fax\b(?!\W{0,15}[\d(]))/i.test(after)
}

function telHits(p: RawPage, drop: Drop, fax: Set<string>): PhoneHit[] {
  const ranges = [...p.html.matchAll(RANGES)].map(m => [m.index!, m.index! + m[0].length])
  const out: PhoneHit[] = []
  for (const m of p.html.matchAll(/<a\b[^>]*href=["']tel:([^"']*)["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    let raw = m[1]; try { raw = decodeURIComponent(raw) } catch { /* keep the raw href */ }
    const digits = normalisePhone(raw), quote = clip(m[0].slice(0, m[0].indexOf('>') + 1), 300)
    const at = m.index!, end = at + m[0].length
    if (!digits) { drop('phone', raw.trim() || '(empty)', 'tel link is not a phone number'); continue }
    if (fakePhone(digits)) { drop('phone', digits, 'placeholder or 555 number'); continue }
    if (isFaxLabel(plain(p.html.slice(Math.max(0, at - 260), at)), plain(p.html.slice(end, end + 60))) || /\bfax\b/i.test(m[2])) { fax.add(digits); drop('phone', digits, 'labelled fax'); continue }
    out.push({ digits, source: 'page', url: p.url, quote, header: ranges.some(([a, b]) => at >= a && at < b) })
  }
  return out
}

// A number the text labels "Fax: ..." anywhere on the site is never a phone.
function faxNumbers(pages: RawPage[]): Set<string> {
  const out = new Set<string>()
  for (const p of pages) {
    const text = plain(p.html)
    for (const m of text.matchAll(/\bfax\b\W{0,15}((?:\(\d{3}\)\s*|\d{3}[ .-])\d{3}[ .-]\d{4})/gi)) out.add(normalisePhone(m[1]) ?? '')
    for (const m of text.matchAll(/((?:\(\d{3}\)\s*|\d{3}[ .-])\d{3}[ .-]\d{4})\s*(?:\(\s*fax\s*\)|[-–—,/|]?\s*fax\b(?!\W{0,15}[\d(]))/gi)) out.add(normalisePhone(m[1]) ?? '')
  }
  out.delete('')
  return out
}

function ldPhones(nodes: LdNode[], drop: Drop): PhoneHit[] {
  const out: PhoneHit[] = []
  for (const x of nodes.filter(n => isBusiness(n.n))) for (const t of arr(x.n.telephone)) {
    const digits = typeof t === 'string' ? normalisePhone(t) : null
    if (!digits) continue
    if (fakePhone(digits)) drop('phone', digits, 'placeholder or 555 number')
    else out.push({ digits, source: 'jsonld', url: x.url, quote: ldQuote(x.raw, 'telephone'), header: false })
  }
  return out
}

// Last resort when no tel link and no jsonld phone exist: formatted numbers in visible text.
function textHits(pages: RawPage[], drop: Drop): PhoneHit[] {
  const out: PhoneHit[] = []
  for (const p of pages) {
    const text = plain(p.html)
    for (const m of text.matchAll(NUM)) {
      const digits = normalisePhone(m[0])!
      if (!p.html.includes(m[0])) continue
      if (fakePhone(digits)) { drop('phone', digits, 'placeholder or 555 number'); continue }
      if (isFaxLabel(text.slice(Math.max(0, m.index! - 40), m.index!), text.slice(m.index! + m[0].length, m.index! + m[0].length + 12))) { drop('phone', digits, 'labelled fax'); continue }
      out.push({ digits, source: 'page', url: p.url, quote: m[0], header: false })
    }
  }
  return out
}

function rankPhones(hits: PhoneHit[]): Src<string>[] {
  const groups = new Map<string, PhoneHit[]>()
  for (const h of hits) groups.set(h.digits, [...(groups.get(h.digits) ?? []), h])
  const score = (g: PhoneHit[]) => g.length + 3 * g.filter(h => h.header).length + (g.some(h => h.source === 'jsonld') ? 2 : 0)
  return [...groups.entries()].sort((a, b) => score(b[1]) - score(a[1])).map(([digits, g]) => {
    const best = g.find(h => h.source === 'jsonld') ?? g.find(h => h.header) ?? g[0]
    return { value: digits, source: best.source, quote: best.quote, url: best.url }
  })
}

function phoneFacts(pages: RawPage[], nodes: LdNode[], drop: Drop): Src<string>[] {
  const faxed = faxNumbers(pages)
  const dropFax = (hits: PhoneHit[]) => hits.filter(h => !faxed.has(h.digits) || (drop('phone', h.digits, 'labelled fax in page text'), false))
  const own = dropFax([...pages.flatMap(p => telHits(p, drop, faxed)), ...ldPhones(nodes, drop)])
  return rankPhones(own.length ? own : dropFax(textHits(pages, drop)))
}

// ---------- emails ----------

function emailFacts(pages: RawPage[], nodes: LdNode[], drop: Drop): Src<string>[] {
  const hits: Array<Src<string>> = []
  const take = (raw: string, source: SourceKind, quote: string, url: string) => {
    const value = raw.trim().toLowerCase()
    const bad = !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(value) ? 'not an email address' : placeholderReason(value)
    if (bad) drop('email', value, bad); else hits.push({ value, source, quote, url })
  }
  for (const p of pages) for (const m of p.html.matchAll(/<a\b[^>]*href=["']mailto:([^"'?]+)[^"']*["'][^>]*>/gi)) {
    let raw = m[1]; try { raw = decodeURIComponent(raw) } catch { /* keep raw */ }
    take(raw, 'page', clip(m[0], 300), p.url)
  }
  for (const x of nodes) for (const e of arr(x.n.email)) if (typeof e === 'string') take(e, 'jsonld', ldQuote(x.raw, 'email'), x.url)
  const count = new Map<string, number>()
  for (const h of hits) count.set(h.value, (count.get(h.value) ?? 0) + 1)
  const first = new Map<string, Src<string>>()
  for (const h of hits) if (!first.has(h.value) || h.source === 'jsonld') first.set(h.value, h)
  return [...first.values()].sort((a, b) => count.get(b.value)! - count.get(a.value)!)
}

const ldSameAs = (nodes: LdNode[]): Src<string>[] =>
  nodes.flatMap(x => arr(x.n.sameAs).filter((s): s is string => typeof s === 'string').map(value => ({ value, source: 'jsonld' as const, quote: ldQuote(x.raw, 'sameAs'), url: x.url })))

// ---------- entry point ----------

function ogSiteName(pages: RawPage[], drop: Drop): Src<string> | null {
  for (const p of pages) {
    const tag = /<meta[^>]+property=["']og:site_name["'][^>]*>/i.exec(p.html)?.[0]
    const value = tag ? str(/content=["']([^"']*)["']/i.exec(tag)?.[1]) : null
    if (!tag || !value) continue
    const bad = HOSTNAME.test(value) ? 'looks like a hostname' : placeholderReason(value)
    if (bad) drop('ogSiteName', value, bad); else return { value, source: 'page', quote: clip(tag, 300), url: p.url }
  }
  return null
}

export function hardFacts(pages: RawPage[]): HardFacts {
  const dropped: Dropped[] = []
  const seen = new Set<string>()
  const drop: Drop = (field, value, reason) => { const k = `${field}|${value}|${reason}`; if (!seen.has(k)) { seen.add(k); dropped.push({ field, value, reason }) } }
  const nodes = pages.flatMap(ldNodes)
  const ld = ldFacts(nodes, drop)
  const clean = <T,>(s: Src<T> | null, field: string, text: (v: T) => string): Src<T> | null => {
    const bad = s ? placeholderReason(text(s.value)) ?? (typeof s.value === 'string' && HOSTNAME.test(s.value) ? 'looks like a hostname' : null) : null
    if (s && bad) drop(field, text(s.value), bad)
    return s && !bad ? s : null
  }
  const phones = phoneFacts(pages, nodes, drop)
  return HardFactsSchema.parse({
    name: clean(ld.name, 'name', v => v),
    ogSiteName: ogSiteName(pages, drop),
    phone: phones[0] ?? null,
    otherPhones: phones.slice(1),
    emails: emailFacts(pages, nodes, drop),
    address: clean(ld.address, 'address', v => v.line),
    hours: ld.hours.filter(h => !placeholderReason(h.value) || (drop('hours', h.value, 'placeholder'), false)),
    rating: ld.rating, reviewCount: ld.reviewCount,
    areaServed: ld.areaServed,
    socials: socialFacts(pages, ldSameAs(nodes), drop),
    dropped,
  })
}

// Golden-run stage: phone and name from hard facts only.
export async function hardFactsStage(fx: Fixture): Promise<StageOutput> {
  const f = hardFacts(loadHtml(fx))
  return {
    name: f.name?.value ?? f.ogSiteName?.value ?? null,
    phones: [f.phone, ...f.otherPhones].filter((p): p is NonNullable<typeof p> => !!p).map(p => p.value),
    address: null, hours: [], services: [], reviews: [], areas: [], photos: [],
  }
}
