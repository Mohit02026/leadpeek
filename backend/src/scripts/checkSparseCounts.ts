import { Standing } from '../report/types'
import type { CollectContext, ResolvedLocation, ToolSession, Treatment } from '../report/collect/context'
import { SPARSE_BELOW, collectStanding, resultFields } from '../report/collect/rankings'
import { lostAndSparse } from '../report/collect/grids'

// Usage: cd backend && ../node_modules/.bin/ts-node --transpile-only src/scripts/checkSparseCounts.ts </dev/null
// Offline check of the result counts on front-door and city searches and of the sparse flag. A stub session answers
// each tool call from the numbers set in each case. The flag must flip exactly at SPARSE_BELOW, the threshold the grid's
// sparsePoints uses. Exit 1 on any failure.

const CLIENT_CID = 'cid-1'
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const ok = (m: string): void => out(`ok    ${m}`)
let failures = 0
const fail = (m: string): void => { failures++; out(`FAIL  ${m}`) }

interface Answers { doorRows: number; doorUnreadable?: number; cityItems: Array<Record<string, unknown>> }

const organic = (n: number): Array<Record<string, unknown>> =>
  Array.from({ length: n }, (_, i) => ({ type: 'organic', organicRank: i + 1, title: `Result ${i + 1} | Med Spa`, domain: `site${i + 1}.com` }))

// One answer per call: the door reply is the client's row plus others, the city reply is the same items for every query.
function doorReply(a: Answers): Record<string, unknown> {
  const readable = Array.from({ length: a.doorRows }, (_, i) => ({ rank_group: i + 1, title: `Clinic ${i + 1}`, cid: i === 0 ? CLIENT_CID : `cid-${i + 1}` }))
  const unreadable = Array.from({ length: a.doorUnreadable ?? 0 }, () => ({ title: 42 }))
  return { results: [...readable, ...unreadable] }
}

function stubSession(a: Answers): ToolSession {
  return {
    async callStructured(name, args) {
      if (name === 'get_local_serp_results') return { text: '', structured: doorReply(a) }
      if (name === 'get_serp_results') {
        const queries = args.queries as Array<{ keyword: string }>
        return { text: '', structured: { results: queries.map(q => ({ keyword: q.keyword, ok: true, items: a.cityItems })) } }
      }
      throw new Error(`unexpected tool ${name}`)
    },
  }
}

const location: ResolvedLocation = {
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: '1 Main St, Houston, TX', phone: null, profileUrl: null,
  latitude: 29.75, longitude: -95.36, cid: CLIENT_CID, profileTitle: 'Glow Medspa', serpLocationName: 'Houston,Texas,United States',
}
const treatment: Treatment = { key: 'laser-hair-removal', keyword: 'laser hair removal', perDoor: true, perCity: true }

function contextFor(a: Answers): CollectContext {
  return {
    company: { name: 'Glow MedSpa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com/' },
    locations: [location], treatments: [treatment], session: stubSession(a), now: () => '2026-12-03T00:00:00Z',
  }
}

async function okStanding(a: Answers): Promise<Extract<ReturnType<typeof Standing.parse>, { status: 'ok' }> | null> {
  const r = await collectStanding(contextFor(a))
  if (r.status !== 'ok') { fail(`standing unavailable: ${r.reason}`); return null }
  return r
}

async function checkDoors(): Promise<void> {
  for (const n of [0, 1, 2, 3, 4]) {
    const r = await okStanding({ doorRows: n, cityItems: organic(3) })
    const door = r?.doorSearches[0]
    if (!door) { fail(`door search with ${n} rows: no row kept`); continue }
    if (door.resultCount !== n) fail(`door with ${n} rows: resultCount ${String(door.resultCount)}`)
    if (door.sparse !== (n < SPARSE_BELOW)) fail(`door with ${n} rows: sparse ${String(door.sparse)}, expected ${n < SPARSE_BELOW}`)
  }
  const mixed = await okStanding({ doorRows: 2, doorUnreadable: 1, cityItems: organic(3) })
  const row = mixed?.doorSearches[0]
  if (row?.resultCount !== 3 || row.sparse !== false) fail(`2 readable + 1 unreadable row: expected count 3 and not sparse, got ${String(row?.resultCount)} ${String(row?.sparse)}`)
  else ok('door: count is every row returned (2 readable + 1 unreadable = 3, not sparse)')
  ok('door: resultCount recorded for 0..4 rows, sparse flips between 2 and 3')
}

