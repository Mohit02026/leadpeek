import { cleanText, decodeEntities } from './text'

export type Json = Record<string, unknown>

export function absolutise(href: string, base: string): string | null {
  const h = decodeEntities(href).trim()
  if (!h || /^(?:data|javascript|blob):/i.test(h)) return null
  try { return new URL(h, base).href } catch { return null }
}

export function readTitle(html: string): string {
  const m = /<title[^>]*>([^]*?)<\/title>/i.exec(html)
  return m ? cleanText(decodeEntities(m[1].replace(/<[^>]+>/g, ' '))) : ''
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
  const v = m ? (m[1] ?? m[2] ?? m[3] ?? '') : null
  return v === null ? null : decodeEntities(v)
}

// First <meta> whose name or property equals `key`.
function metaContent(html: string, key: string): string | null {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const id = attr(m[0], 'property') ?? attr(m[0], 'name')
    if (id?.toLowerCase() === key) {
      const c = attr(m[0], 'content')
      return c && cleanText(c) ? cleanText(c) : null
    }
  }
  return null
}

export interface PageMeta { description: string | null; ogSiteName: string | null; ogImage: string | null }

export function readMeta(html: string, base: string): PageMeta {
  const img = metaContent(html, 'og:image')
  return {
    description: metaContent(html, 'description') ?? metaContent(html, 'og:description'),
    ogSiteName: metaContent(html, 'og:site_name'),
    ogImage: img ? absolutise(img, base) : null,
  }
}

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

function parseLd(raw: string): unknown {
  try { return JSON.parse(raw) } catch { /* retry below: raw newlines inside strings are common */ }
  try { return JSON.parse(raw.replace(/[\u0000-\u001f]+/g, ' ')) } catch { return null }
}

// Every JSON-LD node as its own object: arrays and @graph are flattened.
export function readJsonLd(html: string): Json[] {
  const out: Json[] = []
  for (const m of html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([^]*?)<\/script>/gi)) {
    const parsed = parseLd(m[1].trim())
    for (const node of Array.isArray(parsed) ? parsed : [parsed]) {
      if (!isObject(node)) continue
      const graph = node['@graph']
      if (Array.isArray(graph)) out.push(...graph.filter(isObject))
      else out.push(node)
    }
  }
  return out
}
