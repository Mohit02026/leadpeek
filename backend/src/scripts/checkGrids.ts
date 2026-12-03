import { Grids } from '../report/types'
import type { ToolSession } from '../report/collect/context'
import { analyseGrid, collectGrids, leaders, offViewColumns, shiftLongitude, type GridPoint } from '../report/collect/grids'
import { expected, fixtureSession, glowContext, loadWrappers, out } from './checkRankings'

// Usage: npx ts-node --transpile-only src/scripts/checkGrids.ts
// Card R1.3 check. Replays the saved grid responses (no network) through
// collectGrids and prints the result against expected.json "grids". Shape and
// counts must match; value differences are info. Exit 1 on a shape, detection
// or recount failure.

let failures = 0
const fail = (m: string): void => { failures++; out(`FAIL  ${m}`) }
const instant = async (): Promise<void> => undefined
const pt = (row: number, col: number, rank: number | null, extra: Partial<GridPoint> = {}): GridPoint =>
  ({ row, col, rank, resultsCount: 20, topResult: { title: `Top ${row}${col}`, cid: `c${row}${col}` }, ...extra })
const flat = (cols: Array<Array<number | null>>): GridPoint[] => cols.flatMap((r, row) => r.map((rank, col) => pt(row, col, rank)))

function checkPure(): void {
  const none = Array.from({ length: 5 }, () => Array<number | null>(5).fill(null))
  if (offViewColumns(flat(none)).some(Boolean)) fail('no rank anywhere must exclude nothing')
  const innerEmpty = flat([[null, null, 1, 2, null], [null, null, 1, 2, null], [null, null, 1, 2, null], [null, null, 1, 2, null], [null, null, 1, 2, null]])
  if (offViewColumns(innerEmpty).join() !== 'true,true,false,false,true') fail(`edge-contiguous rule gave ${offViewColumns(innerEmpty).join()}`)
  const gap = flat(Array.from({ length: 5 }, () => [3, null, 1, 2, null]))
  if (offViewColumns(gap).join() !== 'false,false,false,false,true') fail(`an inner empty column must stay counted, got ${offViewColumns(gap).join()}`)
  const failed = flat(Array.from({ length: 5 }, () => [null, 4, 1, 4, null])).map(p => (p.col === 0 ? { ...p, resultsCount: 0, error: true } : p))
  if (offViewColumns(failed)[0]) fail('a column of failed searches is not evidence of an off-view column')
  const tie = [pt(0, 0, 2, { topResult: { title: 'B Spa', cid: 'b' } }), pt(0, 1, 2, { topResult: { title: 'A Spa', cid: 'a' } }), pt(0, 2, 2, { topResult: { title: 'A Spa', cid: 'a' } }), pt(0, 3, 2, { topResult: { title: 'B Spa', cid: 'b' } }), pt(0, 4, 1, { topResult: { title: 'Me', cid: 'me' } }), pt(1, 0, 3, { topResult: { title: 'C Spa', cid: 'c' } })]
  const l = leaders(tie, 'me')
  if (l.map(x => `${x.name}:${x.wins}`).join() !== 'A Spa:2,B Spa:2') fail(`leaders gave ${JSON.stringify(l)}`)
  if (leaders([pt(0, 0, 2, { topResult: { title: 'Solo', cid: 's' } })], 'me')[0]?.name !== 'Solo') fail('a single square winner should still be named when nobody has two')
  if (shiftLongitude(29.7513654, -95.4517893, -700) !== -95.4590322) fail('700 m shift differs from the saved test grid centre')
  if (analyseGrid(flat(none).slice(0, 24), 'x') !== null) fail('a grid with 24 points must be rejected')
  out('pure rules: edge-contiguous off-view, failed columns, leaders (ties, client excluded), 700 m shift ok')
}

