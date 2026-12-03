import { readJsonLd } from '../../../pitch/fetch/meta'
import type { Json } from '../../../pitch/fetch/meta'
import { decodeTwice } from '../../../pitch/fetch/text'
import type { HomepageFacts } from '../../types'

// Facts only the homepage can answer. Both read paths (our crawl and the hosted
// Apify read) hand over the same HTML with its JSON-LD, so one reader serves both.

type Address = NonNullable<HomepageFacts['address']>

// Phrases a template leaves behind. Matched as plain text, so a real page that happens to
// print "[city]" in a code sample is the only false positive, and that is worth seeing.
const PLACEHOLDERS = ['[street name]', '[city]', '[phone]', '[insert', 'lorem ipsum', 'your text here', 'insert text here', 'your title here']
const EXCERPT_CHARS = 600
const HOURS_MAX = 10
const YEAR = /\b(20\d{2})\b/g

export function isHomepage(url: string): boolean {
  try { return /^\/(index\.(html?|php|aspx))?$/i.test(new URL(url).pathname) } catch { return false }
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) ? n : null
}
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null)

function firstOf<T>(nodes: Json[], pick: (n: Json) => T | null): T | null {
  for (const n of nodes) {
    const v = pick(n)
    if (v !== null) return v
  }
  return null
}

function addressOf(n: Json): Address | null {
  if (typeof n.address === 'string') return str(n.address) ? { street: str(n.address), locality: null, region: null, postal: null } : null
  const a = obj(n.address)
  if (!a) return null
  const out: Address = { street: str(a.streetAddress), locality: str(a.addressLocality), region: str(a.addressRegion), postal: str(a.postalCode) }
  return Object.values(out).some(v => v !== null) ? out : null
}

function geoOf(n: Json): { latitude: number; longitude: number } | null {
  const g = obj(n.geo)
  const latitude = num(g?.latitude)
  const longitude = num(g?.longitude)
  return latitude !== null && longitude !== null ? { latitude, longitude } : null
}

// "Mo, Tu 09:00-17:00": the days and the opening window, as the page wrote them.
function specText(s: unknown): string | null {
  const o = obj(s)
  const days = asList(o?.dayOfWeek).map(str).filter((d): d is string => d !== null).map(d => d.replace(/^.*\//, ''))
  const opens = str(o?.opens)
  const closes = str(o?.closes)
  return days.length && opens && closes ? `${days.join(', ')} ${opens}-${closes}` : null
}

function hoursOf(nodes: Json[]): { present: boolean; raw: string[] } {
  const raw = nodes
    .flatMap(n => [...asList(n.openingHours).map(str), ...asList(n.openingHoursSpecification).map(specText)])
    .filter((s): s is string => s !== null)
    .slice(0, HOURS_MAX)
    .map(s => s.slice(0, 160))
  return { present: raw.length > 0, raw }
}

// Script, style and comment bodies are not text a visitor reads; footer and nav text is kept, since a stale
// copyright year or a template phone sits there.
const rawText = (html: string): string => decodeTwice(
  html.replace(/<!--[^]*?-->|<(script|style|noscript|template)\b[^>]*>[^]*?<\/\1\s*>/gi, ' ').replace(/<[^>]+>/g, ' '),
).replace(/\s+/g, ' ').trim()

// The excerpt is the cleaned text a reader sees. Years and placeholders read the raw text: the cleaner drops
// template filler such as "lorem ipsum", which is exactly what the placeholder check has to find.
export function homepageFactsOf(html: string, url: string, cleanedText: string): HomepageFacts | undefined {
  if (!isHomepage(url)) return undefined
  const nodes = readJsonLd(html)
  const raw = rawText(html)
  const lower = raw.toLowerCase()
  return {
    address: firstOf(nodes, addressOf),
    telephone: firstOf(nodes, n => str(n.telephone)),
    geo: firstOf(nodes, geoOf),
    hours: hoursOf(nodes),
    textExcerpt: cleanedText.replace(/\s+/g, ' ').trim().slice(0, EXCERPT_CHARS),
    years: [...new Set([...raw.matchAll(YEAR)].map(m => Number(m[1])))].slice(0, 20),
    placeholders: PLACEHOLDERS.filter(p => lower.includes(p)),
  }
}
