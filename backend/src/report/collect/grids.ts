import { z } from 'zod'
import { stamp, type CollectContext, type ResolvedLocation } from './context'
import { SPARSE_BELOW, attempt, type Attempt } from './rankings'
import { isMissingName } from './placeholderName'
import { isDenseCity } from './denseCity'
import { Grids, type Ok, type Provenance } from '../types'
import { MAX_ATTEMPTS } from '../run/limits'

// Card R1.3: the `grids` section (page 4). One 5x5 get_local_rank_grid per clinic
// for the head search, centred on the profile's coordinates, target matched by cid.
// A column that came back empty although results were present is off view of the
// phone's map and is left out of every count; a test grid centred off the clinic
// shows whether the clinic appears in that column when it is nearer the edge.

type GridsT = z.infer<typeof Grids>
type GridsOk = Ok<GridsT>
export type LocationGridT = GridsOk['grids'][number]
type OffViewTestT = NonNullable<GridsOk['offViewTest']>

export interface GridPoint {
  row: number
  col: number
  rank: number | null
  resultsCount?: number | null
  topResult?: { title: string | null; cid: string | null } | null
  error?: boolean | null
}

const Coord = z.number().int().min(0).max(4)
const Placed = z.object({ row: Coord, col: Coord })
const Measured = z.object({
  rank: z.number().int().positive().nullable(),
  resultsCount: z.number().int().nonnegative().nullish(),
  error: z.boolean().nullish(),
})
const TopResult = z.object({ title: z.string().nullable(), cid: z.string().nullable() }).nullish()
const GridEnvelope = z.object({
  status: z.enum(['completed', 'processing']).optional(),
  retryAfterSeconds: z.number().optional(),
  pointsReady: z.number().optional(),
  pointsTotal: z.number().optional(),
  grid: z.array(z.unknown()).optional(),
  summary: z.object({ pointsFound: z.number() }).partial().optional(),
})
export type GridReply = Omit<z.infer<typeof GridEnvelope>, 'grid'> & { grid?: GridPoint[] }

// One point of the wrong shape (rank missing or 0, a non-text cid) must not cost the other 24: it becomes a failed point, which
// counts as not found and is never evidence of an off-view column. A point with no usable square is dropped (the grid is then short).
function pointOf(raw: unknown): GridPoint | null {
  const at = Placed.safeParse(raw)
  if (!at.success) return null
  const body = Measured.safeParse(raw)
  if (!body.success) return { ...at.data, rank: null, resultsCount: 0, topResult: null, error: true }
  const top = TopResult.safeParse((raw as { topResult?: unknown }).topResult)
  return { ...at.data, ...body.data, topResult: top.success ? top.data : null }
}

export function parseGridReply(structured: unknown): GridReply {
  const { grid, ...rest } = GridEnvelope.parse(structured)
  return { ...rest, ...(grid ? { grid: grid.flatMap(p => pointOf(p) ?? []) } : {}) }
}

// 25 distinct squares of the 5x5 grid: 25 entries that repeat a square leave another square unmeasured.
const isComplete = (grid: GridPoint[] | undefined): grid is GridPoint[] =>
  !!grid && grid.length === SIZE * SIZE && new Set(grid.map(p => p.row * SIZE + p.col)).size === SIZE * SIZE
const allFailed = (grid: GridPoint[]): boolean => grid.every(p => p.error)

// ---------- pure analysis ----------

const SIZE = 5
const LEADERS_SHOWN = 3
const LEADER_MIN_WINS = 2

// Edge columns only, contiguous from the edge: an empty inner column is a weak spot, not a map edge.
// With no rank anywhere there is no evidence about the view, so nothing is excluded.
export function offViewColumns(points: GridPoint[]): boolean[] {
  const col = (c: number): GridPoint[] => points.filter(p => p.col === c)
  const empty = (c: number): boolean => col(c).every(p => p.rank === null && !p.error && (p.resultsCount ?? 0) > 0)
  if (points.every(p => p.rank === null)) return Array<boolean>(SIZE).fill(false)
  const west = empty(0)
  const east = empty(SIZE - 1)
  return [west, west && empty(1), false, east && empty(SIZE - 2), east]
}

export function leaders(points: GridPoint[], clientCid: string): LocationGridT['leaders'] {
  const wins = new Map<string, { name: string; wins: number }>()
  for (const p of points) {
    const top = p.topResult
    if (!top?.cid || !top.title || isMissingName(top.title) || top.cid === clientCid) continue
    wins.set(top.cid, { name: top.title, wins: (wins.get(top.cid)?.wins ?? 0) + 1 })
  }
  const ranked = [...wins.values()].sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name))
  const strong = ranked.filter(l => l.wins >= LEADER_MIN_WINS).slice(0, LEADERS_SHOWN)
  return strong.length ? strong : ranked.slice(0, 1)
}

