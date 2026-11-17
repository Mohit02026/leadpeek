import { absolutise } from './meta'
import { LabelJoiner } from './hours'
import { childCtx, isNoise, parseAttrs, ROOT } from './regions'
import type { Attrs, Ctx, Tag } from './regions'
import { cleanText, decodeEntities, decodeTwice, isPlaceholder } from './text'

export interface Block { tag: Tag; text: string }
export interface Link { href: string; text: string; tag: Tag }
export interface Img { src: string; alt: string; nearestHeading: string | null; tag: Tag }
export interface Walked { blocks: Block[]; links: Link[]; images: Img[] }

interface Entry { name: string; ctx: Ctx; navRoot: boolean }
interface Anchor { href: string; tag: Tag; text: string; alt: string }

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const SKIP = new Set(['svg', 'select', 'textarea', 'canvas', 'audio', 'video', 'object', 'map', 'iframe'])
const INLINE = new Set(['a', 'span', 'b', 'strong', 'i', 'em', 'u', 'small', 'sup', 'sub', 'abbr', 'cite', 'code', 'mark', 'label', 'time', 'font', 'big', 's', 'q', 'bdi', 'bdo', 'wbr'])
const TOKEN = /<!--[^]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g
const IMG_SRC = ['data-src', 'data-lazy-src', 'data-original', 'data-image', 'data-lazy', 'src']
const NOT_PHOTO = /(?:^|[/_.-])(?:spacer|blank|pixel|placeholder|transparent|1x1)(?:[/_.-]|$)|facebook\.com\/tr|doubleclick|googleadservices/i

class Walker {
  private stack: Entry[] = [{ name: '#root', ctx: ROOT, navRoot: false }]
  private buf = ''
  private navParts: string[] = []
  private anchors: Anchor[] = []
  private skip: { name: string; depth: number } | null = null
  private lastHeading: string | null = null
  private seen = new Set<string>()
  private seenLinks = new Set<string>()
  private seenImgs = new Set<string>()
  private joiner = new LabelJoiner()
  out: Walked = { blocks: [], links: [], images: [] }

  constructor(private base: string) {}

  private get top(): Entry { return this.stack[this.stack.length - 1] }

  run(html: string): Walked {
    for (const m of html.matchAll(TOKEN)) {
      if (m[4] !== undefined) this.text(m[4])
      else if (m[2] !== undefined) m[1] ? this.close(m[2].toLowerCase()) : this.open(m[2].toLowerCase(), m[3])
    }
    this.flush()
    for (const b of this.joiner.end()) this.addBlock(b.tag, b.text)
    this.emitNav()
    return this.out
  }

  private text(raw: string): void {
    if (this.skip) return
    const t = decodeTwice(raw)
    this.buf += t
    const a = this.anchors[this.anchors.length - 1]
    if (a) a.text += t
  }

  // Day label + time blocks are joined before dedupe, so "Closed" or the same
  // times under two day groups are not lost as repeats.
  private pushBlock(tag: Tag, text: string): void {
    if (isPlaceholder(text) || !/[\p{L}\p{N}]/u.test(text)) return
    for (const b of this.joiner.feed(tag, text)) this.addBlock(b.tag, b.text)
  }

  private addBlock(tag: Tag, text: string): void {
    const key = `${tag}|${text}`
    if (!this.seen.has(key)) { this.seen.add(key); this.out.blocks.push({ tag, text }) }
  }

  private flush(): void {
    const text = cleanText(this.buf)
    this.buf = ''
    if (!text) return
    if (this.stack.some(e => /^h[1-6]$/.test(e.name))) this.lastHeading = text
    if (this.top.ctx.region === 'nav') this.navParts.push(text)
    else this.pushBlock(this.top.ctx.region, text)
  }

  // A navigation menu becomes one block: its items joined with " | ".
  private emitNav(): void {
    const parts = [...new Set(this.navParts)].slice(0, 60)
    this.navParts = []
    if (parts.length) this.pushBlock('nav', parts.join(' | '))
  }

  private open(name: string, attrSrc: string): void {
    const attrs = parseAttrs(attrSrc)
    if (this.skip) { if (name === this.skip.name && !VOID.has(name)) this.skip.depth++; return }
    if (SKIP.has(name) || (!VOID.has(name) && isNoise(attrs))) {
      if (!VOID.has(name) && !attrSrc.trimEnd().endsWith('/')) this.skip = { name, depth: 1 }
      return
    }
    if (name === 'img') return this.image(attrs)
    if (name === 'br') { this.buf += ' '; return }
    this.background(attrs)
    if (VOID.has(name)) return
    if (!INLINE.has(name)) this.flush()
    this.push(name, attrs, attrSrc)
  }

