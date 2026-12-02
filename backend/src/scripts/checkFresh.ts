import { freshable } from '../report/run/callCache'
import type { CallCache, Freshness } from '../report/run/callCache'
import { parseRunConfig } from '../report/run/config'
import { MIN_MATCH, purgeCache } from '../services/callCacheStore'
import type { QueryFn } from '../services/callCacheStore'
import { AnswerBody } from '../services/seoReviewState'
import { EstimateRequest } from '../services/seoRunConfig'

// Usage: npx tsx src/scripts/checkFresh.ts
// The "fetch fresh" switch (stored answers are not read while it is on, but still written), its place in the run config, the review
// answer and the estimate request, and the purge of stored answers (a fake query reads each statement; the SQL itself is run by the
// local server check, not here).

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

async function freshSwitch(): Promise<void> {
  out('\nFetch fresh')
  const reads: string[] = []
  const writes: string[] = []
  const store: CallCache = {
    get: async key => { reads.push(key); return { result: { text: 'stored', structured: {} }, cachedAt: '2026-12-01T00:00:00.000Z' } },
    put: async key => { writes.push(key) },
  }
  const fresh: Freshness = { on: false }
  const cache = freshable(store, fresh)
  check((await cache.get('a'))?.result.text === 'stored' && reads.length === 1, 'switch off: the stored answer is read')
  fresh.on = true
  check(await cache.get('b') === null && reads.length === 1, 'switch on: nothing is read, the store is not asked')
  await cache.put('b', 'get_keyword_metrics', { text: 'new', structured: {} })
  check(writes.join() === 'b', 'switch on: the new answer is still written, so it replaces the old one')
  fresh.on = false
  check((await cache.get('c')) !== null && reads.length === 2, 'switched off again: reads resume')
}

function plumbing(): void {
  out('\nWhere the switch travels')
  check(parseRunConfig({ company: { name: 'A', url: 'https://a.example' }, fresh: true }).fresh === true, 'run config keeps fresh: true')
  check(parseRunConfig({ company: { name: 'A', url: 'https://a.example' } }).fresh === undefined, 'run config: fresh is off when not given')
  check(EstimateRequest.safeParse({ url: 'a.example', fresh: true }).success, 'estimate request accepts fresh')
  check(!EstimateRequest.safeParse({ url: 'a.example', fresh: 'yes' }).success, 'estimate request refuses a fresh that is not true or false')
  const typed = AnswerBody.safeParse({ choice: 'typed', type: 'Med spa', services: [], fresh: true })
  check(typed.success && typed.data.choice === 'typed' && typed.data.fresh === true, 'review answer "typed" carries fresh')
  const google = AnswerBody.safeParse({ choice: 'google', fresh: true })
  check(google.success && google.data.choice === 'google' && google.data.fresh === true, 'review answer "google" carries fresh')
  check(AnswerBody.safeParse({ choice: 'cancel', fresh: true }).success === false, 'review answer "cancel" takes no fresh')
}

function fakeQuery(total: number): { query: QueryFn; log: Array<{ text: string; values: unknown[] }> } {
  const log: Array<{ text: string; values: unknown[] }> = []
  const query: QueryFn = async (text, values = []) => {
    log.push({ text, values })
    if (text.includes('count(*)')) return { rows: [{ n: total }] }
    if (text.includes('SELECT key')) return { rows: Array.from({ length: Math.min(5, total) }, (_, i) => ({ key: `get_keyword_metrics|{"keywords":["laser hair remvoal henderson"],"n":${i}}` })) }
    return { rows: [] }
  }
  return { query, log }
}

async function purge(): Promise<void> {
  out('\nPurge')
  const f = fakeQuery(7)
  const found = await purgeCache('remvoal', false, f.query)
  check(found.count === 7 && found.sample.length === 5 && found.deleted === false, 'a count shows the total and a few examples, and deletes nothing')
  check(!f.log.some(l => l.text.startsWith('DELETE')), 'the count never sends a DELETE')
  const g = fakeQuery(7)
  const gone = await purgeCache('remvoal', true, g.query)
  check(gone.deleted === true && gone.count === 7 && g.log.some(l => l.text.startsWith('DELETE')), 'apply sends the DELETE')
  const wild = fakeQuery(0)
  await purgeCache('100%_a\\b', false, wild.query)
  check(wild.log.filter(l => l.values.length).every(l => l.values[0] === '%100\\%\\_a\\\\b%'), '% _ and \\ typed by the admin match themselves, not everything')
  const none = fakeQuery(0)
  const empty = await purgeCache('nothing here', true, none.query)
  check(empty.count === 0 && empty.deleted === false && !none.log.some(l => l.text.startsWith('DELETE')), 'no match: no DELETE is sent')
  const short = fakeQuery(9)
  let refused = ''
  try { await purgeCache('ab', true, short.query) } catch (e) { refused = e instanceof Error ? e.message : '' }
  check(refused.includes(String(MIN_MATCH)) && short.log.length === 0, `a word under ${MIN_MATCH} characters is refused before any statement runs`)
  let failed = ''
  const broken: QueryFn = async text => { if (text.includes('count(*)')) throw new Error('boom'); return { rows: [] } }
  try { await purgeCache('botox', true, broken) } catch (e) { failed = e instanceof Error ? e.message : '' }
  check(failed === 'boom', 'a database failure reaches the admin instead of being hidden')
}

async function main(): Promise<number> {
  await freshSwitch()
  plumbing()
  await purge()
  out(fails.length ? `\nFAIL (${fails.length})` : '\nPASS')
  return fails.length ? 1 : 0
}

main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