// Lost: the square has results but the business is not in them. Sparse: fewer than SPARSE_BELOW results there at all.
// A failed square has no answer, so it is neither.
export const lostAndSparse = (points: GridPoint[]): { lostPoints: number; sparsePoints: number } => ({
  lostPoints: points.filter(p => !p.error && p.rank === null && (p.resultsCount ?? 0) > 0).length,
  sparsePoints: points.filter(p => !p.error && p.resultsCount != null && p.resultsCount < SPARSE_BELOW).length,
})

// keepEdges: count every column, even one that looks off view (the test grid did not back that reading).
export function analyseGrid(points: GridPoint[], clientCid: string, keepEdges = false): Omit<LocationGridT, 'locationId' | 'spacingKm' | 'source'> | null {
  if (!isComplete(points)) return null
  const cells = Array.from({ length: SIZE }, () => Array<number | null>(SIZE).fill(null))
  for (const p of points) cells[p.row][p.col] = p.rank
  const off = keepEdges ? Array<boolean>(SIZE).fill(false) : offViewColumns(points)
  const kept = points.filter(p => !off[p.col])
  const ranked = kept.filter(p => p.rank !== null)
  return {
    offViewColumns: off, cells,
    top3: ranked.filter(p => (p.rank ?? 99) <= 3).length,
    counted: ranked.length,
    clientWins: ranked.filter(p => p.rank === 1).length,
    leaders: leaders(kept, clientCid),
    ...lostAndSparse(kept),
  }
}

// Metres east or west on a parallel, rounded like the saved fixture's centre.
export function shiftLongitude(latitude: number, longitude: number, metres: number): number {
  const kmPerDegree = 111.32 * Math.cos((latitude * Math.PI) / 180)
  return Math.round((longitude + metres / 1000 / kmPerDegree) * 1e7) / 1e7
}

export const appearsInColumn = (points: GridPoint[], col: number): boolean =>
  points.some(p => p.col === col && p.rank !== null)

// ---------- collection ----------

export interface GridOptions {
  // Head search for every grid; default is the first treatment flagged for front doors.
  search?: string
  spacingKm?: number
  // Re-run one grid 700 m off centre when a column was excluded. Costs one more grid (25 points).
  offViewTest?: boolean
  warn?: (message: string) => void
  sleep?: (ms: number) => Promise<void>
}

// Dense cities get 1 km squares; elsewhere 2 km keeps the point count and the call cost down.
export const spacingFor = (loc: ResolvedLocation, o: GridOptions): number => o.spacingKm ?? (isDenseCity(loc.city) ? 1 : 2)

const pause = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

// A poll costs nothing at the provider but counts against the run's call cap and the shared limit on asking again: the first call and
// two polls at most. Time is free, so the wait budget fits two full waits.
const MAX_POLLS = MAX_ATTEMPTS
const MAX_FAILED_CALLS = MAX_ATTEMPTS
const WAIT_BUDGET_MS = 180_000
const MAX_WAIT_MS = 90_000
const FAILED_CALL_WAIT_MS = 15_000

interface GridRun { reply: GridReply | null; why: string }
type Step = { kind: 'done'; reply: GridReply } | { kind: 'final'; why: string } | { kind: 'wait'; ms: number; why: string; failedCall: boolean; final?: true } | { kind: 'refused'; why: string }

// What one answer means. Only a "processing" answer, a failed call or a grid whose every point failed is worth waiting for: any other
// answer that is final and unusable (no grid, a short grid) would be the same a minute later.
function stepOf(res: Attempt<GridReply>): Step {
  if (!res.ok) return res.capped ? { kind: 'refused', why: res.reason } : { kind: 'wait', ms: FAILED_CALL_WAIT_MS, why: res.reason, failedCall: true, ...(res.final ? { final: true as const } : {}) }
  const r = res.value
  const ms = Math.min((r.retryAfterSeconds ?? 60) * 1000, MAX_WAIT_MS)
  if (r.status === 'processing') return { kind: 'wait', ms, why: `still processing, ${r.pointsReady ?? 0} of ${r.pointsTotal ?? SIZE * SIZE} points ready`, failedCall: false }
  if (!isComplete(r.grid)) return { kind: 'final', why: 'the answer held no complete grid' }
  return allFailed(r.grid) ? { kind: 'wait', ms, why: `all ${SIZE * SIZE} points failed`, failedCall: false } : { kind: 'done', reply: r }
}

// The first call can answer "0 of 25 back"; the same call again collects the batch at no charge. Every call after the first is a poll, so it
// must reach the provider (answered from the run's memory it would only repeat the old answer).
async function runGrid(ctx: CollectContext, args: Record<string, unknown>, sleep: (ms: number) => Promise<void>): Promise<GridRun> {
  let waited = 0
  let failedCalls = 0
  let why = 'no answer'
  for (let pass = 0; pass < MAX_POLLS; pass++) {
    const step = stepOf(await attempt(ctx, 'get_local_rank_grid', args, parseGridReply, 1, pass > 0))
    if (step.kind === 'done') return { reply: step.reply, why: '' }
    why = step.why
    if (step.kind !== 'wait' || (step.failedCall && step.final)) break
    if (step.failedCall && ++failedCalls >= MAX_FAILED_CALLS) break
    if (waited + step.ms > WAIT_BUDGET_MS) break
    waited += step.ms
    await sleep(step.ms)
  }
  return { reply: null, why }
}

