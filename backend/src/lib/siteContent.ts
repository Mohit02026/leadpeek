// Pulls a business's real content out of its own pages: name, contact, hours,
// services, reviews, cities. Pure code, no AI. Every value comes straight from
// the HTML, so nothing here can be invented. Where a site hides content behind
// JavaScript or a bot wall, the result says so instead of guessing.

export interface SiteContent {
  rendered: 'static' | 'needs-js' | 'blocked'
  name: string | null
  phones: string[]
  emails: string[]
  address: string | null
  hours: string[]
  socials: string[]
  services: Array<{ name: string; url: string | null }>
  reviews: Array<{ author: string; text: string; via: string }>
  rating: { value: number; count: number } | null
  cities: Array<{ name: string; url: string }>
  schemaTypes: string[]
}

const decode = (s: string) => s.replace(/\uFFFD/g, '-').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#8217;/g, '’').replace(/&#8211;/g, '–').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
export const plain = (s: string) => decode(s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const uniq = <T>(xs: T[]) => [...new Set(xs)]
const BLOCKED = /just a moment|attention required|verify you are (a )?human|access denied|captcha|performing security verification|enable javascript and cookies/i

type Json = Record<string, unknown>

function ldBlocks(html: string): Json[] {
  const out: Json[] = []
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(m[1].trim()) as Json | Json[]
      for (const node of Array.isArray(parsed) ? parsed : [parsed]) out.push(...((node['@graph'] as Json[] | undefined) ?? [node]))
    } catch { /* a broken block is skipped */ }
  }
  return out
}

const typesOf = (n: Json): string[] => [n['@type']].flat().filter((t): t is string => typeof t === 'string')
const LOCAL = /business|plumber|electrician|dentist|salon|spa|store|restaurant|clinic|physician|attorney|contractor|roofing|hvac|gym|studio|repair|cleaning|veterinar|accountant|realestate|painter|landscap/i

