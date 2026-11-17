import { readdirSync, readFileSync } from 'fs'
import { join, resolve } from 'path'
import { Standing } from '../report/types'
import type { CollectContext, ResolvedLocation, ToolSession, Treatment } from '../report/collect/context'
import { buildStanding, collectStanding, doorPosition, mapOutcome, mapPack, organicLeader, parseDoorRows, brandOf, type SerpItem } from '../report/collect/rankings'

// Usage: npx ts-node --transpile-only src/scripts/checkRankings.ts
// Card R1.2 check. Replays the saved raw responses (no network) through
// collectStanding and prints the result against expected.json "standing":
// same shape and counts are required, value differences are reported as info.
// Exit 1 on a schema, count or recount failure.

export const GLOW = resolve(__dirname, '../../../research/seo-report/golden/glow')
export const out = (s: string): void => { process.stdout.write(`${s}\n`) }

interface Wrapper { tool: string; arguments: Record<string, unknown>; reply?: { result?: { structuredContent?: unknown } } }
type Structured = Record<string, unknown>

export function loadWrappers(): Wrapper[] {
  const dir = join(GLOW, 'raw')
  return readdirSync(dir).filter(f => f.endsWith('.json') && !f.startsWith('_'))
    .map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Wrapper)
    .filter(w => w.reply?.result?.structuredContent)
}

interface Replay { failFirst?: boolean }

// Coordinates rounded so 29.751365399999997 (profile) and 29.7513654 (saved argument) are one key.
const at = (c: unknown): string => { const { latitude, longitude } = c as { latitude: number; longitude: number }; return `${latitude.toFixed(6)},${longitude.toFixed(6)}` }

// Serves each call from the saved response with the same arguments; anything unsaved fails like a dead tool.
export function fixtureSession(replay: Replay = {}): ToolSession {
  const ws = loadWrappers()
  const doors = new Map<string, unknown>()
  const serps = new Map<string, Structured>()
  const grids = new Map<string, unknown>()
  for (const w of ws) {
    const a = w.arguments as Record<string, never>
    const sc = w.reply?.result?.structuredContent
    if (w.tool === 'get_local_serp_results') doors.set(`${a.keyword}|${at(a.near)}`, sc)
    if (w.tool === 'get_local_rank_grid') grids.set(`${a.keyword}|${(a.target as { cid: string }).cid}|${at(a.center)}|${a.spacingKm}`, sc)
    if (w.tool === 'get_serp_results') {
      const res = (sc as { results: Structured[] }).results
      ;(a.queries as Array<Record<string, unknown>>).forEach((q, i) => {
        const key = `${q.keyword}|${q.locationName}|${q.device}|${a.depth}`
        if (res[i]?.ok || !serps.has(key)) serps.set(key, res[i])
      })
    }
  }
  const failed = new Set<string>()
  return {
    async callStructured(name, args) {
      const first = !failed.has(name)
      failed.add(name)
      if (replay.failFirst && first && name !== 'get_serp_results') throw new Error('simulated tool failure')
      if (name === 'get_serp_results') {
        const queries = args.queries as Array<Record<string, unknown>>
        const results = queries.map(q => {
          const hit = serps.get(`${q.keyword}|${q.locationName}|${q.device}|${args.depth}`)
          return !hit || (replay.failFirst && first) ? { keyword: q.keyword, ok: false, error: 'no result' } : hit
        })
        return { text: '', structured: { results } }
      }
      const key = name === 'get_local_serp_results' ? `${args.keyword}|${at(args.near)}` : `${args.keyword}|${(args.target as { cid: string }).cid}|${at(args.center)}|${args.spacingKm}`
      const hit = (name === 'get_local_serp_results' ? doors : grids).get(key)
      if (!hit) throw new Error(`no saved response for ${name} ${key}`)
      return { text: '', structured: hit }
    },
  }
}

const readJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8'))

function location(id: string, file: string, city: string, serpLocationName: string): ResolvedLocation {
  const w = readJson(join(GLOW, 'raw', file)) as { reply: { result: { structuredContent: { profile: Record<string, never> } } } }
  const p = w.reply.result.structuredContent.profile
  return {
    id, label: city, city, region: 'Texas', address: p.address, phone: p.phone, profileUrl: null,
    latitude: Number(p.latitude), longitude: Number(p.longitude), cid: String(p.cid), profileTitle: String(p.title), serpLocationName,
  }
}

export const expected = readJson(join(GLOW, 'expected.json')) as { standing: { doorSearches: Array<Record<string, unknown>>; citySearches: Array<Record<string, unknown>>; tallies: unknown }; grids: Record<string, unknown> }