const gridArgs = (search: string, cid: string, lat: number, lon: number, spacingKm: number): Record<string, unknown> =>
  ({ keyword: search, target: { cid }, center: { latitude: lat, longitude: lon }, gridSize: SIZE, spacingKm })

// confirmed: the clinic shows up in the edge column when it is nearer. contradicted: the test ran and it did not. unknown: the test could not run.
type Verdict = 'confirmed' | 'contradicted' | 'unknown'
interface OffViewCheck { test: OffViewTestT | null; verdict: Verdict }

async function offViewCheck(ctx: CollectContext, grids: LocationGridT[], search: string, o: GridOptions): Promise<OffViewCheck | null> {
  const flagged = grids.find(g => g.offViewColumns[SIZE - 1] || g.offViewColumns[0])
  const loc = ctx.locations.find(l => l.id === flagged?.locationId)
  if (!flagged || !loc) return null
  // The test repeats the flagged clinic's own grid, so it uses that grid's spacing.
  const spacingKm = flagged.spacingKm
  const east = flagged.offViewColumns[SIZE - 1]
  const metres = 700
  // Moving the centre away from the excluded edge brings that edge column nearer the clinic.
  const lon = shiftLongitude(loc.latitude, loc.longitude, east ? -metres : metres)
  const { reply, why } = await runGrid(ctx, gridArgs(search, loc.cid, loc.latitude, lon, spacingKm), o.sleep ?? pause)
  if (!reply?.grid) { o.warn?.(`off-view test grid for ${loc.id} did not complete (${why})`); return { test: null, verdict: 'unknown' } }
  if (!appearsInColumn(reply.grid, east ? SIZE - 1 : 0)) { o.warn?.(`off-view test for ${loc.id}: the clinic did not appear in the ${east ? 'east' : 'west'} column`); return { test: null, verdict: 'contradicted' } }
  const source: Provenance = stamp(ctx, 'get_local_rank_grid', search)
  return { test: { locationId: loc.id, offsetMeters: metres, appearedInColumn: east ? 'east' : 'west', source }, verdict: 'confirmed' }
}

interface Collected { grid: LocationGridT; points: GridPoint[] }

async function collectOne(ctx: CollectContext, loc: ResolvedLocation, search: string, spacingKm: number, o: GridOptions): Promise<Collected | null> {
  const { reply, why } = await runGrid(ctx, gridArgs(search, loc.cid, loc.latitude, loc.longitude, spacingKm), o.sleep ?? pause)
  const facts = reply?.grid ? analyseGrid(reply.grid, loc.cid) : null
  if (!reply?.grid || !facts) { o.warn?.(`grid for ${loc.id}: no usable result (${why})`); return null }
  const failed = reply.grid.filter(p => p.error).length
  if (failed) o.warn?.(`grid for ${loc.id}: ${failed} of 25 points failed and count as not found`)
  return { grid: { locationId: loc.id, spacingKm, ...facts, source: stamp(ctx, 'get_local_rank_grid', search) }, points: reply.grid }
}

// The edge columns were left out because they came back empty, a reading the test grid is meant to back. When the test shows the
// clinic is not in that column, the columns are counted again (an unproven exclusion would flatter the clinic) and a warning says so.
function settle(done: Collected[], ctx: CollectContext, check: OffViewCheck | null, o: GridOptions): LocationGridT[] {
  if (check?.verdict === 'unknown') o.warn?.('edge columns that came back empty stay left out of the counts, but the off-view test did not run, so that is not confirmed')
  if (check?.verdict !== 'contradicted') return done.map(d => d.grid)
  o.warn?.('the off-view test did not back the edge-column exclusion, so every column is counted')
  return done.map(d => {
    const cid = ctx.locations.find(l => l.id === d.grid.locationId)?.cid ?? ''
    const facts = analyseGrid(d.points, cid, true)
    return facts ? { ...d.grid, ...facts } : d.grid
  })
}

export async function collectGrids(ctx: CollectContext, o: GridOptions = {}): Promise<GridsT> {
  const search = o.search ?? ctx.treatments.find(t => t.perDoor)?.keyword ?? ctx.treatments[0]?.keyword
  if (!search) return { status: 'unavailable', reason: 'No search term to run the rank grids on.' }
  const done: Collected[] = []
  for (const loc of ctx.locations) {
    const c = await collectOne(ctx, loc, search, spacingFor(loc, o), o)
    if (c) done.push(c)
  }
  if (!done.length) return { status: 'unavailable', reason: 'No rank grid completed.' }
  const check = o.offViewTest === false ? null : await offViewCheck(ctx, done.map(d => d.grid), search, o)
  const grids = settle(done, ctx, check, o)
  const parsed = Grids.safeParse({ status: 'ok', search, device: 'mobile', grids, offViewTest: check?.test ?? null })
  return parsed.success ? parsed.data : { status: 'unavailable', reason: 'Grid results did not fit the report contract.' }
}