  private push(name: string, attrs: Attrs, attrSrc: string): void {
    if (attrSrc.trimEnd().endsWith('/')) return
    const parent = this.top.ctx
    const ctx = childCtx(name, attrs, parent)
    this.stack.push({ name, ctx, navRoot: ctx.region === 'nav' && parent.region !== 'nav' })
    if (name === 'a') this.anchors.push({ href: attrs.href ?? '', tag: ctx.region, text: '', alt: '' })
  }

  private close(name: string): void {
    if (this.skip) {
      if (name === this.skip.name && --this.skip.depth === 0) this.skip = null
      return
    }
    const idx = this.stack.map(e => e.name).lastIndexOf(name)
    if (idx < 1) return
    if (!INLINE.has(name)) this.flush()
    while (this.stack.length > idx) this.pop()
  }

  private pop(): void {
    const e = this.stack.pop()
    if (!e) return
    if (e.name === 'a') this.finishAnchor()
    if (e.navRoot) { this.flushIfNav(e); this.emitNav() }
  }

  private flushIfNav(e: Entry): void {
    if (e.ctx.region === 'nav') { const keep = this.stack.push(e); this.flush(); this.stack.length = keep - 1 }
  }

  private finishAnchor(): void {
    const a = this.anchors.pop()
    if (!a) return
    const href = a.href.trim().startsWith('#') ? null : absolutise(a.href, this.base)
    const text = cleanText(a.text) || cleanText(a.alt)
    if (!href || isPlaceholder(href) || (text && isPlaceholder(text))) return
    const key = `${a.tag}|${href}|${text}`
    if (!this.seenLinks.has(key)) { this.seenLinks.add(key); this.out.links.push({ href, text, tag: a.tag }) }
  }

  private image(attrs: Attrs): void {
    const alt = cleanText(decodeTwice(attrs.alt ?? ''))
    const a = this.anchors[this.anchors.length - 1]
    if (a && !a.alt) a.alt = alt
    const raw = IMG_SRC.map(k => attrs[k]).find(v => v && !/^data:/i.test(v)) ?? widest(attrs['data-srcset'] ?? attrs.srcset)
    this.addImage(raw, alt, attrs)
  }

  // Inline style and data-bg attributes: builders often put hero photos there.
  private background(attrs: Attrs): void {
    const raw = /url\(\s*["']?([^"')]+)/i.exec(decodeEntities(attrs.style ?? ''))?.[1] ?? attrs['data-bg'] ?? attrs['data-background-image']
    if (raw) this.addImage(raw, '', attrs)
  }

  private addImage(raw: string | undefined, alt: string, attrs: Attrs): void {
    if (!raw) return
    const src = absolutise(raw, this.base)
    const tiny = attrs.width === '1' || attrs.height === '1'
    if (!src || tiny || NOT_PHOTO.test(src) || isPlaceholder(src) || this.seenImgs.has(src)) return
    this.seenImgs.add(src)
    this.out.images.push({ src, alt, nearestHeading: this.lastHeading, tag: this.top.ctx.region })
  }
}

// Last candidate of a srcset is the widest by convention.
function widest(srcset: string | undefined): string | undefined {
  const last = srcset?.split(',').map(s => s.trim().split(/\s+/)[0]).filter(Boolean).pop()
  return last && !/^data:/i.test(last) ? last : undefined
}

const COPYRIGHT = /\u00A9|\bcopyright\b|all rights reserved/i

// Position fallback for sites with no footer landmark: the last copyright line
// and the short blocks right above it are the footer.
function footerFallback(blocks: Block[]): void {
  if (blocks.some(b => b.tag === 'footer')) return
  let i = blocks.map(b => COPYRIGHT.test(b.text) && b.tag === 'main').lastIndexOf(true)
  if (i < 0) return
  for (let n = 0; i >= 0 && n < 8 && (n === 0 || blocks[i].text.length <= 120) && blocks[i].tag === 'main'; n++, i--) blocks[i].tag = 'footer'
}

export function walkHtml(body: string, base: string): Walked {
  const w = new Walker(base)
  const out = w.run(body)
  footerFallback(out.blocks)
  return out
}