export function glowContext(session: ToolSession): CollectContext {
  const door = new Set(expected.standing.doorSearches.map(r => String(r.treatment)))
  const city = new Set(expected.standing.citySearches.map(r => String(r.treatment)))
  const treatments: Treatment[] = [...new Set([...door, ...city])].map(k => ({ key: k.replace(/ /g, '-'), keyword: k, perDoor: door.has(k), perCity: city.has(k) }))
  return {
    company: { name: 'Glow MedSpa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com/' },
    locations: [
      location('houston', 'profile_houston_structured.json', 'Houston', 'Houston,Texas,United States'),
      location('colleyville', 'profile_colleyville_structured.json', 'Colleyville', 'Colleyville,Texas,United States'),
      location('mckinney', 'profile_mckinney_structured.json', 'McKinney', 'McKinney,Collin County,Texas,United States'),
    ],
    treatments, session, now: () => '2026-11-16T00:00:00Z',
  }
}

const slug = (s: string): string => s.replace(/ /g, '-')
const pos = (p: unknown): string => (p === null || p === undefined ? 'none' : `#${String(p)}`)
let failures = 0
const fail = (m: string): void => { failures++; out(`FAIL  ${m}`) }
const info = (m: string): void => out(`info  ${m}`)

function checkParser(): void {
  const rows = loadWrappers().filter(w => w.tool === 'get_local_serp_results' && String(w.arguments.keyword) !== '')
  let n = 0
  for (const w of rows) {
    let parsed
    try { parsed = parseDoorRows(w.reply?.result?.structuredContent) } catch { fail(`parseDoorRows rejected ${String(w.arguments.keyword)}`); continue }
    for (const r of parsed) { n++; if (!r.title || !r.cid) fail(`row ${r.rank} without title or cid in "${String(w.arguments.keyword)}"`) }
  }
  out(`parseDoorRows: ${rows.length} saved door SERPs, ${n} rows, every row has title and cid`)
  const sample = parseDoorRows(rows[0].reply?.result?.structuredContent)[0]
  const missing = (['rating', 'reviews', 'ratingDistribution', 'phone', 'address'] as const).filter(k => sample[k] === null)
  if (missing.length) fail(`first row misses ${missing.join(', ')}`)
  if (doorPosition(parseDoorRows(rows[0].reply?.result?.structuredContent), 'not-a-cid') !== null) fail('an unknown cid must give null')
}

function checkPure(ctx: CollectContext): void {
  const loc = ctx.locations[0]
  const brand = brandOf(ctx)
  const item = (type: string, title: string, organicRank: number | null = null, domain: string | null = null): SerpItem => ({ type, title, organicRank, domain })
  const pack = mapPack([item('local_pack', 'A Spa'), item('local_pack', 'Glow Medical Aesthetics'), item('local_pack', 'Glow Medspa Houston'), item('local_pack', 'Ad Spa        My Ad Center'), item('local_pack', 'Fifth')])
  if (pack.join('|') !== 'A Spa|Glow Medical Aesthetics|Glow Medspa Houston') fail(`mapPack gave ${pack.join('|')}`)
  const o = mapOutcome(pack, loc, brand)
  if (o.mapPosition !== 3 || o.mapWinners.length !== 1 || o.mapWinners[0].name !== 'A Spa') fail('behind the leader: expected position 3 and the leader only')
  const none = mapOutcome(['A Spa', 'Glow Medical Aesthetics', 'Z'], loc, brand)
  if (none.mapPosition !== null || none.mapWinners.length !== 3 || !none.mapWinners[1].lookalike || none.mapWinners[0].lookalike) fail('not in pack: expected three winners, only Glow Medical Aesthetics a lookalike')
  const closed = organicLeader([item('organic', 'CLEAR IMAGE LASER STUDIO - CLOSED - Updated 2026 - Yelp', 1, 'www.yelp.com')], 'laser hair removal', 'glowmedspa.com')
  if (closed?.kind !== 'closed-listing' || closed.name !== 'Clear Image Laser Studio') fail(`closed listing gave ${JSON.stringify(closed)}`)
  const biz = organicLeader([item('organic', 'Laser Hair Removal McKinney TX | Dermatology Center of McKinney', 1, 'dcmckinney.com')], 'laser hair removal', 'glowmedspa.com')
  if (biz?.kind !== 'business' || biz.name !== 'Dermatology Center of McKinney') fail(`business leader gave ${JSON.stringify(biz)}`)
  if (organicLeader([item('organic', '8 Houston Med Spas That Gave Us the Glow-Up', 1, 'htownbest.com')], 'med spa', 'glowmedspa.com') !== null) fail('a list article must not be an organic leader')
  out('pure rules: pack order, ad row, lookalike, closed listing, business, list article ok')
}

