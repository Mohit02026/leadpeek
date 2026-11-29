import { apifyFetchSite, apifyHttpRunner, ACTOR_PATH } from '../report/collect/website/apify'
import type { ActorInput, ActorRunResult } from '../report/collect/website/apify'
import { cachedActorRunner } from '../report/run/apifyCache'
import type { CachedCall, CallCache } from '../report/run/callCache'
import type { OpenSeoResult } from '../services/openseo'

// Usage: npx tsx src/scripts/checkHardening4Apify.ts
// The hosted read with a fake HTTP layer (a stubbed fetch, nothing leaves the machine): a run that is stopped, timed out,
// aborted or whose poll fails keeps the pages it already read and is never left running; and the call cache keeps only a
// read that ran to the end without a wall.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }

const RUN = 'run1'
const DS = 'ds1'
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

interface Script {
  start: unknown
  // One entry per GET of the run: an object is the answer, 'fail' is a dropped request.
  polls: Array<unknown | 'fail'>
  // One entry per read of the dataset.
  dataset: Array<unknown | 'fail'>
}

interface Fake { calls: string[]; fetchImpl: typeof fetch }

function fake(s: Script): Fake {
  const calls: string[] = []
  const polls = [...s.polls]
  const dataset = [...s.dataset]
  const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200 })
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const tag = url.includes('/abort') ? 'abort' : url.includes('/datasets/') ? 'dataset' : method === 'POST' ? 'start' : 'poll'
    calls.push(tag)
    if (tag === 'start') return json(s.start)
    if (tag === 'abort') return json({ data: { id: RUN, status: 'ABORTING' } })
    const next = tag === 'poll' ? polls.shift() : dataset.shift()
    if (next === undefined || next === 'fail') throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } })
    return json(next)
  }) as unknown as typeof fetch
  return { calls, fetchImpl }
}

const count = (f: Fake, tag: string): number => f.calls.filter(c => c === tag).length

async function go(s: Script, limits = LIMITS): Promise<{ r: ActorRunResult; f: Fake }> {
  const f = fake(s)
  const r = await apifyHttpRunner('token', limits, f.fetchImpl)(input)
  return { r, f }
}

class MemoryCache implements CallCache {
  readonly rows = new Map<string, OpenSeoResult>()
  async get(key: string): Promise<CachedCall | null> { const r = this.rows.get(key); return r ? { result: r, cachedAt: '2026-11-25T10:00:00.000Z' } : null }
  async put(key: string, _tool: string, result: OpenSeoResult): Promise<void> { this.rows.set(key, result) }
}
const tick = (): Promise<void> => new Promise(r => setTimeout(r, 5))

async function runCases(): Promise<void> {
  check(ACTOR_PATH.length > 0, 'the actor path is set')

  const ok = await go({ start: run('RUNNING'), polls: [run('SUCCEEDED')], dataset: [ITEMS] })
  check(ok.r.ok && ok.r.items.length === 3 && ok.r.stoppedEarly === undefined && count(ok.f, 'abort') === 0, 'a run that succeeds returns all its pages, no abort')

  const cost = await go({ start: run('RUNNING'), polls: [run('RUNNING', 2.5)], dataset: [ITEMS] })
  check(cost.r.ok && cost.r.items.length === 3 && /cost cap/.test(cost.r.stoppedEarly ?? ''), 'a run stopped for cost still returns the pages it read, flagged')
  check(count(cost.f, 'abort') === 1 && count(cost.f, 'dataset') === 1, 'the cost-stopped run is aborted once and its dataset read once')

  const late = await go({ start: run('RUNNING'), polls: [run('RUNNING')], dataset: [ITEMS] }, { ...LIMITS, timeoutMs: -1 })
  check(late.r.ok && late.r.items.length === 3 && /time limit/.test(late.r.stoppedEarly ?? '') && count(late.f, 'abort') === 1, 'a run stopped for time keeps its pages and is aborted')

  for (const status of ['TIMED-OUT', 'ABORTED', 'FAILED']) {
    const t = await go({ start: run('RUNNING'), polls: [run(status)], dataset: [ITEMS] })
    check(t.r.ok && t.r.items.length === 3 && (t.r.stoppedEarly ?? '').includes(status), `a run that ended ${status} returns its pages, flagged`)
    check(count(t.f, 'abort') === 0, `a run that ended ${status} is not aborted again`)
  }

  const none = await go({ start: run('RUNNING'), polls: [run('ABORTED')], dataset: [[]] })
  check(!none.r.ok && /ABORTED/.test(none.r.ok ? '' : none.r.reason), 'a stopped run with no pages is a failure with the reason')

  const once = await go({ start: run('RUNNING'), polls: ['fail', run('SUCCEEDED')], dataset: [ITEMS] })
  check(once.r.ok && once.r.stoppedEarly === undefined && count(once.f, 'abort') === 0, 'one failed poll is retried once and the run goes on')

  const twice = await go({ start: run('RUNNING'), polls: ['fail', 'fail'], dataset: [ITEMS] })
  check(count(twice.f, 'abort') === 1, 'two failed polls abort the run so it is not left billing')
  check(twice.r.ok && twice.r.items.length === 3 && /request failed/.test(twice.r.stoppedEarly ?? ''), 'two failed polls still return the pages already read, flagged')

  const ds = await go({ start: run('RUNNING'), polls: [run('SUCCEEDED')], dataset: ['fail', ITEMS] })
  check(ds.r.ok && ds.r.items.length === 3 && count(ds.f, 'dataset') === 2, 'a dropped dataset read is retried, the paid pages are not lost')

  const dsDead = await go({ start: run('RUNNING'), polls: [run('SUCCEEDED')], dataset: ['fail', 'fail'] })
  check(!dsDead.r.ok, 'a dataset that cannot be read at all is a failure, not an empty read')

  const over = await go({ start: run('SUCCEEDED', 1.7), polls: [], dataset: [ITEMS] })
  check(over.r.ok && over.r.items.length === 3 && /cap/.test(over.r.stoppedEarly ?? ''), 'a finished run over the cost cap returns its pages, flagged')
}