function compare(result: ReturnType<typeof Grids.parse>): void {
  if (result.status !== 'ok') return
  const exp = expected.grids as { search: string; device: string; grids: Array<Record<string, unknown>>; offViewTest: Record<string, unknown> | null }
  if (result.search !== exp.search || result.device !== exp.device) fail(`search/device ${result.search}/${result.device}, expected ${exp.search}/${exp.device}`)
  if (result.grids.length !== exp.grids.length) fail(`${result.grids.length} grids, expected ${exp.grids.length}`)
  const pointsFound = new Map(loadWrappers().filter(w => w.tool === 'get_local_rank_grid').map(w => [JSON.stringify(w.arguments.center), (w.reply?.result?.structuredContent as { summary: { pointsFound: number } }).summary.pointsFound]))
  out('\nGRIDS (got / expected)')
  for (const e of exp.grids) {
    const g = result.grids.find(x => x.locationId === e.locationId)
    if (!g) { fail(`no grid for ${String(e.locationId)}`); continue }
    const allFound = g.cells.flat().filter(c => c !== null).length
    const tool = [...pointsFound.values()]
    if (!tool.includes(allFound)) fail(`${g.locationId}: ${allFound} ranked points, the tool summary lists ${tool.join('/')}`)
    if (g.offViewColumns.join() !== (e.offViewColumns as boolean[]).join()) fail(`${g.locationId}: off-view columns ${g.offViewColumns.join()}, expected ${(e.offViewColumns as boolean[]).join()}`)
    if (g.counted !== e.counted) fail(`${g.locationId}: counted ${g.counted}, expected ${String(e.counted)}`)
    const diff = (a: unknown, b: unknown): string => (a === b ? '' : ' (value differs)')
    out(`  ${g.locationId.padEnd(12)} spacing ${g.spacingKm}/${String(e.spacingKm)}${diff(g.spacingKm, e.spacingKm)}  off view [${g.offViewColumns.map(b => (b ? 'x' : '.')).join('')}]  counted ${g.counted}/${String(e.counted)}  top3 ${g.top3}/${String(e.top3)}${diff(g.top3, e.top3)}  client wins ${g.clientWins}/${String(e.clientWins)}${diff(g.clientWins, e.clientWins)}`)
    out(`      leaders: ${g.leaders.map(l => `${l.name} ${l.wins}`).join('; ') || '-'}   (expected ${(e.leaders as Array<{ name: string; wins: number }>).map(l => `${l.name} ${l.wins}`).join('; ')})`)
  }
  const t = result.offViewTest
  if (!t) fail('off-view test missing')
  else out(`  off-view test: ${t.locationId} ${t.offsetMeters} m, appeared in ${t.appearedInColumn} column (expected ${String(exp.offViewTest?.locationId)} ${String(exp.offViewTest?.offsetMeters)} m ${String(exp.offViewTest?.appearedInColumn)})`)
  if (t && (t.locationId !== exp.offViewTest?.locationId || t.appearedInColumn !== exp.offViewTest?.appearedInColumn || t.offsetMeters !== exp.offViewTest?.offsetMeters)) fail('off-view test record differs from the Spec in shape')
}

// First call per grid answers "processing", the repeat completes: the same arguments must be sent again.
function processingFirst(base: ToolSession, sent: string[]): ToolSession {
  const seen = new Set<string>()
  return {
    async callStructured(name, args) {
      const key = JSON.stringify(args)
      sent.push(key)
      if (name === 'get_local_rank_grid' && !seen.has(key)) { seen.add(key); return { text: '', structured: { status: 'processing', pointsReady: 0, pointsTotal: 25, retryAfterSeconds: 1 } } }
      return base.callStructured(name, args)
    },
  }
}

async function checkRetries(reference: string): Promise<void> {
  const sent: string[] = []
  const waits: number[] = []
  const r = await collectGrids(glowContext(processingFirst(fixtureSession(), sent)), { search: 'med spa', spacingKm: 1, sleep: async ms => { waits.push(ms) } })
  if (JSON.stringify(r) !== reference) fail('a "processing" first answer was not recovered by repeating the call')
  const twice = sent.every(k => sent.filter(s => s === k).length === 2)
  if (!twice) fail('each grid call must be repeated exactly once with the same arguments')
  if (waits.some(ms => ms !== 1000)) fail(`the wait before a repeat should follow retryAfterSeconds, got ${waits.join()}`)
  out(`retry: "processing" first answer, same arguments repeated once (${waits.length} waits), result identical`)
  const warnings: string[] = []
  const never: ToolSession = { async callStructured() { return { text: '', structured: { status: 'processing', retryAfterSeconds: 1 } } } }
  const dead = await collectGrids(glowContext(never), { search: 'med spa', spacingKm: 1, sleep: instant, warn: m => warnings.push(m) })
  if (dead.status !== 'unavailable' || warnings.length !== 3) fail('grids that never complete must give unavailable plus one warning per clinic')
  else out(`gave up after one repeat: ${dead.reason} (${warnings.length} warnings)`)
}

async function checkNegativeTest(): Promise<void> {
  const base = fixtureSession()
  const houston = glowContext(base).locations[0]
  const stale: ToolSession = {
    async callStructured(name, args) {
      const centre = args.center as { longitude: number }
      // The test grid is served the unshifted grid, whose east column is empty: no claim may be made.
      const shifted = centre.longitude !== houston.longitude && centre.longitude === shiftLongitude(houston.latitude, houston.longitude, -700)
      return base.callStructured(name, shifted ? { ...args, center: { latitude: houston.latitude, longitude: houston.longitude } } : args)
    },
  }
  const warnings: string[] = []
  const r = await collectGrids(glowContext(stale), { search: 'med spa', spacingKm: 1, sleep: instant, warn: m => warnings.push(m) })
  if (r.status !== 'ok' || r.offViewTest !== null || !warnings.some(w => w.includes('did not appear'))) fail('a test grid that does not show the clinic must give offViewTest null with a warning')
  else out('off-view test negative case: clinic not in the test column gives null and a warning')
}

async function main(): Promise<number> {
  checkPure()
  const warnings: string[] = []
  const result = await collectGrids(glowContext(fixtureSession()), { search: 'med spa', spacingKm: 1, sleep: instant, warn: m => warnings.push(m) })
  if (result.status !== 'ok') { fail(`grids unavailable: ${result.reason}`); return 1 }
  if (!Grids.safeParse(result).success) fail('result does not parse as Grids')
  compare(result)
  warnings.forEach(w => out(`info  warning: ${w}`))
  await checkRetries(JSON.stringify(result))
  await checkNegativeTest()
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS grids have the expected shape, counts and off-view detection')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
