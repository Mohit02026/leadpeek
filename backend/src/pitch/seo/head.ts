import type { Facts } from '../types'

// The SEO part of every page head is written here, by code, from Facts: robots, canonical,
// Open Graph, Twitter card and favicon. The model never writes these. Two variants of the same
// page: preview (noindex, no canonical, so it can never compete with the client's real page)
// and launch (indexable, canonical = the client's own URL). Title and description stay with the
// caller because each page builder words them; the gate checks their length and keywords.

export type SeoMode = 'preview' | 'launch'

export const SEO_START = '<!--seo:start-->'
export const SEO_END = '<!--seo:end-->'
const BLOCK = new RegExp(`${SEO_START}[\\s\\S]*?${SEO_END}`)

export const escAttr = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function canonicalUrl(f: Facts): string {
  const u = new URL(f.business.url)
  u.hash = ''
  u.search = ''
  return u.toString()
}

// A flat letter mark: no external request, so the browser never asks for /favicon.ico.
function favicon(f: Facts): string {
  const letter = (f.business.name.value.trim()[0] ?? 'A').toUpperCase().replace(/[^A-Z0-9]/, 'A')
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='%231f2a2e'/><text x='16' y='23' font-size='20' text-anchor='middle' fill='%23fff'>${letter}</text></svg>`
  return `<link rel="icon" href="data:image/svg+xml,${svg.replace(/#/g, '%23')}">`
}

export function shareImage(f: Facts): { url: string; alt: string } | null {
  const hero = f.photos.hero
  return hero && /^https:\/\//i.test(hero.url) ? { url: hero.url, alt: hero.alt || f.business.name.value } : null
}

export interface SeoMeta { facts: Facts; title: string; meta: string; mode: SeoMode }

function ogTags(i: SeoMeta, img: { url: string; alt: string } | null): string[] {
  const { facts: f, mode } = i
  const tags = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${escAttr(f.business.name.value)}">`,
    `<meta property="og:locale" content="en_US">`,
    `<meta property="og:title" content="${escAttr(i.title)}">`,
    `<meta property="og:description" content="${escAttr(i.meta)}">`,
  ]
  if (mode === 'launch') tags.push(`<meta property="og:url" content="${escAttr(canonicalUrl(f))}">`)
  if (img) tags.push(`<meta property="og:image" content="${escAttr(img.url)}">`, `<meta property="og:image:alt" content="${escAttr(img.alt)}">`)
  return tags
}

function twitterTags(i: SeoMeta, img: { url: string; alt: string } | null): string[] {
  const tags = [
    `<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${escAttr(i.title)}">`,
    `<meta name="twitter:description" content="${escAttr(i.meta)}">`,
  ]
  if (img) tags.push(`<meta name="twitter:image" content="${escAttr(img.url)}">`)
  return tags
}

export function seoMeta(i: SeoMeta): string {
  const img = shareImage(i.facts)
  const robots = i.mode === 'preview' ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'
  const lines = [`<meta name="robots" content="${robots}">`]
  if (i.mode === 'launch') lines.push(`<link rel="canonical" href="${escAttr(canonicalUrl(i.facts))}">`)
  lines.push(...ogTags(i, img), ...twitterTags(i, img), favicon(i.facts))
  return [SEO_START, ...lines, SEO_END].join('\n')
}

const decode = (s: string): string => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

// Turns a built preview page into its launch copy: only the SEO block changes.
export function launchVariant(html: string, facts: Facts): string {
  const title = decode(/<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '')
  const meta = decode(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ?? '')
  if (!BLOCK.test(html)) throw new Error('page has no seo block to turn into the launch variant')
  return html.replace(BLOCK, seoMeta({ facts, title, meta, mode: 'launch' }))
}

// For hand-built pages that predate the code-written head: swaps their robots and canonical
// lines for the standard preview block so the gate judges them the way it judges generated pages.
export function withSeoBlock(html: string, facts: Facts): string {
  const title = decode(/<title>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '')
  const meta = decode(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ?? '')
  const clean = html.replace(BLOCK, '').replace(/<meta[^>]+name=["']robots["'][^>]*>\s*/gi, '').replace(/<link[^>]+rel=["']canonical["'][^>]*>\s*/gi, '')
  return clean.replace(/<\/head>/i, `${seoMeta({ facts, title, meta, mode: 'preview' })}\n</head>`)
}
