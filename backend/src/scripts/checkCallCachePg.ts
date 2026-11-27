import { execFile, execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { isDeepStrictEqual, promisify } from 'node:util'
import { Client, Pool } from 'pg'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { MAX_BYTES, PRUNE_EVERY, pgCallCache } from '../services/callCacheStore'
import type { QueryFn } from '../services/callCacheStore'

// Usage: npx tsx src/scripts/checkCallCachePg.ts
// Runs the Postgres call cache against a real throwaway Postgres 16 in Docker (container lp_cache_test_pg), so the SQL itself
// is executed: schema, round trip, upsert, hit counter, TTL, prune, concurrency, size limits, hostile payloads, an outage and a
// recovery, and the run session on top of the real store. The container is always removed at the end.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

const NAME = 'lp_cache_test_pg'
const PORTS = [55432, 55433, 55434]
const dockerRun = promisify(execFile)
const docker = async (...args: string[]): Promise<string> => (await dockerRun('docker', args)).stdout

let port = PORTS[0]
let pool!: Pool
let poolErrors = 0
const url = (): string => `postgres://postgres:test@127.0.0.1:${port}/cache`

function removeContainer(): void {
  try { execFileSync('docker', ['rm', '-f', NAME], { stdio: 'ignore' }) } catch { process.stderr.write('could not remove the test container\n') }
}

async function waitReady(): Promise<void> {
  const deadline = Date.now() + 40_000
  // pg_isready over TCP: the init phase of the image runs a socket-only server that would answer a socket check too early.
  while (Date.now() < deadline) {
    try {
      await docker('exec', NAME, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres')
      const c = new Client({ connectionString: url(), connectionTimeoutMillis: 2000 })
      c.on('error', () => undefined)
      await c.connect()
      await c.query('select 1')
      await c.end()
      return
    } catch { await sleep(500) }
  }
  throw new Error('postgres did not become ready in 40 s')
}

async function startContainer(): Promise<void> {
  await docker('rm', '-f', NAME).catch(() => undefined)
  let last: unknown = null
  for (const p of PORTS) {
    try {
      await docker('run', '-d', '--rm', '--name', NAME, '-e', 'POSTGRES_PASSWORD=test', '-e', 'POSTGRES_DB=cache', '-p', `127.0.0.1:${p}:5432`, 'postgres:16-alpine')
      port = p
      await waitReady()
      return
    } catch (e) { last = e; await docker('rm', '-f', NAME).catch(() => undefined) }
  }
  throw new Error(`could not start the test container: ${last instanceof Error ? last.message : String(last)}`)
}

const mkQuery = (): QueryFn => (text, values) => pool.query(text, values)
const sql = async (text: string, values?: unknown[]): Promise<Array<Record<string, unknown>>> => (await pool.query(text, values)).rows
const reset = async (): Promise<void> => { await pool.query('TRUNCATE seo_call_cache') }
const rowOf = async (key: string): Promise<Record<string, unknown> | undefined> => (await sql('SELECT * FROM seo_call_cache WHERE key = $1', [key]))[0]
const count = async (): Promise<number> => Number((await sql('SELECT count(*) AS n FROM seo_call_cache'))[0].n)
const ageRow = (key: string, interval: string): Promise<unknown> => pool.query(`UPDATE seo_call_cache SET created_at = now() - interval '${interval}' WHERE key = $1`, [key])

async function waitFor(fn: () => Promise<boolean>, ms: number): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) { if (await fn()) return true; await sleep(25) }
  return fn()
}

async function withStderr<T>(fn: () => Promise<T>): Promise<{ value: T; err: string }> {
  const real = process.stderr.write.bind(process.stderr)
  let err = ''
  process.stderr.write = ((chunk: string | Uint8Array): boolean => { err += String(chunk); return true }) as typeof process.stderr.write
  try { return { value: await fn(), err } } finally { process.stderr.write = real }
}
const linesOf = (err: string): string[] => err.split('\n').filter(l => l.length > 0)

