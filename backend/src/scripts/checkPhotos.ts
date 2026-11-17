import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { HandoffPending } from '../ai/provider'
import { demoteLogoHints, classifyPhotos, photoKey, selectPhotos } from '../pitch/classifyPhotos'
import type { Selection } from '../pitch/classifyPhotos'
import { collectCandidates, fromFetcher, isStockUrl, liveFetcher, probeWith, rankCandidates } from '../pitch/imageCandidates'
import type { Probed, Prober } from '../pitch/imageCandidates'
import type { ImageCandidate, PhotoVerdict } from '../pitch/types'

// Usage: PITCH_AI_MODE=replay ts-node --transpile-only src/scripts/checkPhotos.ts [--blind] [--probe] [host-substring]
// B4 check, offline in replay mode. Candidates come from the saved golden pages and
// the cached sizes (golden/<host>/image-sizes.json); verdicts come from the replay
// cache. --probe fills sizes missing from the cache with one ranged GET each (first
// bytes only, never saved). --blind never reads expected.json (used while answering
// handoff requests). With PITCH_AI_MODE=handoff a missing verdict writes a request
// file and the host is reported as pending.

const GOLDEN = path.resolve(__dirname, '../../../research/pitch-pipeline/golden')
const SAMPLE = ['columbuspregnancymassage.com', 'www.conwayelectric.com', 'www.trianglecrc.com', 'www.lessencedayspa.com', 'www.americanplumbingla.com', 'www.stephen.photography', 'crystalclearpainting.com', 'www.circleofeventsfresno.com']
const TRADES: Record<string, string> = {
  'columbuspregnancymassage.com': 'prenatal massage therapist', 'www.conwayelectric.com': 'electrician', 'www.trianglecrc.com': 'chiropractor',
  'www.lessencedayspa.com': 'day spa and salon', 'www.americanplumbingla.com': 'plumber', 'www.stephen.photography': 'photographer',
  'crystalclearpainting.com': 'painting contractor', 'www.circleofeventsfresno.com': 'event planner', 'juanandonlyplumber.com': 'plumber',
  'www.dwaynemorrisphotography.com': 'photographer',
}
const BAR = 7
const SizeCache = z.record(z.object({ width: z.number(), height: z.number(), bytes: z.number() }).strict())
type SizeCache = z.infer<typeof SizeCache>
const PageIndex = z.array(z.object({ file: z.string(), url: z.string().url(), status: z.number().nullable().optional() }))
const Probe = z.object({ brand: z.string() }).passthrough()

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))
const short = (url: string): string => { const u = new URL(url); const p = decodeURIComponent(u.pathname); return `${u.host}${p.length > 52 ? `...${p.slice(-49)}` : p}` }
const dims = (w: number | null, h: number | null): string => (w && h ? `${w}x${h}` : '?x?')

function loadPages(dir: string): Array<{ url: string; html: string }> {
  const rows = PageIndex.parse(readJson(path.join(dir, 'pages', 'index.json')))
  return rows.filter(r => r.status === 200 || r.status == null).map(r => ({ url: r.url, html: fs.readFileSync(path.join(dir, 'pages', r.file), 'utf8') }))
}

// Cache hits stay offline. With --probe a miss costs one ranged GET and is written back.
async function sized(dir: string, cands: ImageCandidate[], probe: boolean): Promise<ImageCandidate[]> {
  const file = path.join(dir, 'image-sizes.json')
  const cache: SizeCache = fs.existsSync(file) ? SizeCache.parse(readJson(file)) : {}
  const real = fromFetcher(liveFetcher())
  let added = 0
  const prober: Prober = async url => {
    let e = cache[url]
    if (!e && probe) {
      const p: Probed | null = await real(url)
      e = cache[url] = { width: p?.width ?? 0, height: p?.height ?? 0, bytes: p?.bytes ?? 0 }
      added++
    }
    return e && e.width ? { width: e.width, height: e.height, bytes: e.bytes } : null
  }
  const list = await probeWith(cands, prober)
  if (added) fs.writeFileSync(file, `${JSON.stringify(cache, null, 1)}\n`)
  return list
}

interface Row { host: string; label: string; ranked: ImageCandidate[]; verdicts: PhotoVerdict[] | null; pending: string | null; sel: Selection | null }

async function prepare(host: string, probe: boolean): Promise<Row> {
  const dir = path.join(GOLDEN, host)
  const label = Probe.parse(readJson(path.join(dir, 'probe.json'))).brand
  const all = demoteLogoHints(collectCandidates(loadPages(dir)))
  const ranked = rankCandidates(await sized(dir, all, probe))
  try {
    const verdicts = await classifyPhotos(ranked, { name: label, trade: TRADES[host] ?? 'local business' })
    return { host, label, ranked, verdicts, pending: null, sel: selectPhotos(verdicts) }
  } catch (e) {
    if (e instanceof HandoffPending) return { host, label, ranked, verdicts: null, pending: e.requestPath, sel: null }
    throw e
  }
}

