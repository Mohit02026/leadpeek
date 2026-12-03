import { createHash } from 'node:crypto'
import { cleanHtml } from '../../../pitch/fetchSite'
import { readJsonLd } from '../../../pitch/fetch/meta'
import { cleanText, decodeTwice } from '../../../pitch/fetch/text'
import { homepageFactsOf } from './homepageFacts'
import { phonesIn } from './phones'
import type { PageFacts } from './types'

// One fetched page reduced to the facts the six defect checks need. Reuses the
// pitch cleaner (status detection incl. bot walls, reader-visible blocks,
// JSON-LD) so a challenge screen is never read as page content.

const LOCAL_TYPE = /^(LocalBusiness|.*(?:Business|Salon|Spa|Clinic|Dentist|Physician|Plumber|Electrician|Contractor|Attorney|LegalService|Store|Restaurant|AutoRepair|Gym|HealthClub|Locksmith|Notary|Optician|Pharmacy|Hospital|Veterinary|Hotel|Accountant))$/i
const NOT_LOCAL = /^(WebSite|WebPage|Organization|Corporation|Person|Article|BlogPosting|BreadcrumbList|ItemList|ListItem|ImageObject|ReadAction|SearchAction|PostalAddress|ContactPoint|OfferCatalog|FAQPage|Question|Answer|CollectionPage|AboutPage|ContactPage|Product|Service)$/i

export const normaliseText = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const countWords = (s: string): number => (s.trim() ? s.trim().split(/\s+/).length : 0)

function typesOf(node: unknown, out: Set<string>): void {
  if (Array.isArray(node)) { node.forEach(n => typesOf(n, out)); return }
  if (node === null || typeof node !== 'object') return
  for (const [k, v] of Object.entries(node)) {
    if (k !== '@type') { typesOf(v, out); continue }
    for (const t of Array.isArray(v) ? v : [v]) if (typeof t === 'string') out.add(t.replace(/^.*[/#]/, ''))
  }
}

export function schemaTypesIn(html: string): string[] {
  const out = new Set<string>()
  typesOf(readJsonLd(html), out)
  for (const m of html.matchAll(/itemtype\s*=\s*["']https?:\/\/schema\.org\/([A-Za-z]+)["']/gi)) out.add(m[1])
  return [...out]
}

export const localTypes = (types: string[]): string[] => types.filter(t => LOCAL_TYPE.test(t) && !NOT_LOCAL.test(t))

interface HeadingMatch { level: number; text: string }

// Body headings in document order, without de-duplication: the header, footer and nav are cut first.
function bodyHeadings(html: string): HeadingMatch[] {
  const body = html.replace(/<!--[^]*?-->|<(script|style|noscript|template|header|footer|nav|aside)\b[^>]*>[^]*?<\/\1\s*>/gi, ' ')
  return [...body.matchAll(/<h([1-6])\b[^>]*>([^]*?)<\/h[1-6]\s*>/gi)]
    .map(m => ({ level: Number(m[1]), text: cleanText(decodeTwice(m[2].replace(/<[^>]+>/g, ' '))) }))
    .filter(h => /[\p{L}\p{N}]/u.test(h.text))
}

export function headingsIn(html: string): string[] {
  return [...new Set(bodyHeadings(html).map(h => h.text))]
}

// The same headings as headingsIn, as levels (1-6) in document order; repeats are kept.
export function headingLevelsIn(html: string): number[] {
  return bodyHeadings(html).map(h => h.level)
}

const META_DESCRIPTION_MAX = 400
const META_TAG = /<meta\b[^>]*>/gi

// Trimmed and capped; undefined when nothing is left, so an empty description is never stored.
export function cleanMetaDescription(raw: string | null | undefined): string | undefined {
  const text = cleanText(raw ?? '').slice(0, META_DESCRIPTION_MAX).trim()
  return text || undefined
}

// Attributes are matched after whitespace so data-content="..." is not read as content="...".
const attrValue = (tag: string, name: string): string | undefined => {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))
  return m ? (m[1] ?? m[2]) : undefined
}

// The page's own description, else the Open Graph one. Commented-out tags are skipped.
export function metaDescriptionIn(html: string): string | undefined {
  const tags = [...html.replace(/<!--[^]*?-->/g, ' ').matchAll(META_TAG)].map(m => m[0])
  const find = (key: 'name' | 'property', value: string): string | undefined => {
    for (const tag of tags) {
      if (attrValue(tag, key)?.trim().toLowerCase() !== value) continue
      const text = cleanMetaDescription(decodeTwice(attrValue(tag, 'content') ?? ''))
      if (text) return text
    }
    return undefined
  }
  return find('name', 'description') ?? find('property', 'og:description')
}

export function pathOf(url: string): string {
  try { const u = new URL(url); return decodeURI(u.pathname) + u.search } catch { return url }
}

const hash = (s: string): string => createHash('sha1').update(s).digest('hex')

const SKETCH_SIZE = 32
const SHINGLE_WORDS = 4

// The smallest hashes of the page's 4-word runs (a bottom-k sketch): two pages with near-identical text share most of them,
// two pages that only share a title share almost none.
export function sketchOf(norm: string): number[] {
  const w = norm.split(' ').filter(Boolean)
  const hashes = new Set<number>()
  for (let i = 0; i + SHINGLE_WORDS <= w.length; i++) hashes.add(createHash('sha1').update(w.slice(i, i + SHINGLE_WORDS).join(' ')).digest().readUInt32BE(0))
  return [...hashes].sort((a, b) => a - b).slice(0, SKETCH_SIZE)
}

export function factsFromHtml(html: string, url: string, httpStatus: number | null): PageFacts {
  const page = cleanHtml(html, url, httpStatus)
  const readable = page.status === 'ok' || page.status === 'needs-js'
  const main = page.blocks.filter(b => b.tag === 'main').map(b => b.text).join(' ')
  const norm = normaliseText(main)
  const types = readable ? schemaTypesIn(html) : []
  const visible = page.blocks.filter(b => b.tag !== 'nav').map(b => b.text).join(' ')
  const home = page.status === 'ok' ? homepageFactsOf(html, url, visible) : undefined
  const description = readable ? metaDescriptionIn(html) : undefined
  return {
    url,
    path: pathOf(url),
    title: page.title,
    status: page.status,
    httpStatus,
    redirected: false,
    words: readable ? countWords(norm) : 0,
    bodyHash: readable && norm ? hash(norm) : null,
    ...(readable && norm ? { bodySketch: sketchOf(norm) } : {}),
    headings: readable ? headingsIn(html) : [],
    ...(readable ? { headingLevels: headingLevelsIn(html) } : {}),
    ...(description ? { metaDescription: description } : {}),
    phones: readable ? phonesIn(html) : [],
    schemaTypes: types,
    localBusinessTypes: localTypes(types),
    links: page.links.map(l => ({ href: l.href, text: l.text })),
    ...(home ? { home } : {}),
  }
}

const sameTarget = (a: string, b: string): boolean => {
  const key = (u: string): string => { try { const x = new URL(u); return `${x.hostname.replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}${x.search}`.toLowerCase() } catch { return u } }
  return key(a) === key(b)
}

// A response for a sitemap URL, reduced to facts. Non-HTML bodies count as unreadable.
export function factsFromResponse(requested: string, finalUrl: string, httpStatus: number | null, contentType: string, body: string): PageFacts {
  const html = /html|xml/i.test(contentType) || contentType === '' ? body : ''
  return { ...factsFromHtml(html, finalUrl, httpStatus), redirected: !sameTarget(requested, finalUrl) }
}
