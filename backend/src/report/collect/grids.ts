import { z } from 'zod'
import { stamp, type CollectContext, type ResolvedLocation } from './context'
import { attempt } from './rankings'
import { Grids, type Ok, type Provenance } from '../types'

// Card R1.3: the `grids` section (page 4). One 5x5 get_local_rank_grid per clinic
// for the head search, centred on the profile's coordinates, target matched by cid.
// A column that came back empty although results were present is off view of the
// phone's map and is left out of every count; a test grid centred off the clinic
// shows whether the clinic appears in that column when it is nearer the edge.

type GridsT = z.infer<typeof Grids>
type GridsOk = Ok<GridsT>
export type LocationGridT = GridsOk['grids'][number]
type OffViewTestT = NonNullable<GridsOk['offViewTest']>

const Point = z.object({
  row: z.number().int().min(0).max(4),
  col: z.number().int().min(0).max(4),
  rank: z.number().int().positive().nullable(),
  resultsCount: z.number().int().nonnegative().nullish(),
  topResult: z.object({ title: z.string().nullable(), cid: z.string().nullable() }).nullish(),
  error: z.boolean().nullish(),
})
export type GridPoint = z.infer<typeof Point>
const GridReply = z.object({
  status: z.enum(['completed', 'processing']).optional(),
  retryAfterSeconds: z.number().optional(),
  grid: z.array(Point).optional(),
  summary: z.object({ pointsFound: z.number() }).partial().optional(),
})
export type GridReply = z.infer<typeof GridReply>

export const parseGridReply = (structured: unknown): GridReply => GridReply.parse(structured)
const isDone = (r: GridReply): boolean => r.status !== 'processing' && r.grid?.length === 25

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
    if (!top?.cid || !top.title || top.cid === clientCid) continue
    wins.set(top.cid, { name: top.title, wins: (wins.get(top.cid)?.wins ?? 0) + 1 })
  }
  const ranked = [...wins.values()].sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name))
  const strong = ranked.filter(l => l.wins >= LEADER_MIN_WINS).slice(0, LEADERS_SHOWN)
  return strong.length ? strong : ranked.slice(0, 1)
}

export function analyseGrid(points: GridPoint[], clientCid: string): Omit<LocationGridT, 'locationId' | 'spacingKm' | 'source'> | null {
  if (points.length !== SIZE * SIZE) return null
  const cells = Array.from({ length: SIZE }, () => Array<number | null>(SIZE).fill(null))
  for (const p of points) cells[p.row][p.col] = p.rank
  const off = offViewColumns(points)
  const kept = points.filter(p => !off[p.col])
  const ranked = kept.filter(p => p.rank !== null)
  return {
    offViewColumns: off, cells,
    top3: ranked.filter(p => (p.rank ?? 99) <= 3).length,
    counted: ranked.length,
    clientWins: ranked.filter(p => p.rank === 1).length,
    leaders: leaders(kept, clientCid),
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

const pause = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

// The first call can answer "0 of 25 back"; the same call again collects the batch at no charge. The second call is a poll, so it must
// reach the provider (answered from the run's memory it would only repeat "0 of 25 back"). Only a "processing" answer or a failed call
// is worth waiting for: an answer that is final and unusable (no grid, a short grid) would be the same a minute later.
async function runGrid(ctx: CollectContext, args: Record<string, unknown>, sleep: (ms: number) => Promise<void>): Promise<GridReply | null> {
  let wait = 0
  for (let pass = 0; pass < 2; pass++) {
    if (wait) await sleep(wait)
    const res = await attempt(ctx, 'get_local_rank_grid', args, parseGridReply, 1, pass > 0)
    if (res.ok && isDone(res.value)) return res.value
    if (res.ok && res.value.status !== 'processing') return null
    wait = Math.min((res.ok ? res.value.retryAfterSeconds ?? 60 : 15) * 1000, 90_000)
  }
  return null
}

const gridArgs = (search: string, cid: string, lat: number, lon: number, spacingKm: number): Record<string, unknown> =>
  ({ keyword: search, target: { cid }, center: { latitude: lat, longitude: lon }, gridSize: SIZE, spacingKm })

async function offViewCheck(ctx: CollectContext, grids: LocationGridT[], search: string, spacingKm: number, o: GridOptions): Promise<OffViewTestT | null> {
  const flagged = grids.find(g => g.offViewColumns[SIZE - 1] || g.offViewColumns[0])
  const loc = ctx.locations.find(l => l.id === flagged?.locationId)
  if (!flagged || !loc) return null
  const east = flagged.offViewColumns[SIZE - 1]
  const metres = 700
  // Moving the centre away from the excluded edge brings that edge column nearer the clinic.
  const lon = shiftLongitude(loc.latitude, loc.longitude, east ? -metres : metres)
  const reply = await runGrid(ctx, gridArgs(search, loc.cid, loc.latitude, lon, spacingKm), o.sleep ?? pause)
  if (!reply?.grid) { o.warn?.(`off-view test grid for ${loc.id} did not complete`); return null }
  if (!appearsInColumn(reply.grid, east ? SIZE - 1 : 0)) { o.warn?.(`off-view test for ${loc.id}: the clinic did not appear in the ${east ? 'east' : 'west'} column`); return null }
  const source: Provenance = stamp(ctx, 'get_local_rank_grid', search)
  return { locationId: loc.id, offsetMeters: metres, appearedInColumn: east ? 'east' : 'west', source }
}

async function collectOne(ctx: CollectContext, loc: ResolvedLocation, search: string, spacingKm: number, o: GridOptions): Promise<LocationGridT | null> {
  const reply = await runGrid(ctx, gridArgs(search, loc.cid, loc.latitude, loc.longitude, spacingKm), o.sleep ?? pause)
  const facts = reply?.grid ? analyseGrid(reply.grid, loc.cid) : null
  if (!reply?.grid || !facts) { o.warn?.(`grid for ${loc.id}: no usable result`); return null }
  const failed = reply.grid.filter(p => p.error).length
  if (failed) o.warn?.(`grid for ${loc.id}: ${failed} of 25 points failed and count as not found`)
  return { locationId: loc.id, spacingKm, ...facts, source: stamp(ctx, 'get_local_rank_grid', search) }
}

export async function collectGrids(ctx: CollectContext, o: GridOptions = {}): Promise<GridsT> {
  const search = o.search ?? ctx.treatments.find(t => t.perDoor)?.keyword ?? ctx.treatments[0]?.keyword
  if (!search) return { status: 'unavailable', reason: 'No search term to run the rank grids on.' }
  const spacingKm = o.spacingKm ?? 1
  const grids: LocationGridT[] = []
  for (const loc of ctx.locations) {
    const g = await collectOne(ctx, loc, search, spacingKm, o)
    if (g) grids.push(g)
  }
  if (!grids.length) return { status: 'unavailable', reason: 'No rank grid completed.' }
  const test = o.offViewTest === false ? null : await offViewCheck(ctx, grids, search, spacingKm, o)
  const parsed = Grids.safeParse({ status: 'ok', search, device: 'mobile', grids, offViewTest: test })
  return parsed.success ? parsed.data : { status: 'unavailable', reason: 'Grid results did not fit the report contract.' }
}
