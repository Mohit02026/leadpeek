import type { ToolSession } from '../report/collect/context'
import { analyseGrid, collectGrids, parseGridReply, shiftLongitude } from '../report/collect/grids'
import type { GridPoint } from '../report/collect/grids'
import { fixtureSession, glowContext, out } from './checkRankings'

// Usage: npx tsx src/scripts/checkHardening3Grids.ts
// Offline, over the saved Glow grids. Grid hardening: one malformed point costs that point, a grid needs 25 distinct squares,
// an all-failed grid is polled again, the poll has a time budget, a refused call is not repeated, and an edge column is
// left out only while nothing contradicts it.

let failures = 0
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }
const opts = (warnings: string[] = [], waits: number[] = []) => ({ search: 'med spa', sleep: async (ms: number) => { waits.push(ms) }, warn: (m: string) => warnings.push(m) })
type Reply = Awaited<ReturnType<ToolSession['callStructured']>>

const GRID = 'get_local_rank_grid'
const mutate = (base: ToolSession, edit: (grid: Array<Record<string, unknown>>) => void): ToolSession => ({
  async callStructured(name, args) {
    const r = await base.callStructured(name, args)
    if (name !== GRID) return r
    const copy = JSON.parse(JSON.stringify(r.structured)) as { grid: Array<Record<string, unknown>> }
    edit(copy.grid)
    return { ...r, structured: copy }
  },
})

async function badPoints(): Promise<void> {
  out('\nF14: one malformed point costs that point')
  const warnings: string[] = []
  const hurt = mutate(fixtureSession(), g => { delete g[7].rank; g[8].rank = 0; g[9].topResult = { title: 'X', cid: 5 } })
  const r = await collectGrids(glowContext(hurt), { ...opts(warnings), offViewTest: false })
  check(r.status === 'ok' && r.grids.length === 3, 'a grid with three odd points still gives all three grids', r.status === 'ok' ? `${r.grids.length} grids` : r.reason)
  check(warnings.some(w => w.includes('2 of 25 points failed')), 'the two unreadable points are counted as failed', warnings.join(' | '))
}

function completeness(): void {
  const pts: GridPoint[] = Array.from({ length: 25 }, (_, i) => ({ row: Math.floor(i / 5), col: i % 5, rank: 1, resultsCount: 20, topResult: null }))
  const dup = pts.map((p, i) => (i === 24 ? { ...p, row: 0, col: 0 } : p))
  check(analyseGrid(dup, 'x') === null, '25 points with a repeated square are not a grid')
  check(analyseGrid(pts, 'x') !== null, '25 distinct squares are a grid')
  const parsed = parseGridReply({ status: 'completed', grid: [...pts.slice(0, 24), { row: 9, col: 9, rank: 1 }] })
  check(parsed.grid?.length === 24, 'a point outside the 5x5 square is dropped, so the grid is short')
}

const allFailed = (g: Array<Record<string, unknown>>): void => g.forEach(p => { p.rank = null; p.error = true; p.resultsCount = 0 })

async function allErrored(reference: string): Promise<void> {
  out('\nF14: an all-failed grid is polled again')
  const seen = new Set<string>()
  const base = fixtureSession()
  const first = mutate(base, allFailed)
  const session: ToolSession = {
    async callStructured(name, args) {
      const key = JSON.stringify(args)
      if (name === GRID && !seen.has(key)) { seen.add(key); return first.callStructured(name, args) }
      return base.callStructured(name, args)
    },
  }
  const waits: number[] = []
  const r = await collectGrids(glowContext(session), { ...opts([], waits), offViewTest: undefined })
  const same = JSON.stringify(r) === reference
  check(r.status === 'ok' && same, 'the poll that follows an all-failed answer gives the real grid')
  const warnings: string[] = []
  const dead = await collectGrids(glowContext(mutate(fixtureSession(), allFailed)), opts(warnings))
  check(dead.status === 'unavailable' && warnings.length === 3, 'a grid that is all-failed on every poll is unavailable, never "0 ranked"', dead.status)
}

