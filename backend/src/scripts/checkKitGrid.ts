import { Grids } from '../report/types'
import type { CollectContext, ToolSession } from '../report/collect/context'
import { isDenseCity } from '../report/collect/denseCity'
import { analyseGrid, collectGrids, parseGridReply, spacingFor, type GridPoint } from '../report/collect/grids'
import { collectStanding } from '../report/collect/rankings'
import { fixtureSession, glowContext, loadWrappers, out } from './checkRankings'

// Usage: npx tsx src/scripts/checkKitGrid.ts
// Kit rules X1, X2 and X5, offline. Replays the saved Glow responses (no network).
// Checks the density rule for grid spacing and door zoom, that an explicit spacing
// still wins, and the lost and sparse counts against a hand-built grid and the saved
// Houston grid. Exit 1 on any failure.

let failures = 0
const fail = (m: string): void => { failures++; out(`FAIL  ${m}`) }
const instant = async (): Promise<void> => undefined
const quiet = (): void => undefined

interface Call { name: string; args: Record<string, unknown> }

// Records every call, then answers from the saved Glow responses. The saved grids were all recorded at 1 km, so the spacing
// is rewritten to 1 for the replay only; what is recorded is the value the code chose.
function recording(calls: Call[]): ToolSession {
  const base = fixtureSession()
  return {
    async callStructured(name, args) {
      calls.push({ name, args })
      return base.callStructured(name, name === 'get_local_rank_grid' ? { ...args, spacingKm: 1 } : args)
    },
  }
}

// cities[i] is the city of location i, so one run can mix dense and non-dense clinics.
function ctxCities(session: ToolSession, cities: string[]): CollectContext {
  const ctx = glowContext(session)
  return { ...ctx, locations: ctx.locations.map((l, i) => ({ ...l, city: cities[i] })) }
}

function checkDensity(): void {
  const cases: Array<[string | null | undefined, boolean]> = [
    ['Los Angeles', true], ['  los angeles ', true], ['NYC', true], ['New York', true], ['Manhattan', true], ['Brooklyn', true],
    ['Chicago', true], ['San Francisco', true], ['Miami', true], ['Boston', true],
    ['Miami Gardens', false], ['Cambridge', false], ['Houston', false], ['Colleyville', false], ['', false], [null, false], [undefined, false],
  ]
  const wrong = cases.filter(([city, want]) => isDenseCity(city) !== want)
  if (wrong.length) fail(`isDenseCity wrong for ${wrong.map(([c]) => JSON.stringify(c)).join(', ')}`)
  else out(`isDenseCity: ${cases.length} city names classified as expected`)
}

function checkSpacingPure(): void {
  const loc = glowContext(fixtureSession()).locations[0]
  const at = (city: string, o: Parameters<typeof spacingFor>[1] = {}): number => spacingFor({ ...loc, city }, o)
  const got = [at('Chicago'), at('Houston'), at('Chicago', { spacingKm: 5 }), at('Houston', { spacingKm: 1 })]
  if (got.join() !== '1,2,5,1') fail(`spacingFor gave ${got.join()}, expected 1,2,5,1`)
  else out('spacingFor: dense 1 km, other 2 km, explicit spacing wins both ways')
}

// Which clinic was sent which spacing, as cid@km; every grid call must be one of the planned pairs.
function sentSpacing(calls: Call[]): string[] {
  const pairs = calls.filter(c => c.name === 'get_local_rank_grid').map(c => `${(c.args.target as { cid: string }).cid}@${String(c.args.spacingKm)}`)
  return [...new Set(pairs)].sort()
}

async function checkGridSpacing(): Promise<void> {
  const cases: Array<{ label: string; cities: string[]; override?: number; want: number[] }> = [
    { label: 'Chicago, Colleyville, McKinney', cities: ['Chicago', 'Colleyville', 'McKinney'], want: [1, 2, 2] },
    { label: 'Houston, Colleyville, McKinney', cities: ['Houston', 'Colleyville', 'McKinney'], want: [2, 2, 2] },
    { label: 'Chicago, Miami, Boston', cities: ['Chicago', 'Miami', 'Boston'], want: [1, 1, 1] },
    { label: 'dense cities, override 2', cities: ['Chicago', 'Colleyville', 'McKinney'], override: 2, want: [2, 2, 2] },
    { label: 'non-dense cities, override 1', cities: ['Houston', 'Colleyville', 'McKinney'], override: 1, want: [1, 1, 1] },
  ]
  for (const c of cases) {
    const calls: Call[] = []
    const ctx = ctxCities(recording(calls), c.cities)
    const r = await collectGrids(ctx, { search: 'med spa', sleep: instant, warn: quiet, ...(c.override ? { spacingKm: c.override } : {}) })
    if (r.status !== 'ok') { fail(`${c.label}: grids unavailable (${r.reason})`); continue }
    const expected = ctx.locations.map((l, i) => `${l.cid}@${c.want[i]}`).sort()
    const sent = sentSpacing(calls)
    if (sent.join() !== expected.join()) fail(`${c.label}: sent ${sent.join(' ')}, expected ${expected.join(' ')}`)
    const stored = r.grids.map(g => `${g.locationId}:${g.spacingKm}`).join(' ')
    const storedWanted = ctx.locations.map((l, i) => `${l.id}:${c.want[i]}`).join(' ')
    if (stored !== storedWanted) fail(`${c.label}: stored spacing ${stored}, expected ${storedWanted}`)
    else out(`spacing ${c.label}: sent ${sent.join(' ')} (stored spacing matches)`)
  }
}

