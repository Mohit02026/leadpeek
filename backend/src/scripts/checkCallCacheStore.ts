import { cacheTtlHours } from '../report/run/callCache'
import { pgCallCache, PRUNE_EVERY } from '../services/callCacheStore'
import type { QueryFn } from '../services/callCacheStore'

// Usage: npx tsx src/scripts/checkCallCacheStore.ts
// Runs the Postgres call cache against an in-memory fake that reads each statement by substring. It checks the
// store's behaviour (create once, round trip, never throws, TTL, prune); the SQL itself is not executed here.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

interface Fake { query: QueryFn; log: Array<{ text: string; values: unknown[] }>; fail: { on: string | null }; rows: Map<string, { response: unknown; created_at: Date }> }

function makeFake(): Fake {
  const log: Fake['log'] = []
  const rows: Fake['rows'] = new Map()
  const fail: Fake['fail'] = { on: null }
  const query: QueryFn = async (text, values = []) => {
    log.push({ text, values })
    if (fail.on && text.includes(fail.on)) throw new Error('boom: connection refused')
    if (text.includes('INSERT')) rows.set(String(values[0]), { response: JSON.parse(String(values[2])), created_at: new Date() })
    if (text.includes('SELECT')) {
      const hit = rows.get(String(values[0]))
      return { rows: hit ? [{ response: hit.response, created_at: hit.created_at }] : [] }
    }
    return { rows: [] }
  }
  return { query, log, fail, rows }
}

const count = (f: Fake, word: string): number => f.log.filter(l => l.text.includes(word)).length

async function withStderr<T>(fn: () => Promise<T>): Promise<{ value: T; err: string }> {
  const real = process.stderr.write.bind(process.stderr)
  let err = ''
  process.stderr.write = ((chunk: string | Uint8Array): boolean => { err += String(chunk); return true }) as typeof process.stderr.write
  try { return { value: await fn(), err } } finally { process.stderr.write = real }
}

async function roundTrip(): Promise<void> {
  out('\nCreate once, round trip, miss, null structured')
  const f = makeFake()
  const cache = pgCallCache(f.query)
  const result = { text: 'a table', structured: { rows: [1, 2], nested: { ok: true } } }
  await cache.put('k1', 'get_keyword_metrics', result)
  const hit = await cache.get('k1')
  check(hit !== null && hit.result.text === result.text && JSON.stringify(hit.result.structured) === JSON.stringify(result.structured), 'put then get returns the same text and structured')
  check(hit !== null && !Number.isNaN(Date.parse(hit.cachedAt)) && hit.cachedAt.endsWith('Z'), 'cachedAt is an ISO timestamp')
  check(await cache.get('nope') === null, 'unknown key is a miss')
  await cache.put('k2', 'get_serp_results', { text: 'only text', structured: null })
  await cache.put('k3', 'get_serp_results', { text: 'no structured', structured: undefined })
  const k2 = await cache.get('k2')
  const k3 = await cache.get('k3')
  check(k2 !== null && k2.result.structured === undefined && k2.result.text === 'only text', 'null structured comes back undefined')
  check(k3 !== null && k3.result.structured === undefined, 'undefined structured comes back undefined')
  for (let i = 0; i < 5; i++) { await cache.put(`m${i}`, 't', { text: 'x', structured: i }); await cache.get(`m${i}`) }
  check(count(f, 'CREATE TABLE') === 1 && count(f, 'CREATE INDEX') === 1, `table and index created once across ${f.log.length} statements`)
  const touches = f.log.filter(l => l.text.startsWith('UPDATE'))
  check(touches.length === 8 && touches.every(t => t.values.length === 1), 'every hit bumps hits once, a miss does not (8 hits)')
  const put = f.log.find(l => l.text.includes('INSERT'))
  check(put !== undefined && put.text.includes('ON CONFLICT (key) DO UPDATE') && put.values[1] === 'get_keyword_metrics', 'put is an upsert and stores the tool name')
  const expectBytes = result.text.length + JSON.stringify(result.structured).length
  check(put !== undefined && put.values[3] === expectBytes, `bytes is text length plus structured JSON length (${expectBytes})`)
  const second = pgCallCache(f.query)
  await second.get('k1')
  check(count(f, 'CREATE TABLE') === 1, 'a second cache on the same query function does not create again')
}

