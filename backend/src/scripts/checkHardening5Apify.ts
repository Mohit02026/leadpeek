import { apifyFetchSite, apifyHttpRunner } from '../report/collect/website/apify'
import type { ActorInput, ActorRunResult } from '../report/collect/website/apify'
import { cachedActorRunner } from '../report/run/apifyCache'
import type { CachedCall, CallCache } from '../report/run/callCache'
import { website } from '../report/run/collect'
import type { Env } from '../report/run/collect'
import { Notes } from '../report/run/runner'
import { RunSession } from '../report/run/session'
import type { OpenSeoResult } from '../services/openseo'
import { GLOW, tmp } from './failureKit'

// Usage: npx tsx src/scripts/checkHardening5Apify.ts
// Apify spend and the run's stop signal, with a fake HTTP layer (nothing leaves the machine): once the signal fires no new
// Apify run starts, a run in progress is aborted through Apify's abort endpoint, the pages already read are kept and the
// website section says it is partial, and a failed abort is noted, never thrown.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }

const unhandled: unknown[] = []
process.on('unhandledRejection', e => { unhandled.push(e) })

const RUN = 'run1'
const DS = 'ds1'
const TOKEN = 'secret-token'
const LIMITS = { maxUsd: 1, timeoutMs: 600_000, pauseMs: 0 }
const input = { startUrls: [{ url: 'https://a.test/' }] } as unknown as ActorInput

const page = (path: string): Record<string, unknown> => ({
  url: `https://a.test${path}`,
  html: `<html><head><title>Page ${path}</title></head><body><main>${'word '.repeat(120)}</main></body></html>`,
  text: 'word '.repeat(120),
  crawl: { httpStatusCode: 200, contentType: 'text/html' },
  metadata: { title: `Page ${path}` },
})
const ITEMS = [page('/'), page('/a'), page('/b')]
const run = (status: string, usd = 0.1): unknown => ({ data: { id: RUN, status, defaultDatasetId: DS, usageTotalUsd: usd } })
const tick = (ms = 10): Promise<void> => new Promise(r => setTimeout(r, ms))
const within = <T>(p: Promise<T>, ms: number): Promise<T | 'late'> => Promise.race([p, tick(ms).then((): 'late' => 'late')])

interface Gate { promise: Promise<unknown>; release: (v: unknown) => void }
const gate = (): Gate => { let release: (v: unknown) => void = () => undefined; const promise = new Promise<unknown>(r => { release = r }); return { promise, release } }

interface Script {
  // Held until released: the call that is in progress when the signal fires. Missing: answered at once.
  startGate?: Gate
  pollGate?: Gate
  abortStatus?: number
}

interface Fake { calls: Array<{ tag: string; method: string; url: string; auth: string }>; fetchImpl: typeof fetch }

function fake(s: Script): Fake {
  const calls: Fake['calls'] = []
  const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status })
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const tag = url.includes('/abort') ? 'abort' : url.includes('/datasets/') ? 'dataset' : method === 'POST' ? 'start' : 'poll'
    const auth = String((init?.headers as Record<string, string> | undefined)?.Authorization ?? '')
    calls.push({ tag, method, url, auth })
    if (tag === 'start') { if (s.startGate) await s.startGate.promise; return json(run('RUNNING')) }
    if (tag === 'abort') return s.abortStatus && s.abortStatus >= 400 ? json({ error: 'nope' }, s.abortStatus) : json({ data: { id: RUN, status: 'ABORTING' } })
    if (tag === 'dataset') return json(ITEMS)
    if (s.pollGate) return json(await s.pollGate.promise)
    await tick(5)
    return json(run('RUNNING'))
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}

const count = (f: Fake, tag: string): number => f.calls.filter(c => c.tag === tag).length

async function attempt(what: string, fn: () => Promise<void>): Promise<void> {
  try {
    const done = await within(fn().then((): 'done' => 'done'), 4000)
    if (done === 'late') check(false, `${what} (did not finish in 4 s)`)
  } catch (e) { check(false, `${what} (threw: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)})`) }
}

async function beforeStart(): Promise<void> {
  const f = fake({})
  const ac = new AbortController()
  ac.abort()
  const r = await apifyHttpRunner(TOKEN, LIMITS, f.fetchImpl)(input, { signal: ac.signal })
  check(!r.ok && /stopped/.test(r.ok ? '' : r.reason), 'a run that is stopped before it starts is a failure that says it was stopped')
  check(f.calls.length === 0, 'and no Apify request of any kind was sent')
}

async function duringPoll(): Promise<void> {
  const pollGate = gate()
  const f = fake({ pollGate })
  const ac = new AbortController()
  const p = apifyHttpRunner(TOKEN, LIMITS, f.fetchImpl)(input, { signal: ac.signal })
  await tick(30)
  ac.abort()
  const r = await within(p, 1000)
  pollGate.release(run('SUCCEEDED'))
  check(r !== 'late', 'the runner returns at once when the signal fires, without waiting for the 60 s poll')
  if (r === 'late') return
  check(count(f, 'abort') === 1, 'the run in progress is aborted once')
  const a = f.calls.find(c => c.tag === 'abort')
  check(a?.method === 'POST' && a.url === 'https://api.apify.com/v2/actor-runs/run1/abort', 'the abort is a POST to the actor-runs abort endpoint for that run')
  check(a?.auth === `Bearer ${TOKEN}`, 'the abort carries the same token as the other calls')
  check(r.ok && r.items.length === 3 && /stopped/.test(r.stoppedEarly ?? ''), 'the pages already read are kept, flagged as stopped early')
  const hosted = await apifyFetchSite('https://a.test/', { run: async () => r, maxPages: 60, maxUsd: 1 })
  check(hosted.ok && hosted.crawl.pages.length === 3 && hosted.crawl.stopped?.reason === 'run-stopped', 'the hosted read built from it keeps the pages and records the stop')
}

