// Finds the client's own photos in the pages we already download for the site
// check, so no extra crawl is needed. Pure parsing here; the network probe that
// confirms size and type lives in siteChecks. Images are linked, never copied.

export interface ImageAsset {
  url: string
  alt: string
  width: number | null
  height: number | null
  bytes: number | null
  pages: number
  score: number
}

interface Raw { url: string; alt: string; width: number | null; height: number | null; og: boolean }

const ATTR = (tag: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)
const attr = (tag: string, name: string): string => { const m = ATTR(tag, name); return (m?.[1] ?? m?.[2] ?? '').trim() }
// Names that are never a photo of the business: logos, icons, review widgets, spacers.
const JUNK = /logo|icon|favicon|sprite|placeholder|avatar|gravatar|trustindex|badge|spacer|pixel|loader|arrow|star|flag|payment|banner-ad/i
const IMAGE_EXT = /\.(jpe?g|png|webp|avif)(\?|$)/i
// WordPress and most CMSs store resized copies as name-768x435.jpg next to the original.
const SIZE_SUFFIX = /-(\d{2,4})x(\d{2,4})(\.\w+)$/

function largestFromSrcset(srcset: string): string {
  const parts = srcset.split(',').map(p => p.trim().split(/\s+/)).filter(p => p[0])
  const sized = parts.map(([u, d]) => ({ u, w: Number.parseInt(d ?? '0', 10) || 0 }))
  return sized.sort((a, b) => b.w - a.w)[0]?.u ?? ''
}