async function checkCities(): Promise<void> {
  for (const n of [0, 1, 2, 3, 4]) {
    const items = [...organic(n), { type: 'paid', title: 'Ad Spa        My Ad Center', domain: 'ads.example.com' }]
    const r = await okStanding({ doorRows: 1, cityItems: items })
    const city = r?.citySearches[0]
    if (!city) { fail(`city search with ${n} organic results: no row kept`); continue }
    if (city.resultCount !== n) fail(`city with ${n} organic results: resultCount ${String(city.resultCount)} (a paid row must not count)`)
    if (city.sparse !== (n < SPARSE_BELOW)) fail(`city with ${n} organic results: sparse ${String(city.sparse)}, expected ${n < SPARSE_BELOW}`)
  }
  const pack = await okStanding({ doorRows: 1, cityItems: [...organic(2), { type: 'local_pack', title: 'Other Spa', domain: 'other.com' }] })
  const packRow = pack?.citySearches[0]
  if (packRow?.resultCount !== 3 || packRow.sparse !== false) fail(`2 organic + 1 map-pack entry: expected 3, not sparse; got ${String(packRow?.resultCount)} ${String(packRow?.sparse)}`)
  ok('city: resultCount recorded for 0..4 organic results (paid rows excluded), sparse flips between 2 and 3')
}

function checkThreshold(): void {
  const cases = [0, 1, 2, 3, 4, 5]
  for (const n of cases) {
    const grid = lostAndSparse([{ row: 0, col: 0, rank: null, resultsCount: n }]).sparsePoints
    if (grid !== (resultFields(n).sparse ? 1 : 0)) fail(`grid point with ${n} results disagrees with resultFields (grid sparse ${grid})`)
  }
  if (resultFields(SPARSE_BELOW - 1).sparse !== true || resultFields(SPARSE_BELOW).sparse !== false) fail('sparse does not flip between SPARSE_BELOW - 1 and SPARSE_BELOW')
  ok(`threshold: SPARSE_BELOW ${SPARSE_BELOW} matches the grid sparsePoints rule for 0..5 results`)
}

async function checkPayload(): Promise<void> {
  const r = await okStanding({ doorRows: 2, cityItems: organic(2) })
  if (!r) return
  const parsed = Standing.safeParse(r)
  if (!parsed.success) { fail('standing with counts does not parse'); return }
  const payload = JSON.parse(JSON.stringify(r)) as { doorSearches: Array<{ resultCount?: number; sparse?: boolean }>; citySearches: Array<{ resultCount?: number; sparse?: boolean }> }
  const d = payload.doorSearches[0]
  const c = payload.citySearches[0]
  if (d.resultCount !== 2 || d.sparse !== true || c.resultCount !== 2 || c.sparse !== true) fail('counts are missing from the serialised standing data the narrative reads')
  else ok('payload: resultCount and sparse survive serialisation to the narrative data')
  const door = r.doorSearches[0]
  const { resultCount: _count, sparse: _sparse, ...legacy } = door
  const old = Standing.safeParse({ ...r, doorSearches: [legacy] })
  if (!old.success) fail('a door row saved before the counts existed no longer parses')
  else ok('legacy: rows saved before the counts still parse, with no count')
}

async function main(): Promise<number> {
  await checkDoors()
  await checkCities()
  checkThreshold()
  await checkPayload()
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS result counts recorded for door and city searches; sparse flips at the threshold')
  return failures ? 1 : 0
}

if (require.main === module) main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