function compare(result: ReturnType<typeof Standing.parse>): void {
  if (result.status !== 'ok') return
  const exp = expected.standing
  if (result.doorSearches.length !== exp.doorSearches.length) fail(`door rows ${result.doorSearches.length}, expected ${exp.doorSearches.length}`)
  if (result.citySearches.length !== exp.citySearches.length) fail(`city rows ${result.citySearches.length}, expected ${exp.citySearches.length}`)
  out('\nFRONT DOORS (got / expected)')
  for (const e of exp.doorSearches) {
    const g = result.doorSearches.find(r => r.locationId === e.locationId && r.treatment === e.treatment)
    if (!g) { fail(`no door row for ${String(e.locationId)} / ${String(e.treatment)}`); continue }
    out(`  ${String(e.locationId).padEnd(12)} ${String(e.treatment).padEnd(20)} ${pos(g.position).padEnd(6)} / ${pos(e.position)}${g.position === e.position ? '' : '   info: value differs'}`)
  }
  out('\nCITY SEARCHES (map / website best, reads, winners, leader)')
  for (const e of exp.citySearches) {
    const g = result.citySearches.find(r => r.locationId === e.locationId && r.treatment === e.treatment)
    if (!g) { fail(`no city row for ${String(e.query)}`); continue }
    out(`  ${g.query.padEnd(34)} map ${pos(g.mapPosition)} (exp ${pos(e.mapPosition)})  site ${pos(g.websiteBest)} (exp ${pos(e.websiteBest)}) reads [${g.websiteReads?.map(pos).join(' ')}]`)
    out(`      winners: ${g.mapWinners.map(w => `${w.name}${w.lookalike ? ' (lookalike)' : ''}`).join('; ') || '-'}  | leader: ${g.organicLeader ? `${g.organicLeader.name} [${g.organicLeader.kind}]` : '-'}`)
    if (g.websiteReads?.length !== 3) fail(`${g.query}: expected 3 website reads`)
  }
  recount(result)
}

function recount(r: Extract<ReturnType<typeof Standing.parse>, { status: 'ok' }>): void {
  const top3 = (p: number | null): boolean => p !== null && p <= 3
  const t = r.tallies
  const same = t.doorSearches === r.doorSearches.length && t.doorNumberOne === r.doorSearches.filter(d => d.position === 1).length && t.doorTop3 === r.doorSearches.filter(d => top3(d.position)).length
  if (!same) fail('door tallies differ from a recount')
  for (const c of t.city) {
    const rows = r.citySearches.filter(x => x.locationId === c.locationId)
    if (c.searches !== rows.length || c.inTop3 !== rows.filter(x => top3(x.mapPosition)).length) fail(`city tally for ${c.locationId} differs from a recount`)
  }
  const e = expected.standing.tallies as typeof t
  out(`\nTALLIES got: doors ${t.doorSearches}, #1 ${t.doorNumberOne}, top3 ${t.doorTop3}, city ${t.city.map(c => `${c.locationId} ${c.inTop3}/${c.searches}`).join(', ')}`)
  out(`TALLIES exp: doors ${e.doorSearches}, #1 ${e.doorNumberOne}, top3 ${e.doorTop3}, city ${e.city.map(c => `${c.locationId} ${c.inTop3}/${c.searches}`).join(', ')}`)
  if (e.city.map(c => `${c.locationId}:${c.searches}`).join() !== t.city.map(c => `${c.locationId}:${c.searches}`).join()) fail('city tally locations or counts differ in shape')
}

// Bug 5: a company with no Google profile has no front door; standing is still ok with city searches and zero doors.
async function noDoors(ctx: CollectContext, pairs: Array<{ locationId: string; treatment: string }>): Promise<void> {
  const cityOnly = await collectStanding({ ...ctx, treatments: ctx.treatments.map(t => ({ ...t, perDoor: false })) }, { pairs })
  const ok = cityOnly.status === 'ok' && cityOnly.doorSearches.length === 0 && cityOnly.citySearches.length > 0 && cityOnly.tallies.doorSearches === 0
  if (!ok) fail('city-only standing (no door searches) must be ok with zero doors and the city searches kept')
  else if (!Standing.safeParse(cityOnly).success) fail('zero-door standing does not parse as Standing')
  else out('zero doors: standing is ok with city searches only')
  if (buildStanding([], [], ['houston']).status !== 'unavailable') fail('no door and no city search must stay unavailable')
}

async function main(): Promise<number> {
  const ctx = glowContext(fixtureSession())
  checkParser()
  checkPure(ctx)
  const pairs = [...expected.standing.doorSearches, ...expected.standing.citySearches].map(r => ({ locationId: String(r.locationId), treatment: slug(String(r.treatment)) }))
  const warnings: string[] = []
  const result = await collectStanding(ctx, { pairs, warn: m => warnings.push(m) })
  if (result.status !== 'ok') { fail(`standing unavailable: ${result.reason}`); return 1 }
  if (!Standing.safeParse(result).success) fail('result does not parse as Standing')
  compare(result)
  warnings.forEach(w => info(`warning: ${w}`))
  const flaky = await collectStanding(glowContext(fixtureSession({ failFirst: true })), { pairs })
  if (JSON.stringify(flaky) !== JSON.stringify(result)) fail('a first-call failure was not recovered by the retry')
  else out('retry: first call of every tool failed, result identical after retries')
  await noDoors(ctx, pairs)
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS standing has the expected shape and counts')
  return failures ? 1 : 0
}

if (require.main === module) main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