function show(r: Row): void {
  out(`\n${r.host}  (${r.label})  ${r.ranked.length} candidates`)
  r.ranked.forEach((c, i) => out(`  ${String(i + 1).padStart(2)}. ${dims(c.width, c.height).padEnd(10)} ${short(c.url).padEnd(66)} ${c.flags.filter(f => !f.startsWith('orig:') && !f.startsWith('hint:')).join(',')}`))
  if (!r.verdicts || !r.sel) { out(`  PENDING handoff: ${r.pending}`); return }
  r.verdicts.forEach((v, i) => out(`  verdict ${String(i + 1).padStart(2)}: ${v.kind.padEnd(9)} hero=${v.heroSuitable ? 'Y' : 'n'} focal=${v.focal.y}-${v.focal.x} ${(v.colors ?? []).join(',').padEnd(31)} ${v.alt.slice(0, 70)}`))
  out(`  HERO: ${r.sel.hero ? `${dims(r.sel.hero.width, r.sel.hero.height)} ${short(r.sel.hero.url)}` : 'none'}`)
  r.sel.supporting.forEach(v => out(`  support: ${dims(v.width, v.height)} ${short(v.url)}`))
  r.sel.trail.filter(t => t.kind === 'drop').forEach(t => out(`  excluded ${short(String(t.data?.url))}  ${t.message}`))
}

// Truth heroPhoto may be a URL, a file name, or null (no own photo).
const Expected = z.object({ truth: z.object({ heroPhoto: z.unknown() }).passthrough() }).passthrough()
function sameImage(picked: string, truth: string): boolean {
  const a = photoKey(picked), b = photoKey(truth)
  return a === b || (b.length > 5 && a.includes(b)) || (a.length > 5 && b.includes(a))
}

function stockPicked(r: Row): string[] {
  if (!r.sel) return []
  const picks = [r.sel.hero, ...r.sel.supporting].filter((v): v is PhotoVerdict => !!v)
  return picks.filter(v => ['stock', 'ad', 'logo', 'graphic'].includes(v.kind) || isStockUrl(v.url) || r.ranked.some(c => c.url === v.url && c.flags.some(f => ['stock-pattern', 'ad', 'logo'].includes(f)))).map(v => v.url)
}

function compare(r: Row): { ok: boolean; line: string } {
  const truth = Expected.parse(readJson(path.join(GOLDEN, r.host, 'expected.json'))).truth.heroPhoto
  const picked = r.sel?.hero?.url ?? null
  if (typeof truth !== 'string' || !truth) return { ok: picked === null, line: `expected no own hero, pipeline picked ${picked ? short(picked) : 'none'}` }
  const ok = !!picked && sameImage(picked, truth)
  return { ok, line: `expected ${truth.length > 70 ? `...${truth.slice(-67)}` : truth}, picked ${picked ? short(picked) : 'none'}` }
}

const OWN = ['own-work', 'team', 'premises', 'vehicle']
// Round b: every photo the page may use must carry its dominant colours (the director's accent source).
function missingColours(rows: Row[]): string[] {
  return rows.flatMap(r => (r.verdicts ?? []).filter(v => OWN.includes(v.kind) && !v.colors?.length).map(v => `${r.host}: no colours for ${short(v.url)}`))
}

// --save writes golden/<host>/photo-verdicts.json for checkDirector (hero colours).
function save(rows: Row[]): void {
  for (const r of rows) if (r.verdicts) fs.writeFileSync(path.join(GOLDEN, r.host, 'photo-verdicts.json'), `${JSON.stringify(r.verdicts, null, 1)}\n`)
}

async function collect(args: string[]): Promise<Row[]> {
  const filter = args.find(a => !a.startsWith('--'))
  const hosts = fs.readdirSync(GOLDEN, { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(path.join(GOLDEN, d.name, 'pages', 'index.json')) && (!filter || d.name.includes(filter))).map(d => d.name)
  const rows: Row[] = []
  for (const host of hosts) { const r = await prepare(host, args.includes('--probe')); rows.push(r); show(r) }
  return rows
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const rows = await collect(args)
  if (args.includes('--save')) save(rows)
  const pending = rows.filter(r => r.pending)
  if (args.includes('--blind') || pending.length) {
    out(pending.length ? `\n${pending.length} host(s) pending handoff responses` : '\nblind run: verdicts ready, expected.json not read')
    process.exit(pending.length ? 3 : 0)
  }
  const failures: string[] = [...missingColours(rows)]
  out('\n--- compare with expected.json truth.heroPhoto (same photo = same file base name after stripping size params, hashes and extensions) ---')
  const sample = rows.filter(r => SAMPLE.includes(r.host))
  for (const r of rows) {
    const c = compare(r)
    out(`  ${c.ok ? 'MATCH' : 'MISS '} ${r.host}${SAMPLE.includes(r.host) ? '' : ' (extra)'}: ${c.line}`)
  }
  const matched = sample.filter(r => compare(r).ok).length
  out(`\nhero matches: ${matched} of ${sample.length} sample sites (bar ${BAR})`)
  if (matched < BAR) failures.push(`hero matches ${matched} of ${sample.length}, bar is ${BAR}`)
  for (const r of rows) { const bad = stockPicked(r); if (bad.length) failures.push(`${r.host}: stock/ad/logo picked ${bad.join(', ')}`) }
  out(`stock or ad image picked on any of ${rows.length} hosts: ${rows.some(r => stockPicked(r).length) ? 'YES' : 'no'}`)
  out(failures.length ? `\nFAILED:\n- ${failures.join('\n- ')}` : '\nALL CHECKS PASSED')
  process.exit(failures.length ? 1 : 0)
}

main().catch(err => { process.stderr.write(`checkPhotos crashed: ${err instanceof Error ? err.message : String(err)}\n`); process.exit(2) })