async function checkZoom(): Promise<void> {
  const cases: Array<{ label: string; cities: string[]; want: number[] }> = [
    { label: 'Chicago, Colleyville, McKinney', cities: ['Chicago', 'Colleyville', 'McKinney'], want: [14, 13, 13] },
    { label: 'Miami, Boston, Houston', cities: ['Miami', 'Boston', 'Houston'], want: [14, 14, 13] },
  ]
  for (const c of cases) {
    const calls: Call[] = []
    const ctx = ctxCities(recording(calls), c.cities)
    await collectStanding(ctx, { warn: quiet })
    const doors = calls.filter(x => x.name === 'get_local_serp_results')
    if (!doors.length) { fail(`${c.label}: no door search was sent`); continue }
    const zoomOf = (i: number): string => [...new Set(doors.filter(x => (x.args.near as { latitude: number }).latitude === ctx.locations[i].latitude).map(x => String((x.args.near as { zoom?: number }).zoom)))].join('/')
    const got = c.want.map((_, i) => zoomOf(i))
    if (got.join() !== c.want.map(String).join()) fail(`${c.label}: door zoom ${got.join(' ')}, expected ${c.want.join(' ')}`)
    else out(`door zoom ${c.label}: ${got.join(' ')} (${doors.length} door searches)`)
  }
}

// Rows: [rank, resultsCount, error]. Ranked, lost (results but no rank), lost and sparse, sparse only, failed.
const ROWS: Array<[number | null, number, boolean]> = [[2, 10, false], [null, 8, false], [null, 2, false], [null, 0, false], [null, 0, true]]

function checkLostSparse(): void {
  const points: GridPoint[] = ROWS.flatMap(([rank, resultsCount, error], row) => [0, 1, 2, 3, 4].map(col => ({ row, col, rank, resultsCount, error })))
  const g = analyseGrid(points, 'me')
  if (!g) { fail('hand-built grid did not analyse'); return }
  if (g.lostPoints !== 10 || g.sparsePoints !== 10 || g.counted !== 5) fail(`hand-built grid: lost ${g.lostPoints}, sparse ${g.sparsePoints}, counted ${g.counted}; expected 10, 10, 5`)
  else out(`hand-built grid: lost ${g.lostPoints} (expected 10), sparse ${g.sparsePoints} (expected 10), counted ${g.counted} (expected 5)`)
}

async function checkFixtureCounts(): Promise<void> {
  const ctx = glowContext(recording([]))
  const r = await collectGrids(ctx, { search: 'med spa', sleep: instant, warn: quiet })
  const houston = ctx.locations[0]
  const g = r.status === 'ok' ? r.grids.find(x => x.locationId === houston.id) : undefined
  const saved = loadWrappers().find(w => w.tool === 'get_local_rank_grid' && (w.arguments.target as { cid: string }).cid === houston.cid
    && Math.abs((w.arguments.center as { longitude: number }).longitude - houston.longitude) < 1e-6)
  const points = parseGridReply(saved?.reply?.result?.structuredContent).grid ?? []
  if (!g || points.length !== 25) { fail('no saved Houston grid to recount'); return }
  // Recount from the raw squares, leaving out the columns the result itself excluded as off view.
  const kept = points.filter(p => !g.offViewColumns[p.col])
  const lost = kept.filter(p => !p.error && p.rank === null && (p.resultsCount ?? 0) > 0).length
  const sparse = kept.filter(p => !p.error && p.resultsCount != null && p.resultsCount < 3).length
  out(`Houston saved grid: lost ${g.lostPoints ?? 'missing'} (recount ${lost}), sparse ${g.sparsePoints ?? 'missing'} (recount ${sparse})`)
  if (g.lostPoints !== lost || g.sparsePoints !== sparse) fail(`Houston counts ${g.lostPoints}/${g.sparsePoints} differ from the recount ${lost}/${sparse}`)
}

async function checkOldReports(): Promise<void> {
  const r = await collectGrids(glowContext(recording([])), { search: 'med spa', sleep: instant, warn: quiet })
  if (r.status !== 'ok') { fail(`grids unavailable for the old-report check (${r.reason})`); return }
  const withoutCounts = r.grids.map(g => { const copy: Record<string, unknown> = { ...g }; delete copy.lostPoints; delete copy.sparsePoints; return copy })
  if (!Grids.safeParse({ ...r, grids: withoutCounts }).success) fail('a stored grid without the two counts no longer parses')
  const kept = Grids.safeParse(r)
  const grids = kept.success && kept.data.status === 'ok' ? kept.data.grids : []
  if (!grids.length || grids.some(g => typeof g.lostPoints !== 'number' || typeof g.sparsePoints !== 'number')) fail('the parsed grids drop lostPoints or sparsePoints')
  else out('old grids without the counts still parse; new grids keep both counts')
}

async function main(): Promise<number> {
  checkDensity()
  checkSpacingPure()
  await checkGridSpacing()
  await checkZoom()
  checkLostSparse()
  await checkFixtureCounts()
  await checkOldReports()
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS kit grid spacing, door zoom and lost/sparse counts')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