async function pollBudget(reference: string): Promise<void> {
  out('\nF14: the poll has a time budget')
  const base = fixtureSession()
  const asked = new Map<string, number>()
  const slow: ToolSession = {
    async callStructured(name, args) {
      const key = JSON.stringify(args)
      const n = (asked.get(key) ?? 0) + 1
      asked.set(key, n)
      if (name === GRID && n <= 2) return { text: '', structured: { status: 'processing', pointsReady: n * 5, pointsTotal: 25, retryAfterSeconds: 2 } }
      return base.callStructured(name, args)
    },
  }
  const waits: number[] = []
  const r = await collectGrids(glowContext(slow), opts([], waits))
  check(r.status === 'ok' && JSON.stringify(r) === reference, 'a grid that needs two polls (three calls, the shared limit) completes')
  check(waits.length > 0 && waits.every(ms => ms === 2000), 'each wait follows retryAfterSeconds', waits.slice(0, 4).join())
  const warnings: string[] = []
  const stuck: ToolSession = { async callStructured() { return { text: '', structured: { status: 'processing', pointsReady: 7, pointsTotal: 25, retryAfterSeconds: 60 } } } }
  const give = await collectGrids(glowContext(stuck), opts(warnings))
  check(give.status === 'unavailable' && warnings.some(w => w.includes('7 of 25')), 'giving up says how many points were ready', warnings[0] ?? '')
}

async function capped(): Promise<void> {
  out('\nF13: a refused call is not repeated')
  let calls = 0
  const refusing: ToolSession = { async callStructured() { calls++; const e = new Error('call cap reached'); e.name = 'CapExceeded'; throw e } }
  const waits: number[] = []
  await collectGrids(glowContext(refusing), opts([], waits))
  check(calls <= 3 && waits.length === 0, 'no wait and no second try after the cap refusal', `${calls} calls, ${waits.length} waits`)
}

async function edges(): Promise<void> {
  out('\nF14: an edge column is left out only while nothing contradicts it')
  const base = fixtureSession()
  const houston = glowContext(base).locations[0]
  const moved = (args: Record<string, unknown>): boolean => (args.center as { longitude: number }).longitude === shiftLongitude(houston.latitude, houston.longitude, -700)
  const unshifted: ToolSession = { async callStructured(name, args) { return base.callStructured(name, moved(args) ? { ...args, center: { latitude: houston.latitude, longitude: houston.longitude } } : args) } }
  const warnings: string[] = []
  const r = await collectGrids(glowContext(unshifted), opts(warnings))
  check(r.status === 'ok' && r.offViewTest === null && r.grids.every(g => g.offViewColumns.every(c => !c)), 'a test that shows the clinic is not in the column leaves nothing excluded', r.status === 'ok' ? r.grids.map(g => g.offViewColumns.join()).join(' / ') : r.reason)
  check(warnings.some(w => w.includes('counted')), 'a warning says the edge columns were kept in the counts', warnings.join(' | '))
  const unfinished: ToolSession = { async callStructured(name, args): Promise<Reply> { return moved(args) ? { text: '', structured: { status: 'completed', grid: [] } } : base.callStructured(name, args) } }
  const w2: string[] = []
  const u = await collectGrids(glowContext(unfinished), opts(w2))
  check(u.status === 'ok' && u.offViewTest === null && u.grids.some(g => g.offViewColumns.some(Boolean)), 'a test that could not run leaves the exclusion in place')
  check(w2.some(w => w.includes('not confirmed')), 'and says the exclusion is not confirmed', w2.join(' | '))
}

async function main(): Promise<number> {
  const reference = JSON.stringify(await collectGrids(glowContext(fixtureSession()), opts()))
  await badPoints()
  completeness()
  await allErrored(reference)
  await pollBudget(reference)
  await capped()
  await edges()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
