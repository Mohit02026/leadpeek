import fs from 'node:fs'
import path from 'node:path'
import { extractContent, plain, readiness } from '../lib/siteContent'
import type { SiteContent } from '../lib/siteContent'
import { runSiteChecks } from '../services/siteChecks'
import { distinctPhotos, isStock } from '../lib/siteImages'

// Usage: ts-node --transpile-only src/scripts/probeSite.ts "<Business Name>" <https://site> <out-dir>
// Reads the homepage plus a few internal pages and reports what a page built
// from real content could show, and what blocked or failed. Prototype for the
// content-extraction step; it writes <out-dir>/<host>.json.

const UA = 'Mozilla/5.0 (compatible; SiteAudit/1.0)'
const MAX_PAGES = 8

async function get(url: string): Promise<{ status: number; html: string } | null> {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(12_000), headers: { 'User-Agent': UA, Accept: 'text/html' } })
    const type = res.headers.get('content-type') ?? ''
    return { status: res.status, html: type.includes('html') ? (await res.text()).slice(0, 900_000) : '' }
  } catch {
    return null
  }
}

function internalLinks(html: string, base: string): string[] {
  const host = new URL(base).hostname.replace(/^www\./, '')
  const links = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)].map(m => { try { return new URL(m[1], base).href } catch { return '' } })
  return [...new Set(links.filter(l => l && new URL(l).hostname.replace(/^www\./, '') === host && !/\.(pdf|jpe?g|png|zip)$/i.test(l)))]
}

function merge(a: SiteContent, b: SiteContent): SiteContent {
  const uniq = <T,>(xs: T[], key: (x: T) => string) => { const s = new Set<string>(); return xs.filter(x => !s.has(key(x)) && s.add(key(x))) }
  return {
    ...a, name: a.name ?? b.name, address: a.address ?? b.address, rating: a.rating ?? b.rating,
    phones: [...new Set([...a.phones, ...b.phones])], emails: [...new Set([...a.emails, ...b.emails])], hours: a.hours.length ? a.hours : b.hours,
    socials: [...new Set([...a.socials, ...b.socials])].slice(0, 8), schemaTypes: [...new Set([...a.schemaTypes, ...b.schemaTypes])],
    services: a.services.length >= 4 ? a.services : uniq([...a.services, ...b.services], s => s.name.toLowerCase()).slice(0, 12),
    reviews: uniq([...a.reviews, ...b.reviews], r => r.text).slice(0, 12), cities: uniq([...a.cities, ...b.cities], c => c.name).slice(0, 14),
  }
}

async function main(): Promise<void> {
  const [brand, site, outDir = '.'] = process.argv.slice(2)
  const started = Date.now()
  const home = await get(site)
  const result: Record<string, unknown> = { brand, site, ok: !!home, status: home?.status ?? null }
  if (home?.html) {
    let content = extractContent(home.html, site)
    const pages = [site]
    const wanted = internalLinks(home.html, site).filter(l => /service|about|review|testimonial|location|area|contact|hours/i.test(l)).slice(0, MAX_PAGES - 1)
    for (const url of wanted) {
      const p = await get(url)
      if (p?.html) { content = merge(content, extractContent(p.html, url)); pages.push(url) }
    }
    const checks = await runSiteChecks(new URL(site).hostname, pages, brand)
    const photos = distinctPhotos((checks.images ?? []).filter(i => !isStock(i) && i.score > 0))
    result.pagesRead = pages.length
    result.content = content
    result.photos = photos.slice(0, 6).map(p => ({ url: p.url, w: p.width, h: p.height, alt: p.alt.slice(0, 60) }))
    result.platform = checks.platform
    result.readiness = readiness(content, photos.length)
    result.textLength = plain(home.html).length
  }
  result.ms = Date.now() - started
  fs.mkdirSync(outDir, { recursive: true })
  fs.writeFileSync(path.join(outDir, `${new URL(site).hostname}.json`), JSON.stringify(result, null, 2))
  console.log(JSON.stringify({ site, ok: result.ok, rendered: (result.content as SiteContent | undefined)?.rendered, readiness: result.readiness, ms: result.ms }))
  process.exit(0)
}

main().catch(err => { console.error(err); process.exit(1) })
