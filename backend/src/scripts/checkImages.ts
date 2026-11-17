import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { collectCandidates, isStockUrl, liveFetcher, fromFetcher, parseImageSize, probeSize, probeWith, rankCandidates } from '../pitch/imageCandidates'
import type { Probed, Prober } from '../pitch/imageCandidates'
import type { ImageCandidate } from '../pitch/types'

// Usage: ts-node --transpile-only src/scripts/checkImages.ts [--refresh] [host-substring]
// A4 check. Candidates come from the saved golden pages (offline). Sizes are probed
// live once per site (first bytes only, never saved) and cached as numbers in
// golden/<host>/image-sizes.json; later runs read the cache and stay offline.

const GOLDEN = path.resolve(__dirname, '../../../research/pitch-pipeline/golden')
const REQUIRED_WIDE = ['www.trianglecrc.com', 'www.stephen.photography', 'www.circleofeventsfresno.com']
const COLUMBUS = 'columbuspregnancymassage.com'
const SizeCache = z.record(z.object({ width: z.number(), height: z.number(), bytes: z.number() }).strict())
type SizeCache = z.infer<typeof SizeCache>
const PageIndex = z.array(z.object({ file: z.string(), url: z.string().url(), status: z.number().nullable().optional() }))
const Expected = z.object({ truth: z.object({ heroPhoto: z.string().nullable().optional() }).passthrough() }).passthrough()

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const failures: string[] = []
const check = (ok: boolean, label: string): void => { out(`  ${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failures.push(label) }
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))

function loadPages(dir: string): Array<{ url: string; html: string }> {
  const rows = PageIndex.parse(readJson(path.join(dir, 'pages', 'index.json')))
  return rows.filter(r => r.status === 200 || r.status == null).map(r => ({ url: r.url, html: fs.readFileSync(path.join(dir, 'pages', r.file), 'utf8') }))
}

const short = (url: string): string => { const u = new URL(url); const p = decodeURIComponent(u.pathname); return `${u.host}${p.length > 46 ? `...${p.slice(-43)}` : p}` }
const dims = (c: ImageCandidate): string => (c.width && c.height ? `${c.width}x${c.height}` : '?x?')
const shown = (c: ImageCandidate): string => c.flags.filter(f => !f.startsWith('orig:')).join(',')

// Cache hit -> offline. Miss -> real fetch, recorded so the next run is offline.
async function sized(dir: string, cands: ImageCandidate[], refresh: boolean): Promise<{ list: ImageCandidate[]; live: boolean }> {
  const file = path.join(dir, 'image-sizes.json')
  if (!refresh && fs.existsSync(file)) {
    const cache = SizeCache.parse(readJson(file))
    const prober: Prober = async url => { const e = cache[url]; return e && e.width ? { width: e.width, height: e.height, bytes: e.bytes } : null }
    return { list: await probeWith(cands, prober), live: false }
  }
  const real = fromFetcher(liveFetcher())
  const seen: SizeCache = {}
  const prober: Prober = async url => {
    const p: Probed | null = await real(url)
    seen[url] = { width: p?.width ?? 0, height: p?.height ?? 0, bytes: p?.bytes ?? 0 }
    return p
  }
  const list = await probeWith(cands, prober)
  fs.writeFileSync(file, `${JSON.stringify(seen, null, 1)}\n`)
  return { list, live: true }
}

const wide = (c: ImageCandidate): boolean => (c.width ?? 0) >= 1200

function selfTest(): void {
  out('self-test (stub fetcher, offline)')
  const png = Buffer.alloc(32); png.writeUInt32BE(0x89504e47, 0); png.writeUInt32BE(1600, 16); png.writeUInt32BE(900, 20)
  const gif = Buffer.from('GIF89a'); const g = Buffer.concat([gif, Buffer.alloc(8)]); g.writeUInt16LE(640, 6); g.writeUInt16LE(480, 8)
  const w = Buffer.alloc(40); w.write('RIFF', 0, 'ascii'); w.write('WEBP', 8, 'ascii'); w.write('VP8L', 12, 'ascii'); w.writeUInt32LE((1919) | (1079 << 14), 21)
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x08, 0x70, 0x0c, 0x00, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0, 0, 0, 0])
  check(JSON.stringify(parseImageSize(png)) === '{"width":1600,"height":900}', 'PNG header')
  check(JSON.stringify(parseImageSize(g)) === '{"width":640,"height":480}', 'GIF header')
  check(JSON.stringify(parseImageSize(w)) === '{"width":1920,"height":1080}', 'WebP lossless header')
  const j = parseImageSize(jpg)
  check(j?.width === 3072 && j.height === 2160, 'JPEG header')
  const cands = collectCandidates([{ url: 'https://x.test/', html: Array.from({ length: 25 }, (_, i) => `<img src="https://cdn.test/p${i}.jpg" alt="photo number ${i}">`).join('') }])
  const calls: string[] = []
  void probeSize(cands, async url => { calls.push(url); return { ok: true, contentType: 'image/png', totalBytes: 1234, head: png } }).then(res => {
    check(calls.length === 20, `probe cap is 20 requests (got ${calls.length})`)
    check(res.filter(c => c.width === 1600 && c.bytes === 1234).length === 20, 'stub sizes and bytes land on candidates')
  })
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const refresh = args.includes('--refresh')
  const filter = args.find(a => !a.startsWith('--'))
  selfTest()
  const hosts = fs.readdirSync(GOLDEN, { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(path.join(GOLDEN, d.name, 'pages', 'index.json')) && (!filter || d.name.includes(filter))).map(d => d.name)
  for (const host of hosts) {
    const dir = path.join(GOLDEN, host)
    const all = collectCandidates(loadPages(dir))
    const { list, live } = await sized(dir, all, refresh)
    const ranked = rankCandidates(list)
    const hero = Expected.parse(readJson(path.join(dir, 'expected.json'))).truth.heroPhoto
    out(`\n${host}  ${all.length} found, ${list.filter(c => !c.flags.includes('duplicate')).length} distinct, ${live ? 'probed live' : 'sizes from cache'}`)
    ranked.forEach((c, i) => out(`  ${String(i + 1).padStart(2)}. ${dims(c).padEnd(10)} ${short(c.url).padEnd(70)} ${shown(c)}`))
    if (!ranked.length) out('  (no usable candidates)')
    const bad = ranked.filter(c => c.flags.some(f => ['stock-pattern', 'logo', 'icon', 'sprite', 'ad'].includes(f)) || isStockUrl(c.url) || /logo|icon|getty|adobestock/i.test(c.url))
    check(bad.length === 0, `${host}: no stock/logo/icon/ad in ranked list`)
    if (REQUIRED_WIDE.includes(host)) check(ranked.some(wide), `${host}: a candidate >=1200px wide is ranked`)
    if (host === COLUMBUS) {
      const getty = list.filter(c => /getty/i.test(c.url))
      check(getty.length > 0 && getty.every(c => c.flags.includes('stock-pattern')), `${host}: Getty file found and flagged stock-pattern (${getty.length})`)
      check(!ranked.some(c => /getty/i.test(c.url)), `${host}: Getty file not in ranked list`)
    }
    if (hero) {
      // Compare the photo's base name: size prefixes, hashes and entity junk differ between variants.
      const base = (u: string): string => decodeURIComponent(u.replace(/&quot;.*$/, '').split('?')[0].split('/').pop() ?? '').replace(/^(x?large|medium)_/, '').replace(/(_[A-Za-z0-9]{7})?(-[0-9a-f]{8})?(-\d{3,4})?\.\w+$/, '').toLowerCase()
      const file = base(hero)
      const at = ranked.findIndex(c => base(c.url) === file)
      out(`  truth hero ${file}: ${at < 0 ? 'not in ranked list' : `rank ${at + 1}`}`)
    }
  }
  await new Promise(r => setTimeout(r, 50))
  out(failures.length ? `\nFAILED ${failures.length}:\n- ${failures.join('\n- ')}` : '\nALL CHECKS PASSED')
  process.exit(failures.length ? 1 : 0)
}

main().catch(err => { process.stderr.write(`checkImages crashed: ${err instanceof Error ? err.message : String(err)}\n`); process.exit(2) })