async function columns(schema: string): Promise<Array<Record<string, unknown>>> {
  return sql(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns
    WHERE table_schema = $1 AND table_name = 'seo_call_cache' ORDER BY ordinal_position`, [schema])
}
async function indexes(schema: string): Promise<string[]> {
  const rows = await sql("SELECT indexdef FROM pg_indexes WHERE schemaname = $1 AND tablename = 'seo_call_cache' ORDER BY indexname", [schema])
  return rows.map(r => String(r.indexdef).replace(` ON ${schema}.`, ' ON '))
}

async function schemaChecks(): Promise<void> {
  out('\nSchema and migration')
  const noisy = await withStderr(async () => {
    await pgCallCache(mkQuery()).get('warm-up')
    await pgCallCache(mkQuery()).put('keep-me', 'get_keyword_metrics', { text: 'kept', structured: { a: 1 } })
    await pgCallCache(mkQuery()).get('warm-up')
  })
  const cols = await columns('public')
  check(cols.length === 7, `the app creates the table with 7 columns (${cols.map(c => c.column_name).join(', ')})`)
  const idx = await indexes('public')
  check(idx.some(d => d.includes('seo_call_cache_created_at_idx') && d.includes('(created_at)')), 'the created_at index exists')
  check(idx.some(d => d.includes('seo_call_cache_pkey')), 'the primary key on key exists')
  check(linesOf(noisy.err).length === 0 && (await rowOf('keep-me')) !== undefined, 'creating the table three times (three cache objects) is harmless and keeps data')
  const sqlText = fs.readFileSync(path.join(__dirname, '..', 'db', 'init', '13_migration.sql'), 'utf8')
  await pool.query('CREATE SCHEMA mig')
  const client = await pool.connect()
  try { await client.query('SET search_path TO mig'); await client.query(sqlText); await client.query(sqlText) } finally { client.release(true) }
  check(isDeepStrictEqual(await columns('mig'), cols), '13_migration.sql creates the same columns, types, nullability and defaults as the app')
  check(isDeepStrictEqual(await indexes('mig'), idx), '13_migration.sql creates the same indexes as the app')
  await pool.query('DROP SCHEMA mig CASCADE')
  let migErr = ''
  try { await pool.query(sqlText) } catch (e) { migErr = e instanceof Error ? e.message : String(e) }
  check(migErr === '' && (await rowOf('keep-me')) !== undefined, `running 13_migration.sql over the live table is a no-op that keeps rows ${migErr}`)
}

const SAMPLE = {
  text: 'Table\nrow é — 日本語 \u2028 "quotes" \\ back 🚀 end',
  structured: { n: 12345678901, f: 3.14159, z: 0, neg: -7, t: true, off: false, nul: null, s: 'é — 日本語', arr: [1, 'two', null, { deep: [true, null, { x: 'y' }] }], empty: {}, emptyArr: [], q: 'He said "hi"\n\ttab \\ slash' },
}

async function roundTrip(): Promise<void> {
  out('\nRound trip, miss, structured variants')
  const cache = pgCallCache(mkQuery())
  const before = Date.now()
  await cache.put('rt', 'get_keyword_metrics', SAMPLE)
  const hit = await cache.get('rt')
  check(hit !== null && hit.result.text === SAMPLE.text, 'text comes back byte for byte (unicode, quotes, backslash, newline)')
  check(hit !== null && isDeepStrictEqual(hit.result.structured, SAMPLE.structured), 'structured comes back equal (nested, arrays, numbers, booleans, null inside, unicode)')
  const at = hit ? Date.parse(hit.cachedAt) : NaN
  check(hit !== null && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(hit.cachedAt) && Math.abs(at - before) < 60_000, `cachedAt is an ISO date close to now (off by ${Math.round(at - before)} ms)`)
  check(await cache.get('never-stored') === null, 'a get for an unknown key is null')
  await cache.put('undef', 't', { text: 'no structured', structured: undefined })
  await cache.put('nullstruct', 't', { text: 'null structured', structured: null })
  await cache.put('zero', 't', { text: 'zero', structured: 0 })
  const u = await cache.get('undef')
  const n = await cache.get('nullstruct')
  const z = await cache.get('zero')
  check(u !== null && u.result.text === 'no structured' && u.result.structured === undefined, 'structured undefined is stored and read back as undefined')
  check(n !== null && n.result.structured === undefined, 'structured null is read back as undefined')
  check(z !== null && z.result.structured === 0, 'a falsy structured value (0) survives')
  const row = await rowOf('rt')
  check(row !== undefined && row.tool === 'get_keyword_metrics' && Number(row.bytes) === SAMPLE.text.length + JSON.stringify(SAMPLE.structured).length, 'tool and bytes columns are filled')
}

async function upsertAndHits(): Promise<void> {
  out('\nUpsert and hit counter')
  const cache = pgCallCache(mkQuery())
  await cache.put('up', 'tool_a', { text: 'first', structured: { v: 1 } })
  await cache.get('up')
  const hitsBumped = await waitFor(async () => Number((await rowOf('up'))?.hits) === 1, 1000)
  const r1 = await rowOf('up')
  check(hitsBumped && r1?.last_hit_at !== null, 'a get bumps hits to 1 and sets last_hit_at')
  await cache.get('up')
  check(await waitFor(async () => Number((await rowOf('up'))?.hits) === 2, 1000), 'a second get bumps hits to 2')
  await cache.get('missing-key')
  await sleep(100)
  check((await rowOf('missing-key')) === undefined && Number((await rowOf('up'))?.hits) === 2, 'a miss changes nothing')
  await sleep(30)
  await cache.put('up', 'tool_b', { text: 'second', structured: { v: 2 } })
  const r2 = await rowOf('up')
  const got = await cache.get('up')
  check(got !== null && got.result.text === 'second' && isDeepStrictEqual(got.result.structured, { v: 2 }), 'put on an existing key replaces the data')
  check(r1 !== undefined && r2 !== undefined && (r2.created_at as Date).getTime() > (r1.created_at as Date).getTime(), 'upsert moves created_at forward')
  check(r2 !== undefined && Number(r2.hits) === 0 && r2.tool === 'tool_b', 'upsert resets hits to 0 and updates the tool')
  check(await count() > 0 && Number((await sql("SELECT count(*) AS n FROM seo_call_cache WHERE key = 'up'"))[0].n) === 1, 'still exactly one row for the key')
}

async function ttl(): Promise<void> {
  out('\nTTL')
  const saved = process.env.CALL_CACHE_TTL_HOURS
  const cache = pgCallCache(mkQuery())
  await cache.put('ttl', 't', { text: 'ttl', structured: { a: 1 } })
  const hitAfter = async (interval: string): Promise<boolean> => { await ageRow('ttl', interval); return (await cache.get('ttl')) !== null }
  process.env.CALL_CACHE_TTL_HOURS = '1'
  check(!(await hitAfter('2 hours')), 'TTL 1 h: a row 2 hours old is a miss')
  check(await hitAfter('30 minutes'), 'TTL 1 h: a row 30 minutes old is a hit')
  const old = await (async () => { await ageRow('ttl', '30 minutes'); return cache.get('ttl') })()
  const expected = Date.now() - 30 * 60_000
  check(old !== null && Math.abs(Date.parse(old.cachedAt) - expected) < 60_000, 'cachedAt reflects the row age (about 30 minutes ago)')
  process.env.CALL_CACHE_TTL_HOURS = '0.5'
  check(await hitAfter('20 minutes'), 'TTL 0.5 h (fractional): a row 20 minutes old is a hit')
  check(!(await hitAfter('40 minutes')), 'TTL 0.5 h (fractional): a row 40 minutes old is a miss')
  process.env.CALL_CACHE_TTL_HOURS = '2.25'
  check(await hitAfter('2 hours') && !(await hitAfter('2 hours 30 minutes')), 'TTL 2.25 h: 2 h old is a hit, 2 h 30 min old is a miss')
  delete process.env.CALL_CACHE_TTL_HOURS
  check(await hitAfter('71 hours') && !(await hitAfter('73 hours')), 'default TTL (72 h): 71 h old is a hit, 73 h old is a miss')
  if (saved === undefined) delete process.env.CALL_CACHE_TTL_HOURS; else process.env.CALL_CACHE_TTL_HOURS = saved
}

async function prune(): Promise<void> {
  out('\nPrune')
  await reset()
  const insert = (key: string, days: number): Promise<unknown> => pool.query(
    `INSERT INTO seo_call_cache (key, tool, response, bytes, created_at) VALUES ($1, 't', '{"text":"old","structured":null}', 3, now() - interval '${days} days')`, [key])
  await Promise.all([insert('old1', 31), insert('old2', 45), insert('old3', 400), insert('edge29', 29)])
  const cache = pgCallCache(mkQuery())
  for (let i = 1; i < PRUNE_EVERY; i++) await cache.put(`fresh${i}`, 't', { text: 'f', structured: null })
  check(await count() === 4 + PRUNE_EVERY - 1, `no prune before put number ${PRUNE_EVERY} (${await count()} rows)`)
  await cache.put(`fresh${PRUNE_EVERY}`, 't', { text: 'f', structured: null })
  const keys = (await sql('SELECT key FROM seo_call_cache')).map(r => String(r.key))
  check(!keys.some(k => k.startsWith('old')), `put number ${PRUNE_EVERY} deletes the rows older than 30 days`)
  check(keys.includes('edge29') && keys.filter(k => k.startsWith('fresh')).length === PRUNE_EVERY, 'a 29-day-old row and every fresh row stay')
}

async function concurrency(): Promise<void> {
  out('\nConcurrency')
  await reset()
  const cache = pgCallCache(mkQuery())
  const { value, err } = await withStderr(() => Promise.allSettled(Array.from({ length: 30 }, (_, i) => {
    if (i % 3 === 0) return cache.put('same', 't', { text: `v${i}`, structured: { i } })
    if (i % 3 === 1) return cache.get('same')
    return cache.put(`diff${i}`, 't', { text: `d${i}`, structured: { i } })
  })))
  check(value.every(r => r.status === 'fulfilled') && linesOf(err).length === 0, `30 parallel put/get calls on one and on different keys all succeed, no warnings (${linesOf(err).length})`)
  check(await count() === 11, `the table has 1 shared row and 10 distinct rows (${await count()})`)
  const g = await cache.get('same')
  check(g !== null && /^v\d+$/.test(g.result.text), 'the shared key holds one complete value')

  out('\nTwo caches creating the table at the same moment')
  await pool.query('DROP TABLE seo_call_cache')
  const a = pgCallCache(mkQuery())
  const b = pgCallCache(mkQuery())
  const race = await withStderr(() => Promise.allSettled([a.put('ra', 't', { text: 'a', structured: 1 }), b.put('rb', 't', { text: 'b', structured: 2 })]))
  check(race.value.every(r => r.status === 'fulfilled'), `no throw when two cache objects run the first create together (${linesOf(race.err).length} warning lines)`)
  await a.put('ra', 't', { text: 'a', structured: 1 })
  await b.put('rb', 't', { text: 'b', structured: 2 })
  check((await a.get('ra'))?.result.text === 'a' && (await b.get('rb'))?.result.text === 'b', 'both caches work on the next call')
}

async function sizes(): Promise<void> {
  out('\nPayload sizes and hostile content')
  await reset()
  const cache = pgCallCache(mkQuery())
  const big = 'abcdefgh é日本語 '.repeat(400_000).slice(0, 5_000_000)
  const t0 = Date.now()
  await cache.put('big', 't', { text: big, structured: { rows: [1, 2, 3] } })
  const g = await cache.get('big')
  check(g !== null && g.result.text === big && isDeepStrictEqual(g.result.structured, { rows: [1, 2, 3] }), `a 5 MB payload round-trips (${Date.now() - t0} ms)`)
  await cache.put('over', 't', { text: 'x'.repeat(MAX_BYTES + 1), structured: null })
  await cache.put('over2', 't', { text: 'x', structured: 'y'.repeat(MAX_BYTES + 1) })
  check((await rowOf('over')) === undefined && (await rowOf('over2')) === undefined && await cache.get('over') === null, 'a payload over MAX_BYTES (8,000,000) is not stored')
  await cache.put('edge', 't', { text: 'x'.repeat(MAX_BYTES - 4), structured: null })
  check(Number((await rowOf('edge'))?.bytes) === MAX_BYTES, 'a payload of exactly MAX_BYTES is stored')

  const hostile: Array<[string, string, unknown]> = [
    ['NUL in text', 'a\u0000b', { a: 1 }],
    ['NUL in structured', 'ok', { k: 'a\u0000b' }],
    ['lone surrogate in text', 'bad \ud83d end', { a: 1 }],
  ]
  for (const [what, text, structured] of hostile) {
    const key = `secret-key-${what.replace(/ /g, '-')}`
    const r = await withStderr(async () => { await cache.put(key, 't', { text, structured }); return cache.get(key) })
    const lines = linesOf(r.err)
    check(r.value === null && (await rowOf(key)) === undefined, `${what}: put does not throw, nothing stored, get is null`)
    check(lines.length <= 1 && lines.every(l => l.length < 250 && !l.includes(key) && !l.includes('a\u0000b')), `${what}: at most one short stderr line, no key or payload (${lines[0] ?? 'none'})`)
  }
}

async function manyKeys(): Promise<void> {
  out('\nMany different keys')
  await reset()
  const cache = pgCallCache(mkQuery())
  const keys = Array.from({ length: 200 }, (_, i) => `many|${i}|{"q":"é${i}"}`)
  for (let i = 0; i < keys.length; i += 20) await Promise.all(keys.slice(i, i + 20).map(k => cache.put(k, 't', { text: `text ${k}`, structured: { k } })))
  check(await count() === 200, `200 different keys give 200 rows (${await count()})`)
  const got = await Promise.all(keys.map(k => cache.get(k)))
  check(got.every((g, i) => g !== null && g.result.text === `text ${keys[i]}` && isDeepStrictEqual(g.result.structured, { k: keys[i] })), 'every key returns its own data')
}

const tmpDirs: string[] = []
function session(cache: ReturnType<typeof pgCallCache>, transport: Transport): RunSession {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'callcachepg-'))
  tmpDirs.push(dir)
  return new RunSession({ runDir: dir, transport, projectId: 'p1', maxCalls: 10, cache })
}

async function runSession(): Promise<void> {
  out('\nRun session on the real store')
  await reset()
  const cache = pgCallCache(mkQuery())
  const live: string[] = []
  const transport: Transport = async (tool, args) => {
    live.push(tool)
    const structured = tool === 'get_business_profile' ? { profile: { title: 'Acme é', args } } : tool === 'get_keyword_metrics' ? { keywords: [{ keyword: 'a', search_volume: 10 }] } : { tool, args }
    return { text: `answer for ${tool}`, structured }
  }
  const s1 = session(cache, transport)
  const p1 = await s1.callStructured('get_business_profile', { businessName: 'Acme' })
  const k1 = await s1.callStructured('get_keyword_metrics', { keywords: ['a'] })
  await s1.callStructured('list_site_audits', {})
  check(live.length === 3 && s1.spent() === 3, 'run 1 buys three answers')
  check(await waitFor(async () => await count() === 2, 3000), 'run 1 keeps the two data answers in the table')
  check(Number((await sql("SELECT count(*) AS n FROM seo_call_cache WHERE tool = 'list_site_audits'"))[0].n) === 0, 'the audit list is not kept')
  live.length = 0
  const s2 = session(cache, transport)
  const p2 = await s2.callStructured('get_business_profile', { businessName: 'Acme' })
  const k2 = await s2.callStructured('get_keyword_metrics', { keywords: ['a'] })
  check(live.length === 0 && s2.spent() === 0, `run 2 makes zero transport calls and spends 0 (${live.length} calls, spent ${s2.spent()})`)
  check(isDeepStrictEqual(p2, p1) && isDeepStrictEqual(k2, k1), 'run 2 gets the same answers back')
  const kept = s2.calls().filter(c => c.cachedAt)
  check(kept.length === 2 && kept.every(c => c.local === true && !Number.isNaN(Date.parse(String(c.cachedAt)))), 'run 2 logs both as local with a real cachedAt')
}

async function outage(): Promise<void> {
  out('\nOutage and recovery')
  await reset()
  const warm = pgCallCache(mkQuery())
  await warm.put('warm', 't', { text: 'warm', structured: { a: 1 } })
  check((await warm.get('warm'))?.result.text === 'warm', 'the database answers before the outage')
  await docker('stop', '-t', '5', NAME)
  const cold = pgCallCache(mkQuery())
  interface Call { what: string; ms: number; lines: string[]; threw: boolean; value: unknown }
  const timed = async (what: string, fn: () => Promise<unknown>): Promise<Call> => {
    const t0 = Date.now()
    try { const r = await withStderr(fn); return { what, ms: Date.now() - t0, lines: linesOf(r.err), threw: false, value: r.value } } catch { return { what, ms: Date.now() - t0, lines: [], threw: true, value: undefined } }
  }
  const calls: Call[] = []
  for (let round = 0; round < 2; round++) {
    calls.push(await timed('warm.get', () => warm.get('secret-key-xyz')))
    calls.push(await timed('warm.put', () => warm.put('secret-key-xyz', 't', { text: 'secret-body-xyz', structured: { s: 'secret-body-xyz' } })))
    calls.push(await timed('cold.get', () => cold.get('secret-key-xyz')))
    calls.push(await timed('cold.put', () => cold.put('secret-key-xyz', 't', { text: 'secret-body-xyz', structured: null })))
  }
  check(calls.every(c => !c.threw) && calls.filter(c => c.what.endsWith('get')).every(c => c.value === null), 'with the database stopped, get returns null and put resolves, nothing throws')
  check(calls.every(c => c.ms < 10_000), `every call returns within 10 s (slowest ${Math.max(...calls.map(c => c.ms))} ms)`)
  check(calls.every(c => c.lines.length <= 1 && c.lines.every(l => l.length < 250 && !l.includes('secret'))), `at most one short stderr line per call, no key or payload ("${calls[0].lines[0] ?? ''}")`)
  out(`     info: ${poolErrors} idle-connection error events reached the pool listener (the app's db/client has no listener)`)

  await startContainer()
  // Warm cache first: once any cache recreates the table, the stale one would pass for the wrong reason.
  // The first call after the swap meets "relation does not exist" and is lost; it makes the cache create the table again, so the next call works.
  await withStderr(async () => { await warm.put('lost', 't', { text: 'lost', structured: { ok: true } }); return warm.get('lost') })
  const stale = await withStderr(async () => { await warm.put('after2', 't', { text: 'back2', structured: { ok: true } }); return warm.get('after2') })
  check(stale.value?.result.text === 'back2', `a cache that had already created the table recovers after the database is replaced by a fresh one (${linesOf(stale.err)[0] ?? 'no warning'})`)
  await cold.put('after', 't', { text: 'back', structured: { ok: true } })
  check((await cold.get('after'))?.result.text === 'back', 'a cache whose first create failed during the outage recovers on the next call (create is retried)')
}

async function main(): Promise<number> {
  process.on('SIGINT', () => { removeContainer(); process.exit(130) })
  try {
    await startContainer()
    pool = new Pool({ connectionString: url(), max: 10, ssl: false, connectionTimeoutMillis: 3000 })
    pool.on('error', () => { poolErrors++ })
    delete process.env.CALL_CACHE_TTL_HOURS
    await schemaChecks()
    await roundTrip()
    await upsertAndHits()
    await ttl()
    await prune()
    await concurrency()
    await sizes()
    await manyKeys()
    await runSession()
    await outage()
  } catch (e) {
    check(false, `script error: ${e instanceof Error ? e.stack ?? e.message : String(e)}`)
  } finally {
    if (pool) await Promise.race([pool.end(), sleep(3000)]).catch(() => undefined)
    removeContainer()
    for (const d of tmpDirs) fs.rmSync(d, { recursive: true, force: true })
  }
  out(fails.length ? `\nFAIL ${fails.length} check(s): ${fails.join('; ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

if (require.main === module) main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); removeContainer(); process.exit(1) })