async function failures(): Promise<void> {
  out('\nA failing database never throws')
  const f = makeFake()
  f.fail.on = 'CREATE TABLE'
  const cache = pgCallCache(f.query)
  const { value, err } = await withStderr(async () => {
    const g1 = await cache.get('secret-key-1')
    await cache.put('secret-key-1', 't', { text: 'secret-body', structured: { s: 1 } })
    const g2 = await cache.get('secret-key-1')
    return [g1, g2]
  })
  check(value[0] === null && value[1] === null, 'get returns null when the table cannot be created')
  check(count(f, 'INSERT') === 0 && count(f, 'SELECT') === 0, 'no read or write runs when the create failed')
  check(count(f, 'CREATE TABLE') === 3, `the create is retried on every call (${count(f, 'CREATE TABLE')} attempts for 3 calls)`)
  check(err.includes('boom') && !err.includes('secret'), 'stderr carries the error message only, no key or body')
  f.fail.on = null
  await cache.put('k', 't', { text: 'ok', structured: 1 })
  check(count(f, 'CREATE TABLE') === 4 && (await cache.get('k'))?.result.text === 'ok', 'once the database is back the create succeeds and the cache works')
  check(count(f, 'CREATE TABLE') === 4, 'and the create is not run again')
  f.fail.on = 'SELECT'
  const miss = await withStderr(() => cache.get('k'))
  check(miss.value === null, 'a failing SELECT is a miss')
  f.fail.on = 'INSERT'
  const quiet = await withStderr(() => cache.put('z', 't', { text: 'secret-body', structured: null }).then(() => 'resolved'))
  check(quiet.value === 'resolved' && !quiet.err.includes('secret'), 'a failing INSERT resolves without throwing')
  f.fail.on = 'UPDATE seo_call_cache'
  const touch = await withStderr(() => cache.get('k'))
  check(touch.value !== null, 'a failing hit counter does not turn a hit into a miss')
  const syncThrow: QueryFn = () => { throw new Error('sync boom') }
  const s = await withStderr(async () => ({ g: await pgCallCache(syncThrow).get('a'), p: await pgCallCache(syncThrow).put('a', 't', { text: 'x', structured: 1 }) }))
  check(s.value.g === null && s.value.p === undefined, 'a query function that throws synchronously is handled')
}

async function sizeTtlPrune(): Promise<void> {
  out('\nOversize, TTL, prune')
  const f = makeFake()
  const cache = pgCallCache(f.query)
  await cache.put('big', 't', { text: 'x'.repeat(8_000_001), structured: null })
  await cache.put('big2', 't', { text: 'x', structured: 'y'.repeat(8_000_001) })
  check(count(f, 'INSERT') === 0 && await cache.get('big') === null, 'an oversize result is not stored')
  await cache.put('edge', 't', { text: 'x'.repeat(7_999_996), structured: null })
  check(count(f, 'INSERT') === 1, 'a result at the limit (text + 4 bytes of null = 8,000,000) is stored')
  const saved = process.env.CALL_CACHE_TTL_HOURS
  delete process.env.CALL_CACHE_TTL_HOURS
  await cache.get('edge')
  const ttl = f.log.filter(l => l.text.includes('SELECT')).pop()
  check(ttl !== undefined && ttl.values[1] === cacheTtlHours() && ttl.values[1] === 72, 'the TTL passed to the query is cacheTtlHours() (72 by default)')
  process.env.CALL_CACHE_TTL_HOURS = '12'
  await cache.get('edge')
  const ttl12 = f.log.filter(l => l.text.includes('SELECT')).pop()
  check(ttl12 !== undefined && ttl12.values[1] === 12, 'CALL_CACHE_TTL_HOURS=12 changes the TTL passed to the query')
  if (saved === undefined) delete process.env.CALL_CACHE_TTL_HOURS; else process.env.CALL_CACHE_TTL_HOURS = saved
  const p = makeFake()
  const pc = pgCallCache(p.query)
  for (let i = 1; i < PRUNE_EVERY; i++) await pc.put(`p${i}`, 't', { text: 'x', structured: null })
  check(count(p, 'DELETE') === 0, `no prune in the first ${PRUNE_EVERY - 1} puts`)
  await pc.put('p50', 't', { text: 'x', structured: null })
  const del = p.log.filter(l => l.text.includes('DELETE'))
  check(del.length === 1 && del[0].text.includes("interval '30 days'"), 'the 50th put runs the 30-day prune once')
  for (let i = 0; i < PRUNE_EVERY; i++) await pc.put(`q${i}`, 't', { text: 'x', structured: null })
  check(count(p, 'DELETE') === 2, 'and again on the 100th put')
}

async function main(): Promise<number> {
  await roundTrip()
  await failures()
  await sizeTtlPrune()
  out(fails.length ? `\nFAIL ${fails.length} check(s): ${fails.join('; ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

if (require.main === module) main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