function resolve(raw: string, base: string): string | null {
  if (!raw || raw.startsWith('data:')) return null
  try {
    const u = new URL(raw, base)
    return ['http:', 'https:'].includes(u.protocol) ? u.href.replace(/#.*$/, '') : null
  } catch { return null }
}

// "photo-768x435.jpg" -> the original "photo.jpg" plus the size it told us about.
export function unsize(url: string): { url: string; width: number | null; height: number | null } {
  const m = SIZE_SUFFIX.exec(url.split('?')[0])
  if (!m) return { url, width: null, height: null }
  return { url: url.replace(SIZE_SUFFIX, '$3'), width: Number(m[1]), height: Number(m[2]) }
}

function fromTags(html: string, base: string): Raw[] {
  const out: Raw[] = []
  for (const [tag] of html.matchAll(/<img\b[^>]*>/gi)) {
    const src = largestFromSrcset(attr(tag, 'srcset') || attr(tag, 'data-srcset')) || attr(tag, 'data-src') || attr(tag, 'data-lazy-src') || attr(tag, 'src')
    const url = resolve(src, base)
    if (url) out.push({ url, alt: attr(tag, 'alt'), width: Number(attr(tag, 'width')) || null, height: Number(attr(tag, 'height')) || null, og: false })
  }
  for (const [tag] of html.matchAll(/<source\b[^>]*>/gi)) {
    const url = resolve(largestFromSrcset(attr(tag, 'srcset')), base)
    if (url) out.push({ url, alt: '', width: null, height: null, og: false })
  }
  return out
}

function fromMeta(html: string, base: string): Raw[] {
  const out: Raw[] = []
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/(property|name)=["'](og:image|twitter:image)["']/i.test(tag)) continue
    const url = resolve(attr(tag, 'content'), base)
    if (url) out.push({ url, alt: '', width: null, height: null, og: true })
  }
  return out
}

export function extractImages(html: string, pageUrl: string): Raw[] {
  return [...fromMeta(html, pageUrl), ...fromTags(html, pageUrl)]
}

export type ImageMap = Map<string, { asset: ImageAsset; pageSet: Set<string>; og: boolean }>

// Merges one page's images into the running set, keyed by the original file.
export function addImages(map: ImageMap, raws: Raw[], pageUrl: string, host: string): void {
  for (const r of raws) {
    const full = unsize(r.url)
    const parsed = new URL(full.url)
    const same = parsed.hostname.replace(/^www\./, '') === host.replace(/^www\./, '')
    if (!same || !IMAGE_EXT.test(parsed.pathname) || JUNK.test(parsed.pathname)) continue
    const hit = map.get(full.url) ?? { asset: { url: full.url, alt: '', width: null, height: null, bytes: null, pages: 0, score: 0 }, pageSet: new Set<string>(), og: false }
    hit.pageSet.add(pageUrl)
    hit.og = hit.og || r.og
    hit.asset.alt = hit.asset.alt || decode(r.alt)
    hit.asset.width = Math.max(hit.asset.width ?? 0, r.width ?? 0, full.width ?? 0) || null
    hit.asset.height = Math.max(hit.asset.height ?? 0, r.height ?? 0, full.height ?? 0) || null
    map.set(full.url, hit)
  }
}

const PEOPLE = /team|crew|staff|owner|techni|plumber|van|truck|shop|work|job|install|repair|about/i
// Stock libraries, and files named after some other company's page, are never the client's own photos.
// A long hex prefix ("637416a80d03b138d3b8f859_sewer.webp") is a Webflow or CDN
// asset id: the file was copied from another site, not shot by this business.
const STOCK = /pexels|unsplash|istock|shutterstock|adobestock|depositphotos|gettyimages|freepik|pixabay|photo-\d{9,}|stock|\/[0-9a-f]{16,}[_-]/i
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')

// Higher is a better hero. Appearing on many pages means it is page chrome (a
// header or footer graphic), not a photo, so that counts against it.
export function scoreImage(a: ImageAsset, og: boolean, onHome: boolean, brand: string[] = []): number {
  const w = a.width ?? 0
  const ratio = a.width && a.height ? a.width / a.height : 1.5
  let s = Math.min(w, 2400) / 40
  if (og) s += 40
  if (onHome) s += 10
  const text = `${a.alt} ${a.url}`
  if (PEOPLE.test(text)) s += 15
  // The business's own name in the alt text is the strongest sign it is theirs.
  if (brand.some(w => w.length >= 3 && text.toLowerCase().includes(w))) s += 30
  if (STOCK.test(a.url)) s -= 120
  // A long descriptive filename with no brand in it ("4-reasons-for-blocked-drains")
  // is a downloaded blog or stock file. Camera names and brand-named files are not.
  const file = a.url.split('?')[0].split('/').pop() ?? ''
  const hasBrand = brand.some(w => w.length >= 3 && file.toLowerCase().includes(w))
  if (!hasBrand && file.replace(/\.\w+$/, '').split(/[-_]/).filter(w => /^[a-z]{3,}$/i.test(w)).length >= 6) s -= 60
  if (ratio >= 1.3 && ratio <= 2.6) s += 10
  if (a.pages >= 4) s -= 40
  if (w && w < 400) s -= 60
  return Math.round(s)
}

export function rankImages(map: ImageMap, homeUrl: string, brand: string[] = []): ImageAsset[] {
  return [...map.values()].map(({ asset, pageSet, og }) => {
    const a = { ...asset, pages: pageSet.size }
    return { ...a, score: scoreImage(a, og, [...pageSet].some(p => p.replace(/\/$/, '') === homeUrl.replace(/\/$/, '')), brand) }
  }).sort((x, y) => y.score - x.score)
}

// Reads width and height from the first bytes of a PNG, JPEG or WebP file.
export function imageSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return webpSize(buf)
  if (buf[0] === 0xff && buf[1] === 0xd8) return jpegSize(buf)
  return null
}

function webpSize(b: Buffer): { width: number; height: number } | null {
  const kind = b.toString('ascii', 12, 16)
  if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) }
  if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
  return null
}

function jpegSize(b: Buffer): { width: number; height: number } | null {
  let i = 2
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i += 1; continue }
    const marker = b[i + 1]
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) }
    i += 2 + b.readUInt16BE(i + 2)
  }
  return null
}

// The hero is the best landscape photo that is big enough to fill a screen.
export const isStock = (a: ImageAsset): boolean => STOCK.test(a.url)

// The same photo exists as photo.jpg, photo-scaled.jpg, photo-1024x629.jpg and
// photo-e1757045010759.jpg. They share this key so one photo is used once.
export function baseKey(url: string): string {
  const file = (url.split('?')[0].split('/').pop() ?? '').replace(/\.\w+$/, '')
  return file.replace(/-(\d{2,4})x(\d{2,4})$/, '').replace(/-e\d{9,}$/, '').replace(/-scaled$/, '').toLowerCase()
}

export function distinctPhotos(images: ImageAsset[]): ImageAsset[] {
  const seen = new Set<string>()
  return images.filter(i => { const k = baseKey(i.url); if (seen.has(k)) return false; seen.add(k); return true })
}

export function pickHero(images: ImageAsset[]): ImageAsset | null {
  return images.find(i => !isStock(i) && i.score > 0 && (i.width ?? 0) >= 1200 && i.width && i.height && i.width / i.height >= 1.3) ?? null
}