async function duringStart(): Promise<void> {
  const startGate = gate()
  const f = fake({ startGate })
  const ac = new AbortController()
  const p = apifyHttpRunner(TOKEN, LIMITS, f.fetchImpl)(input, { signal: ac.signal })
  await tick(30)
  ac.abort()
  const r = await within(p, 1000)
  check(r !== 'late', 'a signal that fires while the start call is open returns at once')
  check(r !== 'late' && !r.ok, 'with no pages (the run had not reported one yet) it is a failure')
  startGate.release(null)
  await tick(50)
  check(count(f, 'abort') === 1, 'and the run that the late start answer reveals is aborted, so it does not keep billing')
}

async function abortFails(): Promise<void> {
  const pollGate = gate()
  const f = fake({ pollGate, abortStatus: 500 })
  const ac = new AbortController()
  const before = unhandled.length
  const p = apifyHttpRunner(TOKEN, LIMITS, f.fetchImpl)(input, { signal: ac.signal })
  await tick(30)
  ac.abort()
  const r = await within(p, 1000)
  pollGate.release(run('SUCCEEDED'))
  await tick(20)
  check(r !== 'late' && r.ok && r.items.length === 3, 'a failed abort call still returns the pages already read')
  check(r !== 'late' && r.ok && /abort/i.test(r.stoppedEarly ?? '') && /may still be running/i.test(r.stoppedEarly ?? ''), 'and the reason says the abort failed and the run may still be going')
  check(unhandled.length === before, 'a failed abort is never an unhandled rejection')
}

async function alreadyFinished(): Promise<void> {
  const pollGate = gate()
  const f = fake({ pollGate })
  const ac = new AbortController()
  const p = apifyHttpRunner(TOKEN, LIMITS, f.fetchImpl)(input, { signal: ac.signal })
  await tick(30)
  pollGate.release(run('SUCCEEDED'))
  const r = await p
  ac.abort()
  check(r.ok && r.items.length === 3 && r.stoppedEarly === undefined && count(f, 'abort') === 0, 'a run that finished before the signal is untouched and not aborted')
}

class MemoryCache implements CallCache {
  readonly rows = new Map<string, OpenSeoResult>()
  async get(key: string): Promise<CachedCall | null> { const r = this.rows.get(key); return r ? { result: r, cachedAt: '2026-11-25T10:00:00.000Z' } : null }
  async put(key: string, _tool: string, result: OpenSeoResult): Promise<void> { this.rows.set(key, result) }
}

async function cacheLayer(): Promise<void> {
  const seen: Array<AbortSignal | undefined> = []
  const base = async (_i: ActorInput, ctl?: { signal?: AbortSignal }): Promise<ActorRunResult> => { seen.push(ctl?.signal); return { ok: true, items: ITEMS, usd: 0.5 } }
  const ac = new AbortController()
  const cache = new MemoryCache()
  await cachedActorRunner(base, cache)(input, { signal: ac.signal })
  check(seen[0] === ac.signal, 'the cache layer hands the stop signal on to the runner')
  await tick()
  ac.abort()
  const r = await cachedActorRunner(base, cache)(input, { signal: ac.signal })
  check(r.ok && r.usd === 0 && seen.length === 1, 'a kept answer is still served after the signal fired (it costs nothing)')
  const cut = new MemoryCache()
  await cachedActorRunner(async () => ({ ok: true, items: ITEMS, usd: 0.5, stoppedEarly: 'the run was stopped' }), cut)(input)
  await tick()
  check(cut.rows.size === 0, 'a read cut short by the signal is not kept')
}

function envFor(session: RunSession, apifyRun: Env['o']['apifyRun']): Env {
  const o = { session, runDir: tmp('h5'), apifyRun, openLinks: null } as unknown as Env['o']
  return { config: GLOW, located: { forCity: [], resolved: [], contactUrl: null, locationUrls: {} }, plan: { treatments: [] }, session, o, notes: new Notes() } as unknown as Env
}

async function wiring(): Promise<void> {
  const pollGate = gate()
  const f = fake({ pollGate })
  const ac = new AbortController()
  const session = new RunSession({ runDir: tmp('h5s'), transport: null, projectId: null, maxCalls: 5, signal: ac.signal })
  const p = website(envFor(session, apifyHttpRunner(TOKEN, LIMITS, f.fetchImpl)), null)
  await tick(50)
  ac.abort()
  const section = await within(p, 1500)
  pollGate.release(run('SUCCEEDED'))
  check(section !== 'late', 'the website stage returns at once when the run is stopped')
  if (section === 'late') return
  check(count(f, 'abort') === 1, 'the run signal reaches the Apify run: its crawl is aborted')
  check(section.status === 'ok' && section.sitemap.pagesFetched === 3 && !!section.sitemap.stoppedEarly, 'the website section is built from the partial pages and says it stopped early')
  check(section.status === 'ok' && /time limit/.test(section.sitemap.stoppedEarly?.reason ?? ''), 'and the reason names the time limit')
}

async function main(): Promise<void> {
  await attempt('before start', beforeStart)
  await attempt('during poll', duringPoll)
  await attempt('during start', duringStart)
  await attempt('abort fails', abortFails)
  await attempt('already finished', alreadyFinished)
  await attempt('cache layer', cacheLayer)
  await attempt('wiring', wiring)
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(x => `  - ${x}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