export function detectRendering(html: string): SiteContent['rendered'] {
  const text = plain(html)
  if (BLOCKED.test(text.slice(0, 600)) || (text.length < 800 && BLOCKED.test(html))) return 'blocked'
  const shell = /id=["'](__next|root|app|__nuxt)["']/i.test(html)
  return text.length < 400 && shell ? 'needs-js' : 'static'
}

function nameOf(html: string, ld: Json[]): string | null {
  const biz = ld.find(n => typesOf(n).some(t => LOCAL.test(t)) && typeof n.name === 'string')
  if (biz) return decode(String(biz.name))
  const og = /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i.exec(html)?.[1]
  if (og) return decode(og)
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
  return title ? plain(title).split(/\s[|–—-]\s/).pop()?.trim() || null : null
}

function addressOf(ld: Json[], text: string): string | null {
  const a = ld.map(n => n.address).find(x => x && typeof x === 'object') as Json | undefined
  if (a && a.streetAddress) return [a.streetAddress, a.addressLocality, [a.addressRegion, a.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return /\b\d{2,5}\s+[A-Z][\w.]*(?:\s+[\w.]+){0,4},?\s+(?:Suite|Ste|Unit|#)?[^,]{0,12},?\s*[A-Z][a-z]+(?:\s[A-Z][a-z]+)?,?\s+[A-Z]{2}\s+\d{5}\b/.exec(text)?.[0] ?? null
}

function hoursOf(ld: Json[], text: string): string[] {
  const spec = ld.flatMap(n => [n.openingHours].flat().filter((x): x is string => typeof x === 'string'))
  if (spec.length) return spec.slice(0, 7)
  const days = /(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?\s*(?:[-–to]+\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\.?\s*)?:?\s*\d{1,2}(?::\d\d)?\s*(?:a\.?m\.?|p\.?m\.?)[^.]{0,30}/gi
  return uniq([...text.matchAll(days)].map(m => m[0].trim())).slice(0, 7)
}

const SOCIAL = /https?:\/\/(?:www\.)?(?:facebook|instagram|yelp|linkedin|twitter|x|youtube|tiktok|nextdoor|angi|houzz)\.com\/[^"'\s<>]+/gi

function reviewsOf(html: string, ld: Json[]): SiteContent['reviews'] {
  const out: SiteContent['reviews'] = []
  for (const n of ld) for (const r of [n.review].flat().filter(Boolean) as Json[]) {
    const body = typeof r.reviewBody === 'string' ? plain(r.reviewBody) : ''
    const author = typeof (r.author as Json | undefined)?.name === 'string' ? String((r.author as Json).name) : typeof r.author === 'string' ? r.author : ''
    if (body.length >= 25 && author) out.push({ author, text: body, via: 'json-ld' })
  }
  const names = [...html.matchAll(/class=["'][^"']*(?:ti-name|grw-name|elfsight[^"']*author|review-?author|reviewer-?name)[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|span|a|strong|h\d)>/gi)].map(m => plain(m[1]))
  const texts = [...html.matchAll(/class=["'][^"']*(?:ti-review-text|grw-review-text|review-?text|review-?content|review__text)[^"']*["'][^>]*>([\s\S]*?)<\/(?:span|div|p)>/gi)].map(m => plain(m[1]))
  texts.forEach((t, i) => { if (t.length >= 25 && names[i]) out.push({ author: names[i], text: t, via: 'widget' }) })
  const seen = new Set<string>()
  return out.filter(r => !seen.has(r.text) && seen.add(r.text)).slice(0, 12)
}

function ratingOf(ld: Json[]): SiteContent['rating'] {
  for (const n of ld) {
    const a = n.aggregateRating as Json | undefined
    const value = Number(a?.ratingValue), count = Number(a?.reviewCount ?? a?.ratingCount)
    if (a && value > 0 && count > 0) return { value, count }
  }
  return null
}

// "Round Rock, TX" is a place, never a service.
const CITY_NAME = /^[A-Z][A-Za-z.' -]{2,28},\s*[A-Z]{2}$/
const NOT_SERVICE = /contact|about|blog|news|privacy|terms|login|cart|careers|faq|gallery|review|testimonial|home|location|area|sitemap|accessib|coupon|financ|team|our-story|shop|account|search|tel:|mailto:|#/i

// Services come from the first section that is headed like "Our services", else from navigation links.
function servicesOf(html: string, base: string): SiteContent['services'] {
  const head = /<h[1-3][^>]*>\s*(?:our\s+)?(?:[\w\s&,-]{0,20})(?:services|what we (?:do|offer|fix)|treatments|specialt(?:y|ies)|menu|practice areas)[^<]{0,40}<\/h[1-3]>/i.exec(html)
  const zone = head ? html.slice(head.index!, head.index! + 7000) : ''
  const fromHeadings = [...zone.matchAll(/<h[2-5][^>]*>(?:\s*<a[^>]+href=["']([^"']+)["'][^>]*>)?([\s\S]*?)<\/h[2-5]>/gi)]
    .map(m => ({ name: plain(m[2]), url: m[1] ? abs(m[1], base) : null })).filter(s => s.name.length >= 3 && s.name.length <= 60 && !NOT_SERVICE.test(s.name) && !CITY_NAME.test(s.name))
  if (fromHeadings.length >= 3) return uniqBy(fromHeadings).slice(0, 12)
  const links = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m => ({ name: plain(m[2]), url: abs(m[1], base) }))
    .filter(l => l.url && sameSite(l.url, base) && l.name.length >= 4 && l.name.length <= 50 && l.name.split(' ').length <= 6 && !CITY_NAME.test(l.name) && !NOT_SERVICE.test(`${l.name} ${new URL(l.url).pathname}`) && new URL(l.url).pathname.split('/').filter(Boolean).length <= 2)
  return uniqBy(links).slice(0, 12)
}

const uniqBy = <T extends { name: string }>(xs: T[]) => { const s = new Set<string>(); return xs.filter(x => { const k = x.name.toLowerCase(); return !s.has(k) && s.add(k) }) }
const abs = (u: string, base: string): string | null => { try { return new URL(u, base).href } catch { return null } }
const sameSite = (u: string, base: string) => { try { return new URL(u).hostname.replace(/^www\./, '') === new URL(base).hostname.replace(/^www\./, '') } catch { return false } }

function citiesOf(html: string, base: string): SiteContent['cities'] {
  const found = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m => ({ name: plain(m[2]), url: abs(m[1], base) ?? '' }))
    .filter(c => /^[A-Z][A-Za-z.' -]{2,28},\s*[A-Z]{2}$/.test(c.name) && sameSite(c.url, base))
  return uniqBy(found).slice(0, 14)
}

export function extractContent(html: string, pageUrl: string): SiteContent {
  const ld = ldBlocks(html)
  const text = plain(html)
  return {
    rendered: detectRendering(html),
    name: nameOf(html, ld),
    phones: uniq([...html.matchAll(/href=["']tel:([^"']+)["']/gi)].map(m => decodeURIComponent(m[1]).replace(/[^\d+]/g, '')).filter(p => p.replace(/\D/g, '').length >= 10)),
    emails: uniq([...html.matchAll(/href=["']mailto:([^"'?]+)/gi)].map(m => m[1].toLowerCase())),
    address: addressOf(ld, text),
    hours: hoursOf(ld, text),
    socials: uniq([...html.matchAll(SOCIAL)].map(m => m[0].replace(/[).,]+$/, ''))).slice(0, 8),
    services: servicesOf(html, pageUrl),
    reviews: reviewsOf(html, ld),
    rating: ratingOf(ld),
    cities: citiesOf(html, pageUrl),
    schemaTypes: uniq(ld.flatMap(typesOf)).slice(0, 10),
  }
}

// What a page assembled from blocks could honestly show, given what was found.
export function readiness(c: SiteContent, photos: number): Record<string, boolean> {
  return {
    heroPhoto: photos >= 1, gallery: photos >= 3, services4: c.services.length >= 4, reviews3: c.reviews.length >= 3,
    hours: c.hours.length > 0, address: !!c.address, phone: c.phones.length > 0, cities4: c.cities.length >= 4,
  }
}
