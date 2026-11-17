import fs from 'node:fs'
import path from 'node:path'

// Usage: ts-node --transpile-only src/scripts/goldenSnapshot.ts [host...]
// Saves raw HTML of the homepage plus up to 7 internal pages for every site in
// research/pitch-pipeline/probes/*.json into research/pitch-pipeline/golden/<host>/pages/.
// Plain fetch with the probe UA, one request per second. A bot wall is stored as
// served and recorded in index.json; nothing tries to get around it.

const UA = 'Mozilla/5.0 (compatible; SiteAudit/1.0)'
const MAX_PAGES = 8
const DELAY_MS = 1000
const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')
const KIND_ORDER = ['service', 'about', 'contact', 'review|testimonial', 'gallery|portfolio', 'area|location']

interface IndexRow { file: string; url: string; status: number | null; note?: string }
interface Fetched { status: number | null; html: string; note?: string }

const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

async function get(url: string): Promise<Fetched> {
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'User-Agent': UA, Accept: 'text/html' } })
    const type = res.headers.get('content-type') ?? ''
    const html = type.includes('html') ? (await res.text()).slice(0, 900_000) : ''
    return { status: res.status, html, note: html ? undefined : `non-html content-type: ${type || 'none'}` }
  } catch (err) {
    return { status: null, html: '', note: `fetch failed: ${err instanceof Error ? err.message : 'unknown'}` }
  }
}

function internalLinks(html: string, base: string): string[] {
  const host = new URL(base).hostname.replace(/^www\./, '')
  const hrefs = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)].map(m => { try { return new URL(m[1], base).href } catch { return '' } })
  const same = hrefs.filter(l => l && new URL(l).hostname.replace(/^www\./, '') === host && !/\.(pdf|jpe?g|png|webp|gif|zip)$/i.test(l))
  return [...new Set(same)]
}

// Same filter as probeSite.ts plus gallery, ordered so one page per kind is taken before extras.
function pickPages(html: string, site: string): string[] {
  const links = internalLinks(html, site).filter(l => l.replace(/\/$/, '') !== site.replace(/\/$/, ''))
  const picked: string[] = []
  for (const kind of KIND_ORDER) {
    const hit = links.find(l => new RegExp(kind, 'i').test(new URL(l).pathname) && !picked.includes(l))
    if (hit) picked.push(hit)
  }
  const extras = links.filter(l => /service|about|review|testimonial|location|area|contact|hours|gallery|portfolio/i.test(new URL(l).pathname) && !picked.includes(l))
  return [...picked, ...extras].slice(0, MAX_PAGES - 1)
}

function slugFor(url: string): string {
  const p = new URL(url).pathname.replace(/^\/|\/$/g, '')
  return p ? p.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 60) : 'home'
}

async function snapshotSite(host: string): Promise<IndexRow[]> {
  const probe = JSON.parse(fs.readFileSync(path.join(ROOT, 'probes', `${host}.json`), 'utf8')) as { site: string }
  const dir = path.join(ROOT, 'golden', host)
  const pagesDir = path.join(dir, 'pages')
  fs.mkdirSync(pagesDir, { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'probes', `${host}.json`), path.join(dir, 'probe.json'))
  const rows: IndexRow[] = []
  let urls: string[] = [probe.site]
  for (let i = 0; i < urls.length; i++) {
    if (i > 0) await sleep(DELAY_MS)
    const got = await get(urls[i])
    const file = `${String(i + 1).padStart(2, '0')}-${slugFor(urls[i])}.html`
    fs.writeFileSync(path.join(pagesDir, file), got.html)
    rows.push({ file, url: urls[i], status: got.status, ...(got.note ? { note: got.note } : {}) })
    if (i === 0) urls = [probe.site, ...pickPages(got.html, probe.site)]
  }
  fs.writeFileSync(path.join(pagesDir, 'index.json'), JSON.stringify(rows, null, 2))
  return rows
}

async function main(): Promise<void> {
  const only = process.argv.slice(2)
  const hosts = fs.readdirSync(path.join(ROOT, 'probes')).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''))
  for (const host of hosts.filter(h => only.length === 0 || only.includes(h))) {
    const rows = await snapshotSite(host)
    process.stdout.write(`${host}: ${rows.map(r => `${r.file}=${r.status}`).join(' ')}\n`)
    await sleep(DELAY_MS)
  }
}

main().catch(err => { process.stderr.write(`${String(err)}\n`); process.exit(1) })