async function hostedCases(): Promise<void> {
  const partial = await apifyFetchSite('https://a.test/', { run: async () => ({ ok: true, items: ITEMS, usd: 1.9, stoppedEarly: 'the run passed the 1 USD cost cap and was stopped' }), maxPages: 60, maxUsd: 1 })
  check(partial.ok && partial.crawl.pages.length === 3 && partial.crawl.stopped?.reason === 'run-stopped', 'a stopped hosted read is kept as a read that stopped early, over the cap or not')
  const plain = await apifyFetchSite('https://a.test/', { run: async () => ({ ok: true, items: ITEMS, usd: 1.9 }), maxPages: 60, maxUsd: 1 })
  check(!plain.ok && /cap/.test(plain.ok ? '' : plain.reason), 'a plain result over the cap is still refused')
}

const WALL = [{ url: 'https://a.test/', text: 'Just a moment', html: '<html><head><title>Just a moment...</title></head><body>cf-chl Checking your browser</body></html>', crawl: { httpStatusCode: 403, contentType: 'text/html' }, metadata: { title: 'Just a moment...' } }]

async function cacheCases(): Promise<void> {
  const keep = async (items: unknown[], extra: Partial<Extract<ActorRunResult, { ok: true }>> = {}): Promise<{ rows: number; calls: number }> => {
    const cache = new MemoryCache()
    let calls = 0
    const base = async (): Promise<ActorRunResult> => { calls++; return { ok: true, items, usd: 0.5, ...extra } }
    await cachedActorRunner(base, cache)(input)
    await tick()
    await cachedActorRunner(base, cache)(input)
    return { rows: cache.rows.size, calls }
  }
  const good = await keep(ITEMS)
  check(good.rows === 1 && good.calls === 1, 'a complete read is kept and not bought twice')
  const wall = await keep(WALL)
  check(wall.rows === 0 && wall.calls === 2, 'a bot wall is not kept: it is bought again, not served free for days')
  const rate = await keep([{ ...ITEMS[0], crawl: { httpStatusCode: 429, contentType: 'text/html' } }])
  check(rate.rows === 0, 'a 429 is not kept')
  const cut = await keep(ITEMS, { stoppedEarly: 'the run passed the time limit and was stopped' })
  check(cut.rows === 0, 'a cut-short read is not kept')
  const junk = await keep([null, 7, { url: 5 }])
  check(junk.rows === 0, 'junk items are not kept')

  const old = new MemoryCache()
  old.rows.set(`apify_site_read|${JSON.stringify({ startUrls: [{ url: 'https://a.test/' }] })}`, { text: '', structured: { items: WALL, usd: 0 } })
  let ran = 0
  const r = await cachedActorRunner(async () => { ran++; return { ok: true, items: ITEMS, usd: 0.4 } }, old)(input)
  check(ran === 1 && r.ok && r.usd === 0.4, 'a wall stored by an older version is not served from the cache')
}

async function main(): Promise<void> {
  await runCases()
  await hostedCases()
  await cacheCases()
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(f => `  - ${f}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
