import pool from '../db/client'
import { cacheTtlHours } from '../report/run/callCache'
import type { CachedCall, CallCache } from '../report/run/callCache'
import type { OpenSeoResult } from './openseo'

// Postgres store behind the OpenSEO call cache. It never throws: any failure is a miss (get) or a no-op (put),
// so a database problem can slow a report down but never fail it.

export type QueryFn = (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }>

export const MAX_BYTES = 8_000_000
export const PRUNE_EVERY = 50

const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS seo_call_cache (
  key TEXT PRIMARY KEY,
  tool TEXT NOT NULL,
  response JSONB NOT NULL,
  bytes INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_hit_at TIMESTAMPTZ,
  hits INT NOT NULL DEFAULT 0
)`
const CREATE_INDEX = 'CREATE INDEX IF NOT EXISTS seo_call_cache_created_at_idx ON seo_call_cache (created_at)'

// float8 * interval, not make_interval(hours => ...): make_interval takes an integer, and the TTL may be fractional.
const GET_SQL = `SELECT response, created_at FROM seo_call_cache
  WHERE key = $1 AND created_at > now() - $2::float8 * interval '1 hour'`
const TOUCH_SQL = 'UPDATE seo_call_cache SET hits = hits + 1, last_hit_at = now() WHERE key = $1'
const PUT_SQL = `INSERT INTO seo_call_cache (key, tool, response, bytes) VALUES ($1, $2, $3::jsonb, $4)
  ON CONFLICT (key) DO UPDATE SET response = EXCLUDED.response, tool = EXCLUDED.tool, bytes = EXCLUDED.bytes, created_at = now(), hits = 0`
const PRUNE_SQL = "DELETE FROM seo_call_cache WHERE created_at < now() - interval '30 days'"

const defaultQuery: QueryFn = (text, values) => pool.query(text, values)

interface State { ready: Promise<void> | null; puts: number }
const states = new WeakMap<QueryFn, State>()

function stateOf(query: QueryFn): State {
  let s = states.get(query)
  if (!s) { s = { ready: null, puts: 0 }; states.set(query, s) }
  return s
}

// The table can vanish after it was created (a restore, a failover to another database): forget that it exists so the next call creates it.
function forgetIfMissing(query: QueryFn, e: unknown): void {
  if ((e as { code?: string } | null)?.code === '42P01') stateOf(query).ready = null
}

// Only the error message, never a key, a response or a connection string.
function warn(e: unknown): void {
  const msg = (e instanceof Error ? e.message : String(e)).split('\n')[0].slice(0, 200)
  process.stderr.write(`call cache: ${msg}\n`)
}

async function createTable(query: QueryFn): Promise<void> {
  await query(CREATE_TABLE)
  await query(CREATE_INDEX)
}

// One create per process, shared by concurrent callers. A failed attempt is forgotten so the next call retries.
async function ensureTable(query: QueryFn): Promise<boolean> {
  const s = stateOf(query)
  const attempt = s.ready ?? createTable(query)
  s.ready = attempt
  try {
    await attempt
    return true
  } catch (e) {
    if (s.ready === attempt) s.ready = null
    warn(e)
    return false
  }
}

async function touch(query: QueryFn, key: string): Promise<void> {
  try { await query(TOUCH_SQL, [key]) } catch (e) { warn(e) }
}

async function readEntry(query: QueryFn, key: string): Promise<CachedCall | null> {
  const { rows } = await query(GET_SQL, [key, cacheTtlHours()])
  const row = rows[0]
  if (!row) return null
  const stored = row.response as { text?: unknown; structured?: unknown } | null
  if (!stored || typeof stored.text !== 'string') return null
  void touch(query, key)
  return {
    result: { text: stored.text, structured: stored.structured ?? undefined },
    cachedAt: new Date(row.created_at as string | Date).toISOString(),
  }
}

async function writeEntry(query: QueryFn, key: string, tool: string, result: OpenSeoResult): Promise<void> {
  const structured = result.structured ?? null
  const json = JSON.stringify(structured)
  const bytes = result.text.length + json.length
  if (bytes > MAX_BYTES) return
  await query(PUT_SQL, [key, tool, JSON.stringify({ text: result.text, structured }), bytes])
}

async function prune(query: QueryFn): Promise<void> {
  try { await query(PRUNE_SQL) } catch (e) { warn(e) }
}

export interface PurgeResult { count: number; sample: string[]; deleted: boolean }

const MATCH_SQL = "FROM seo_call_cache WHERE key ILIKE $1 ESCAPE '\\'"
export const MIN_MATCH = 3

// Removes the stored answers whose request contains `match` (a domain, a business name, a keyword, a city). With apply=false it only counts
// and shows a few, so the admin sees what would go. Unlike get/put this throws: the admin must know when it did not work.
export async function purgeCache(match: string, apply: boolean, query: QueryFn = defaultQuery): Promise<PurgeResult> {
  const text = match.trim()
  if (text.length < MIN_MATCH) throw new Error(`Type at least ${MIN_MATCH} characters`)
  if (!(await ensureTable(query))) throw new Error('The stored answers are not available')
  const pattern = `%${text.replace(/[\\%_]/g, '\\$&')}%`
  const { rows } = await query(`SELECT count(*)::int AS n ${MATCH_SQL}`, [pattern])
  const count = Number(rows[0]?.n ?? 0)
  const sample = (await query(`SELECT key ${MATCH_SQL} ORDER BY created_at DESC LIMIT 5`, [pattern])).rows.map(r => String(r.key).slice(0, 140))
  if (!apply || count === 0) return { count, sample, deleted: false }
  await query(`DELETE ${MATCH_SQL}`, [pattern])
  return { count, sample, deleted: true }
}

export function pgCallCache(query: QueryFn = defaultQuery): CallCache {
  return {
    async get(key) {
      try {
        if (!(await ensureTable(query))) return null
        return await readEntry(query, key)
      } catch (e) {
        forgetIfMissing(query, e)
        warn(e)
        return null
      }
    },
    async put(key, tool, result) {
      try {
        if (!(await ensureTable(query))) return
        await writeEntry(query, key, tool, result)
        const s = stateOf(query)
        s.puts += 1
        if (s.puts % PRUNE_EVERY === 0) await prune(query)
      } catch (e) {
        forgetIfMissing(query, e)
        warn(e)
      }
    },
  }
}
