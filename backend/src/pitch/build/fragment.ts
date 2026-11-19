import { digits, normaliseUrl } from './facts'
import type { PhotoRef } from './facts'
import { isSocialUrl } from './social'
import type { Row } from './types'

// Normalises one block of builder markup: right root element and id, no
// scripts or styles, links only to the client's URLs, images only the client's
// own photos with alt/width/height/loading, one H1 (hero only).

export interface FragmentRules { allowed: Set<string>; phoneDigits: string[]; photos: Map<string, PhotoRef>; socials: string[] }
export interface Normalised { html: string; dropped: string[]; issues: string[] }

const STRIP = /<(script|style|iframe|object|form|noscript)\b[\s\S]*?<\/\1\s*>|<(link|meta|embed|base)\b[^>]*>/gi
const attr = (tag: string, name: string): string | null => new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(2).find(v => v !== undefined) ?? null
const setAttr = (tag: string, name: string, value: string): string =>
  attr(tag, name) !== null ? tag.replace(new RegExp(`\\s${name}\\s*=\\s*("[^"]*"|'[^']*')`, 'i'), ` ${name}="${value}"`) : tag.replace(/\s*\/?>$/, m => ` ${name}="${value}"${m.trim() === '/>' ? ' />' : '>'}`)

export function rootTag(row: Row): 'header' | 'footer' | 'section' {
  return row.kind === 'header' ? 'header' : row.kind === 'footer' ? 'footer' : 'section'
}

function root(html: string, row: Row, dropped: string[]): string {
  const tag = rootTag(row)
  let out = html.trim()
  const first = /^<([a-z][\w-]*)\b[^>]*>/i.exec(out)
  if (!first || first[1].toLowerCase() !== tag || !out.toLowerCase().endsWith(`</${tag}>`)) {
    dropped.push(`root was <${first?.[1] ?? 'text'}>; wrapped in <${tag}>`)
    out = `<${tag}>${out}</${tag}>`
  }
  const open = /^<[^>]+>/.exec(out)?.[0] ?? `<${tag}>`
  let fixed = setAttr(setAttr(open, 'id', row.id), 'data-section', row.kind)
  fixed = setAttr(fixed, 'data-ledger', row.ledgerRows.join(' '))
  return fixed + out.slice(open.length)
}

function allowedHref(href: string, r: FragmentRules): boolean {
  if (href.startsWith('#')) return true
  if (/^mailto:/i.test(href)) return true
  if (/^tel:/i.test(href)) return r.phoneDigits.includes(digits(href).slice(-10))
  return r.allowed.has(normaliseUrl(href))
}

function links(html: string, r: FragmentRules, dropped: string[]): string {
  return html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (whole, attrs: string, inner: string) => {
    const href = attr(`<a${attrs}>`, 'href') ?? ''
    // Social links are code-owned icon links (data-slot="socials"); a model-written one is removed whole.
    if (/^https?:/i.test(href) && isSocialUrl(href, r.socials)) { dropped.push(`social link "${href.slice(0, 60)}" (code inserts icon links)`); return '' }
    if (allowedHref(href, r)) return whole
    dropped.push(`link to "${href.slice(0, 80)}" (not a client URL)`)
    return inner
  })
}

function image(tag: string, r: FragmentRules, eager: boolean, dropped: string[]): string {
  const src = attr(tag, 'src') ?? ''
  const photo = r.photos.get(src)
  if (!photo && !src.startsWith('data:image/svg')) { dropped.push(`image "${src.slice(0, 80)}" (not a client photo)`); return '' }
  let out = tag
  if (attr(out, 'alt') === null) out = setAttr(out, 'alt', photo?.alt ?? '')
  if (photo?.width && attr(out, 'width') === null) out = setAttr(out, 'width', String(photo.width))
  if (photo?.height && attr(out, 'height') === null) out = setAttr(out, 'height', String(photo.height))
  out = setAttr(out, 'loading', eager ? 'eager' : 'lazy')
  if (eager) out = setAttr(out, 'fetchpriority', 'high')
  return setAttr(out, 'decoding', 'async')
}

function images(html: string, r: FragmentRules, isHero: boolean, dropped: string[]): string {
  let first = isHero
  return html.replace(/<img\b[^>]*>/gi, tag => {
    const out = image(tag, r, first && r.photos.has(attr(tag, 'src') ?? ''), dropped)
    if (out && r.photos.has(attr(tag, 'src') ?? '')) first = false
    return out
  })
}

function headings(html: string, isHero: boolean, issues: string[]): string {
  if (!isHero) return html.replace(/<(\/?)h1\b/gi, '<$1h2')
  const n = (html.match(/<h1\b/gi) ?? []).length
  if (n === 0) issues.push('the hero has no <h1>')
  let seen = 0
  return html.replace(/<(\/?)h1\b/gi, (m, close: string) => {
    if (!close) seen++
    return seen > 1 ? `<${close}h2` : m
  })
}

export function normalise(html: string, row: Row, r: FragmentRules): Normalised {
  const dropped: string[] = [], issues: string[] = []
  let out = html.replace(STRIP, m => { dropped.push(`<${/<(\w+)/.exec(m)?.[1] ?? '?'}> element`); return '' })
  out = out.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, () => { dropped.push('inline event handler'); return '' })
  out = root(out, row, dropped)
  out = links(out, r, dropped)
  // The header logo is the first image on the page, so it loads eagerly like the hero image.
  out = images(out, r, row.kind === 'hero' || row.kind === 'header', dropped)
  out = headings(out, row.kind === 'hero', issues)
  return { html: out, dropped, issues }
}
