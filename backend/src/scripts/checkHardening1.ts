import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type http2 from 'node:http2'
import * as openseo from '../services/openseo'
import type { OpenSeoResult, OpenSeoSession } from '../services/openseo'
import { CapExceeded, RunSession } from '../report/run/session'
import * as sessionMod from '../report/run/session'
import type { Transport } from '../report/run/session'
import type { CallCache } from '../report/run/callCache'
import pool from '../db/client'
import * as store from '../services/seoRunStore'
import * as guardMod from '../services/seoRunGuard'

// Usage: npx tsx src/scripts/checkHardening1.ts
// Offline checks for the OpenSEO transport (dead session, aborted stream, retry rules), the run session
// (stop signal, pending cache writes, in-flight sharing, free reads past the cap) and the run guard (time limit, heartbeat).
// Nothing here opens a network connection: the HTTP/2 client and the sessions are fakes.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failures = 0
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? `  (${note})` : ''}`) }
const tmp = (name: string): string => fs.mkdtempSync(path.join(os.tmpdir(), `lp-h1-${name}-`))
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))
const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))

// Runs a check body; an exception (a missing export, a thrown error) is a failed check, not a crashed script.
async function attempt(what: string, fn: () => Promise<void>): Promise<void> {
  try { await fn() } catch (e) { check(false, what, `threw: ${msg(e).slice(0, 140)}`) }
}

const HANG = Symbol('hang')
const settles = async <T>(p: Promise<T>, ms = 400): Promise<{ ok: true; value: T } | { ok: false; error: unknown } | typeof HANG> => {
  const timer = new Promise<typeof HANG>(r => setTimeout(() => r(HANG), ms))
  return Promise.race([p.then(value => ({ ok: true as const, value }), error => ({ ok: false as const, error })), timer])
}

// --- fake HTTP/2 client and stream -------------------------------------------------------------------

class FakeStream extends EventEmitter {
  timeoutCb: (() => void) | null = null
  closed = false
  setTimeout(_ms: number, cb: () => void): void { this.timeoutCb = cb }
  close(): void { this.closed = true; queueMicrotask(() => this.emit('close')) }
  end(_body: string): void { /* the request body goes nowhere */ }
}

const fakeClient = (script: (s: FakeStream) => void): { request: (h: http2.OutgoingHttpHeaders) => http2.ClientHttp2Stream } => ({
  request: () => { const s = new FakeStream(); queueMicrotask(() => script(s)); return s as unknown as http2.ClientHttp2Stream },
})

const REPLY = JSON.stringify({ jsonrpc: '2.0', id: 2, result: { content: [{ text: 'hi' }], structuredContent: { a: 1 } } })
const answer = (s: FakeStream, status: number, body = REPLY): void => { s.emit('response', { ':status': status }); s.emit('data', Buffer.from(body)); s.emit('end') }

async function exchangeTests(): Promise<void> {
  out('\nA. one HTTP/2 exchange (finding 2 and 3)')
  process.env.OPENSEO_MCP_URL = 'https://openseo.invalid/mcp'
  process.env.OPENSEO_MCP_TOKEN = 'test-token-not-real'
  const send = (c: ReturnType<typeof fakeClient>, ms = 60_000): Promise<unknown> => (openseo as unknown as { exchange: (...a: unknown[]) => Promise<unknown> }).exchange(c, { ':method': 'POST' }, '{}', ms)

  await attempt('a normal answer resolves', async () => {
    const r = await settles(send(fakeClient(s => answer(s, 200))))
    check(r !== HANG && r.ok, 'a normal 200 answer resolves', r === HANG ? 'hang' : r.ok ? '' : msg(r.error))
  })
  await attempt('stream closed with no answer', async () => {
    const r = await settles(send(fakeClient(s => s.emit('close'))))
    check(r !== HANG && !r.ok, 'a stream that closes before any answer is rejected, not left hanging', r === HANG ? 'hang' : 'resolved')
  })
  await attempt('stream ended with no headers', async () => {
    const r = await settles(send(fakeClient(s => s.emit('end'))))
    check(r !== HANG && !r.ok, 'a stream that ends before the headers is an error, not an empty success', r === HANG ? 'hang' : 'resolved with an empty reply')
  })
  await attempt('timeout', async () => {
    const held: { stream: FakeStream | null } = { stream: null }
    const p = send(fakeClient(s => { held.stream = s }))
    await sleep(20)
    held.stream?.timeoutCb?.()
    const r = await settles(p)
    check(r !== HANG && !r.ok && held.stream?.closed === true, 'the request timeout rejects and closes the stream', r === HANG ? 'hang' : 'resolved')
  })
  await attempt('closed session', async () => {
    const dead = { request: (): never => { throw new Error('New streams cannot be created after receiving a GOAWAY') } }
    const r = await settles(send(dead as unknown as ReturnType<typeof fakeClient>))
    const e = r !== HANG && !r.ok ? r.error as { reconnect?: boolean; safe?: boolean } : null
    check(e !== null && e instanceof openseo.OpenSeoError && e.reconnect === true && e.safe === true, 'a dead session (GOAWAY) is a reconnectable error that was never sent', e ? msg(e) : 'not rejected')
  })
  for (const [status, reconnect, safe] of [[404, true, true], [429, false, true], [502, false, true], [504, false, false], [401, false, false]] as const) {
    await attempt(`status ${status}`, async () => {
      const r = await settles(send(fakeClient(s => answer(s, status, ''))))
      const e = r !== HANG && !r.ok ? r.error as { reconnect?: boolean; safe?: boolean; status?: number } : null
      check(e !== null && /\((\d+)\)/.exec(msg(e))?.[1] === String(status) && e.reconnect === reconnect && e.safe === safe, `status ${status}: reconnect ${reconnect}, safe to re-send ${safe}`, e ? `reconnect ${e.reconnect}, safe ${e.safe}` : 'not rejected')
    })
  }
}

// --- resilient transport -----------------------------------------------------------------------------

type Open = (tool: string, args: Record<string, unknown>) => Promise<OpenSeoResult>
const okResult = (tool: string): OpenSeoResult => ({ text: tool, structured: { tool } })
const TErr = (m: string, reconnect: boolean, safe: boolean): Error => new (openseo as unknown as { OpenSeoTransportError: new (m: string, r: boolean, s: boolean) => Error }).OpenSeoTransportError(m, reconnect, safe)

interface FakeSession extends OpenSeoSession { sent: string[]; closed: boolean }
function fakeSession(handler: Open): FakeSession {
  const s: FakeSession = {
    sent: [], closed: false,
    call: async (t, a) => (await handler(t, a)).text,
    callStructured: async (t, a) => { s.sent.push(t); return handler(t, a) },
    close: () => { s.closed = true },
  }
  return s
}

async function resilientTests(): Promise<void> {
  out('\nB. retry and reconnect rules (finding 2)')
  const open = (openseo as unknown as { resilientOpen: (o: () => Promise<OpenSeoSession>, x: { sleep: (ms: number) => Promise<void> }) => Promise<{ call: Open; close: () => void }> }).resilientOpen
  const sleeps: number[] = []
  const fastSleep = async (ms: number): Promise<void> => { sleeps.push(ms) }

  await attempt('dead session on a paid read', async () => {
    const sessions: FakeSession[] = []
    const dead = fakeSession(async () => { throw TErr('stream refused', true, true) })
    const live = fakeSession(async t => okResult(t))
    const factory = async (): Promise<OpenSeoSession> => { const s = sessions.length === 0 ? dead : live; sessions.push(s); return s }
    const t = await open(factory, { sleep: fastSleep })
    const r = await t.call('get_serp_results', { q: 1 })
    check(r.text === 'get_serp_results' && sessions.length === 2 && dead.closed && dead.sent.length === 1 && live.sent.length === 1, 'a dead session is replaced and a call that never reached the server is sent once more', `sessions ${sessions.length}`)
  })
  await attempt('run_site_audit', async () => {
    let opened = 0
    const bad = fakeSession(async () => { throw TErr('stream refused', true, true) })
    const t = await open(async () => { opened++; return bad }, { sleep: fastSleep })
    const r = await settles(t.call('run_site_audit', { url: 'x' }))
    check(r !== HANG && !r.ok && bad.sent.length === 1, 'run_site_audit is never sent twice', `sent ${bad.sent.length}`)
  })
  await attempt('ambiguous failure', async () => {
    const paid = fakeSession(async () => { throw TErr('OpenSEO request failed (504)', false, false) })
    const t1 = await open(async () => paid, { sleep: fastSleep })
    await settles(t1.call('get_serp_results', {}))
    const free = fakeSession(async () => { throw TErr('OpenSEO request failed (504)', false, false) })
    const t2 = await open(async () => free, { sleep: fastSleep })
    await settles(t2.call('get_audit_status', { auditId: 'a' }))
    check(paid.sent.length === 1, 'a paid read that may have been processed (504) is not re-sent', `sent ${paid.sent.length}`)
    check(free.sent.length === 2, 'a free status read is re-sent once after the same failure', `sent ${free.sent.length}`)
  })
  await attempt('tool-level error', async () => {
    const s = fakeSession(async () => { throw new openseo.OpenSeoError('Internal SE Server Error') })
    const t = await open(async () => s, { sleep: fastSleep })
    await settles(t.call('get_audit_status', {}))
    check(s.sent.length === 1 && !s.closed, 'a tool-level error reply is not retried and does not reconnect', `sent ${s.sent.length}`)
  })
  await attempt('concurrent failures', async () => {
    let opened = 0
    const dead = fakeSession(async () => { throw TErr('closed', true, true) })
    const live = fakeSession(async t => okResult(t))
    const t = await open(async () => (opened++ === 0 ? dead : live), { sleep: fastSleep })
    const all = await Promise.all([t.call('get_audit_status', { n: 1 }), t.call('get_audit_status', { n: 2 }), t.call('get_audit_status', { n: 3 })])
    check(all.every(r => r.text === 'get_audit_status') && opened === 2, 'three calls that hit one dead session share one reconnect', `opened ${opened}`)
  })
  await attempt('second failure', async () => {
    const s = fakeSession(async () => { throw TErr('closed', true, true) })
    const t = await open(async () => s, { sleep: fastSleep })
    const r = await settles(t.call('get_serp_results', {}))
    check(r !== HANG && !r.ok && s.sent.length === 2, 'a second failure is reported, not retried again', `sent ${s.sent.length}`)
  })
}

// --- run session -------------------------------------------------------------------------------------

async function sessionTests(): Promise<void> {
  out('\nC. run session (findings 1, 4, 7, 8)')
  const echo: Transport = async (tool, args) => ({ text: tool, structured: { tool, args } })

  await attempt('stop signal', async () => {
    const ctl = new AbortController()
    let sent = 0
    const s = new RunSession({ runDir: tmp('stop'), transport: async (t, a) => { sent++; return echo(t, a) }, projectId: 'p', maxCalls: 20, signal: ctl.signal } as ConstructorParameters<typeof RunSession>[0])
    await s.callStructured('get_keyword_metrics', { keywords: ['a'] })
    ctl.abort()
    const r = await settles(s.callStructured('get_serp_results', { queries: [{ keyword: 'k', locationName: 'Houston,Texas,United States' }] }))
    const again = await settles(s.callStructured('get_keyword_metrics', { keywords: ['a'] }))
    check(r !== HANG && !r.ok && /stopped/i.test(msg(r.error)) && sent === 1 && s.spent() === 1, 'after the stop signal no new call is sent or counted, and the error says the run was stopped', r === HANG ? 'hang' : r.ok ? 'call went out' : `${msg(r.error)}; sent ${sent}`)
    check(again !== HANG && again.ok, 'an answer already in memory is still served after the stop signal')
  })
  await attempt('stop signal reaches queued calls', async () => {
    const ctl = new AbortController()
    let sent = 0
    const slow: Transport = async (t, a) => { sent++; await sleep(40); return echo(t, a) }
    const s = new RunSession({ runDir: tmp('queue'), transport: slow, projectId: 'p', maxCalls: 30, maxConcurrent: 1, signal: ctl.signal } as ConstructorParameters<typeof RunSession>[0])
    const calls = [1, 2, 3, 4].map(i => settles(s.callStructured('get_keyword_metrics', { keywords: [`k${i}`] }), 2000))
    await sleep(10)
    ctl.abort()
    await Promise.all(calls)
    check(sent === 1 && s.spent() === 1, 'calls waiting for a free slot when the run is stopped are not sent or counted', `sent ${sent}, spent ${s.spent()}`)
  })

  await attempt('pending cache writes', async () => {
    // A shape the cache accepts for keeping (get_keyword_metrics with one row); other tools' rules belong to callCache.ts.
    const rows: Transport = async t => ({ text: t, structured: { keywords: [{ keyword: 'a' }] } })
    let stored = false
    const cache: CallCache = { get: async () => null, put: async () => { await sleep(60); stored = true } }
    const s = new RunSession({ runDir: tmp('cache'), transport: rows, projectId: 'p', maxCalls: 20, cache })
    await s.callStructured('get_keyword_metrics', { keywords: ['a'] })
    await (s as unknown as { flushCache: () => Promise<void> }).flushCache()
    check(stored, 'flushCache waits for the cache writes still in flight')
    const hung: CallCache = { get: async () => null, put: () => new Promise<void>(() => undefined) }
    const s2 = new RunSession({ runDir: tmp('cache2'), transport: rows, projectId: 'p', maxCalls: 20, cache: hung })
    await s2.callStructured('get_keyword_metrics', { keywords: ['a'] })
    const t0 = Date.now()
    await (s2 as unknown as { flushCache: (ms: number) => Promise<void> }).flushCache(150)
    check(Date.now() - t0 < 1500, 'flushCache gives up on a stuck store after its bound', `${Date.now() - t0} ms`)
  })

  await attempt('in-flight sharing', async () => {
    let sent = 0
    const slow: Transport = async (t, a) => { sent++; await sleep(30); return echo(t, a) }
    const s = new RunSession({ runDir: tmp('flight'), transport: slow, projectId: 'p', maxCalls: 20 })
    const [a, b] = await Promise.all([s.callStructured('get_serp_results', { q: 'x' }), s.callStructured('get_serp_results', { q: 'x' })])
    check(sent === 1 && s.spent() === 1 && a === b, 'two identical calls in flight at once are one call, bought once', `sent ${sent}`)
    await Promise.all([s.callStructured('get_serp_results', { q: 'y' }), s.callStructured('get_serp_results', { q: 'z' })])
    check(sent === 3, 'different arguments are still separate calls', `sent ${sent}`)
  })
  await attempt('failed call is re-sent by a later caller', async () => {
    let sent = 0
    const flaky: Transport = async (t, a) => { sent++; await sleep(10); if (sent === 1) throw new Error('provider down'); return echo(t, a) }
    const s = new RunSession({ runDir: tmp('flaky'), transport: flaky, projectId: 'p', maxCalls: 20 })
    const first = await settles(s.callStructured('get_serp_results', { q: 'x' }))
    const retry = await settles(s.callStructured('get_serp_results', { q: 'x' }))
    check(first !== HANG && !first.ok && retry !== HANG && retry.ok && sent === 2, 'a stage that retries after a failure still reaches the provider again', `sent ${sent}`)
    let shared = 0
    const bothFail: Transport = async () => { shared++; await sleep(20); throw new Error('provider down') }
    const s2 = new RunSession({ runDir: tmp('both'), transport: bothFail, projectId: 'p', maxCalls: 20 })
    const rs = await Promise.all([settles(s2.callStructured('get_serp_results', { q: 'x' })), settles(s2.callStructured('get_serp_results', { q: 'x' }))])
    check(shared === 1 && rs.every(r => r !== HANG && !r.ok), 'two simultaneous callers of one failing call share its failure', `sent ${shared}`)
  })

  await attempt('free reads past the cap', async () => {
    const s = new RunSession({ runDir: tmp('free'), transport: echo, projectId: 'p', maxCalls: 3 })
    for (let i = 0; i < 2; i++) await s.callStructured('get_keyword_metrics', { keywords: [`k${i}`] })
    await s.withPaidAudit(true, () => s.callStructured('run_site_audit', { url: 'https://a.example/' }))
    let polled = 0
    let err = ''
    try { for (let i = 0; i < 8; i++) { await s.callFresh('get_audit_status', { auditId: 'a' }); polled++ } } catch (e) { err = msg(e) }
    check(polled === 8, 'after a paid audit was started, its free reads still run when the paid calls have used the cap up', `${polled} polls, ${err}`)
    let paidStopped = false
    try { await s.callStructured('get_serp_results', { q: 'x' }) } catch (e) { paidStopped = e instanceof CapExceeded }
    check(paidStopped, 'a paid call past the cap is still refused')
    const none = new RunSession({ runDir: tmp('free0'), transport: echo, projectId: 'p', maxCalls: 1 })
    await none.callStructured('get_keyword_metrics', { keywords: ['a'] })
    let refused = false
    try { await none.callFresh('get_audit_status', { auditId: 'a' }) } catch (e) { refused = e instanceof CapExceeded }
    check(refused, 'with no audit started by this run, the cap is hard for every call')
    const t = new RunSession({ runDir: tmp('free2'), transport: echo, projectId: 'p', maxCalls: 2 })
    await t.callStructured('get_keyword_metrics', { keywords: ['a'] })
    await t.withPaidAudit(true, () => t.callStructured('run_site_audit', { url: 'https://a.example/' }))
    let n = 0
    let capped = false
    try { for (; n < 500; n++) await t.callFresh('get_audit_status', { auditId: 'a' }) } catch (e) { capped = e instanceof CapExceeded }
    check(capped && n < 200, 'audit reads past the cap have their own ceiling, so a loop cannot run forever', `${n} polls`)
    void sessionMod
  })
}

// --- run guard and store -----------------------------------------------------------------------------

async function guardTests(): Promise<void> {
  out('\nD. time limit, heartbeat and stale-run rule (findings 1 and 6)')
  const g = guardMod as unknown as {
    guardRun: (work: Promise<void>, abort: AbortController, gaveUp: () => Promise<void>, o: { limitMs: number; graceMs: number }) => Promise<void>
    startHeartbeat: (beat: () => void, everyMs: number) => () => void
  }
  await attempt('run that finishes in time', async () => {
    const ctl = new AbortController()
    let gaveUp = 0
    await g.guardRun(sleep(10), ctl, async () => { gaveUp++ }, { limitMs: 200, graceMs: 100 })
    check(!ctl.signal.aborted && gaveUp === 0, 'a run that ends inside the limit is left alone')
  })
  await attempt('run that overruns but stops', async () => {
    const ctl = new AbortController()
    let gaveUp = 0
    const work = new Promise<void>(res => ctl.signal.addEventListener('abort', () => setTimeout(res, 20)))
    await g.guardRun(work, ctl, async () => { gaveUp++ }, { limitMs: 50, graceMs: 300 })
    check(ctl.signal.aborted && gaveUp === 0, 'at the limit the run is told to stop, and given time to write its own ending')
  })
  await attempt('run that never stops', async () => {
    const ctl = new AbortController()
    let gaveUp = 0
    const t0 = Date.now()
    await g.guardRun(new Promise<void>(() => undefined), ctl, async () => { gaveUp++ }, { limitMs: 40, graceMs: 80 })
    check(ctl.signal.aborted && gaveUp === 1 && Date.now() - t0 < 1000, 'a run that ignores the stop signal is written off after the grace period', `${Date.now() - t0} ms`)
  })
  await attempt('heartbeat', async () => {
    let beats = 0
    const stop = g.startHeartbeat(() => { beats++ }, 15)
    await sleep(80)
    stop()
    const seen = beats
    await sleep(60)
    check(seen >= 3 && beats === seen, 'the heartbeat fires while a run works and stops when told', `${seen} beats, ${beats - seen} after stop`)
  })

  await attempt('stale rule', async () => {
    const calls: Array<{ sql: string; values: unknown[] }> = []
    const real = pool.query
    ;(pool as { query: unknown }).query = async (sql: string, values: unknown[] = []) => { calls.push({ sql, values }); return { rows: [], rowCount: 0 } }
    try {
      await (store.failStaleRuns as (except?: string[]) => Promise<void>)(['run-1', 'run-2'])
      await (store as unknown as { touchRun: (id: string) => Promise<void> }).touchRun('run-1')
    } finally { (pool as { query: unknown }).query = real }
    const stale = calls[0]
    check(!!stale && stale.values.some(v => Array.isArray(v) && v.includes('run-1') && v.includes('run-2')) && /ANY|<>/i.test(stale.sql), 'the stale-run sweep skips runs this process is still working on', stale ? stale.sql.replace(/\s+/g, ' ').slice(0, 90) : 'no query')
    const beat = calls[1]
    check(!!beat && /progress_at\s*=\s*now\(\)/i.test(beat.sql) && /status\s*=\s*'running'/i.test(beat.sql) && beat.values[0] === 'run-1', 'a heartbeat only moves progress_at of a run that is still running', beat ? beat.sql.replace(/\s+/g, ' ').slice(0, 90) : 'no query')
  })
}

async function main(): Promise<number> {
  await exchangeTests()
  await resilientTests()
  await sessionTests()
  await guardTests()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
