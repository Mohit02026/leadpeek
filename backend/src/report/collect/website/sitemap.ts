import { decodeEntities } from '../../../pitch/fetch/text'

// Sitemap XML: an index lists more sitemaps, a urlset lists pages. Pure parsing
// here; the walk over nested sitemaps takes an injected fetcher so it can be
// tested without a network.

export interface ParsedSitemap { kind: 'index' | 'urlset'; locs: string[] }

export function parseSitemap(xml: string): ParsedSitemap {
  const kind = /<sitemapindex\b/i.test(xml) ? 'index' : 'urlset'
  const tag = kind === 'index' ? 'sitemap' : 'url'
  const locs: string[] = []
  for (const block of xml.matchAll(new RegExp(`<${tag}\\b[^>]*>([^]*?)</${tag}>`, 'gi'))) {
    const loc = /<loc\b[^>]*>\s*(?:<!\[CDATA\[)?\s*([^<\]]+?)\s*(?:\]\]>)?\s*<\/loc>/i.exec(block[1])
    if (loc) locs.push(decodeEntities(loc[1]))
  }
  return { kind, locs }
}

export type XmlFetcher = (url: string) => Promise<string | null>

export interface SitemapWalk {
  urls: string[]
  sitemapsRead: string[]
  sitemapsFailed: string[]
  // Sitemaps listed by an index but never opened: the limit on sitemaps or on nesting depth was reached first.
  sitemapsSkipped: number
  // Distinct URLs found before the cap.
  totalFound: number
}

const MAX_SITEMAPS = 30
const MAX_DEPTH = 3

// Reads every sitemap reachable from the roots; nested indexes are followed to a
// fixed depth. `cap` limits the URLs kept, `totalFound` still counts them all.
export async function walkSitemaps(roots: string[], fetchXml: XmlFetcher, cap: number): Promise<SitemapWalk> {
  const seenMaps = new Set<string>()
  const all = new Set<string>()
  const out: SitemapWalk = { urls: [], sitemapsRead: [], sitemapsFailed: [], sitemapsSkipped: 0, totalFound: 0 }
  const queue = roots.map(url => ({ url, depth: 0 }))
  while (queue.length && seenMaps.size < MAX_SITEMAPS) {
    const next = queue.shift()
    if (!next || seenMaps.has(next.url)) continue
    seenMaps.add(next.url)
    const xml = await fetchXml(next.url)
    if (xml === null) { out.sitemapsFailed.push(next.url); continue }
    out.sitemapsRead.push(next.url)
    const parsed = parseSitemap(xml)
    if (parsed.kind === 'index') {
      if (next.depth < MAX_DEPTH) queue.push(...parsed.locs.map(url => ({ url, depth: next.depth + 1 })))
      else out.sitemapsSkipped += parsed.locs.length
      continue
    }
    for (const u of parsed.locs) if (!all.has(u)) { all.add(u); if (out.urls.length < cap) out.urls.push(u) }
  }
  out.sitemapsSkipped += queue.filter(q => !seenMaps.has(q.url)).length
  out.totalFound = all.size
  return out
}
