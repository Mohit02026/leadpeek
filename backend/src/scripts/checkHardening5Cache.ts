import { cachedActorRunner, cachedMapsRunner, keptHook } from '../report/run/apifyCache'
import { SHORT_TTL_HOURS, usable, worthKeeping } from '../report/run/callCache'
import type { CachedCall, CallCache } from '../report/run/callCache'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import type { OpenSeoResult } from '../services/openseo'
import type { ActorInput } from '../report/collect/website/apify'
import { tmp } from './failureKit'

// Usage: npx tsx src/scripts/checkHardening5Cache.ts
// Offline: (5) a paid Apify answer's cache write is awaited by the run and a failed or stuck write never throws or hangs it;
// (9) an all-zero backlinks overview (a brand-new site) is kept for one hour, while every other zero-looking answer that
// means "the call failed" is still not kept.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }
const unhandled: unknown[] = []
process.on('unhandledRejection', e => { unhandled.push(e) })

const tick = (ms = 10): Promise<void> => new Promise(r => setTimeout(r, ms))
const res = (structured: unknown): OpenSeoResult => ({ text: '', structured })
const input = { startUrls: [{ url: 'https://a.test/' }] } as unknown as ActorInput

const page = (path: string): Record<string, unknown> => ({
  url: `https://a.test${path}`,
  html: `<html><head><title>Page ${path}</title></head><body><main>${'word '.repeat(120)}</main></body></html>`,
  text: 'word '.repeat(120),
  crawl: { httpStatusCode: 200, contentType: 'text/html' },
  metadata: { title: `Page ${path}` },
})
const ITEMS = [page('/'), page('/a'), page('/b')]

type PutMode = 'ok' | 'slow' | 'fail' | 'hang'
class MemoryCache implements CallCache {
  readonly rows = new Map<string, { result: OpenSeoResult; at: string }>()
  constructor(private readonly mode: PutMode = 'ok', private readonly at: () => string = (): string => new Date().toISOString()) {}
  async get(key: string): Promise<CachedCall | null> { const r = this.rows.get(key); return r ? { result: r.result, cachedAt: r.at } : null }
  async put(key: string, _tool: string, result: OpenSeoResult): Promise<void> {
    if (this.mode === 'fail') throw new Error('db down')
    if (this.mode === 'hang') return new Promise<void>(() => undefined)
    if (this.mode === 'slow') await tick(60)
    this.rows.set(key, { result, at: this.at() })
  }
}

const sessionFor = (cache: CallCache | undefined, transport: Transport | null = null): RunSession =>
  new RunSession({ runDir: tmp('h5c'), transport, projectId: 'p1', maxCalls: 10, ...(cache ? { cache } : {}) })

async function attempt(what: string, fn: () => Promise<void>): Promise<void> {
  try { await fn() } catch (e) { check(false, `${what} (threw: ${(e instanceof Error ? e.message : String(e)).slice(0, 120)})`) }
}

async function apifyWrites(): Promise<void> {
  const cache = new MemoryCache('slow')
  const s = sessionFor(cache)
  await cachedActorRunner(async () => ({ ok: true, items: ITEMS, usd: 0.5 }), cache, keptHook(s))(input)
  check(cache.rows.size === 0, 'setup: the slow write is still pending when the crawl returns')
  await s.flushCache()
  check(cache.rows.size === 1, 'a paid crawl whose cache write is still running is waited for before the run finishes')

  const maps = new MemoryCache('slow')
  const sm = sessionFor(maps)
  await cachedMapsRunner(async () => ({ ok: true, items: [{ title: 'Acme' }] }), maps, keptHook(sm))('acme.test')
  await sm.flushCache()
  check(maps.rows.size === 1, 'a Maps search write is waited for too')

  const bad = new MemoryCache('fail')
  const sb = sessionFor(bad)
  const before = unhandled.length
  await cachedActorRunner(async () => ({ ok: true, items: ITEMS, usd: 0.5 }), bad, keptHook(sb))(input)
  await sb.flushCache()
  await tick(20)
  check(sb.failedWrites() === 1, 'a failed Apify cache write is noted on the session')
  check(unhandled.length === before, 'and is never an unhandled rejection')

  const gbad = new MemoryCache('fail')
  const sg = sessionFor(undefined)
  await cachedActorRunner(async () => ({ ok: true, items: ITEMS, usd: 0.5 }), sg.guard(gbad), keptHook(sg))(input)
  await sg.flushCache()
  check(sg.failedWrites() === 1, 'a failed write through the session-guarded store is counted once')

  const hung = new MemoryCache('hang')
  const sh = sessionFor(hung)
  await cachedActorRunner(async () => ({ ok: true, items: ITEMS, usd: 0.5 }), hung, keptHook(sh))(input)
  const t0 = Date.now()
  await sh.flushCache(80)
  check(Date.now() - t0 < 1000, 'a write that never finishes cannot hold the run past the wait limit')

  const lone = new MemoryCache('ok')
  await cachedActorRunner(async () => ({ ok: true, items: ITEMS, usd: 0.5 }), lone, (): void => undefined)(input)
  await tick(20)
  check(lone.rows.size === 1, 'a plain hook with no session still writes the cache')
}

const overviewOf = (summary: Record<string, unknown>, rows?: unknown): unknown => ({ overview: { overview: { summary } }, ...(rows === undefined ? {} : { referringDomains: { rows } }) })
const ZERO = { rank: 0, backlinks: 0, referringDomains: 0 }
const hoursAgo = (h: number): string => new Date(Date.now() - h * 3_600_000).toISOString()

async function openSeoWrites(): Promise<void> {
  const bad = new MemoryCache('fail')
  const s = sessionFor(bad, async () => ({ text: '', structured: { profile: { title: 'Acme' } } }))
  await s.callStructured('get_business_profile', { cid: '1' })
  await s.flushCache()
  check(s.failedWrites() === 1, 'a failed OpenSEO cache write is noted on the session too')
}

function zeroRules(): void {
  check(worthKeeping('get_backlinks_overview', res(overviewOf(ZERO, []))), 'an all-zero overview with an empty list is kept (a brand-new site)')
  check(worthKeeping('get_backlinks_overview', res(overviewOf(ZERO))), 'an all-zero overview with no list is kept: no domains were counted, so there is nothing missing')
  check(SHORT_TTL_HOURS === 1, 'the short life is one hour')
  const zeroHit = (h: number): CachedCall => ({ result: res(overviewOf(ZERO, [])), cachedAt: hoursAgo(h) })
  check(usable('get_backlinks_overview', zeroHit(0.5)), 'an all-zero answer 30 minutes old is served again')
  check(!usable('get_backlinks_overview', zeroHit(2)), 'an all-zero answer 2 hours old is not served: it is bought again')
  const real = { result: res(overviewOf({ rank: 30, backlinks: 3, referringDomains: 1 }, [{ domain: 'a.com', backlinks: 3 }])), cachedAt: hoursAgo(48) }
  check(usable('get_backlinks_overview', real), 'a real overview keeps its full life (48 hours old is still served)')
  const bin = (summary: Record<string, unknown>, rows?: unknown): boolean => worthKeeping('get_backlinks_overview', res(overviewOf(summary, rows)))
  check(!bin({ rank: null, backlinks: 0, referringDomains: 0 }, []), 'zeros with a rank that cannot be read are not kept')
  check(!bin({ rank: 0, backlinks: 0, referringDomains: 30 }), 'zero links with referring domains counted but no list is not kept')
  check(!bin({ rank: 0, backlinks: 0, referringDomains: 30 }, []), 'zero links with referring domains counted and an empty list is not kept')
  check(!bin({ rank: 0, backlinks: 0, referringDomains: 0 }, [{ domain: 'a.com', backlinks: 1 }]), 'zeros that come with a list of domains contradict themselves and are not kept')
  check(!bin({ rank: 12, backlinks: 0, referringDomains: 0 }, []), 'a rank with no links is not all-zero and is not kept')
  check(!worthKeeping('get_backlinks_overview', res({})), 'an empty answer is not kept')
  check(!worthKeeping('get_backlinks_overview', res({ overview: null })), 'an answer in the wrong shape is not kept')
  check(!worthKeeping('get_backlinks_overview', { text: 'all zero', structured: undefined }), 'an answer with no data is not kept')
  check(!worthKeeping('get_keyword_metrics', res({ keywords: [] })), 'an empty keyword answer is still not kept')
  check(!worthKeeping('get_serp_results', res({ results: [] })), 'an empty SERP answer is still not kept')
  check(!worthKeeping('get_local_serp_results', res({})), 'an empty local SERP answer is still not kept')
  check(!worthKeeping('get_business_profile', res({ profile: null })), 'a profile that came back empty is still not kept')
  const slow = { result: res({ keywords: [{ keyword: 'a', search_volume: 0 }] }), cachedAt: hoursAgo(48) }
  check(usable('get_keyword_metrics', slow), 'other kept answers keep their full life')
}

async function zeroThroughSession(): Promise<void> {
  const calls: string[] = []
  const transport: Transport = async tool => { calls.push(tool); return res(overviewOf(ZERO, [])) }
  let stamp = (): string => new Date().toISOString()
  const cache = new MemoryCache('ok', () => stamp())
  const first = sessionFor(cache, transport)
  await first.callStructured('get_backlinks_overview', { domain: 'new.test' })
  await first.flushCache()
  const second = sessionFor(cache, transport)
  await second.callStructured('get_backlinks_overview', { domain: 'new.test' })
  check(calls.length === 1 && second.spent() === 0, 'a second run within the hour reads the all-zero overview from the cache and buys nothing')
  stamp = (): string => hoursAgo(2)
  cache.rows.clear()
  const old = sessionFor(cache, transport)
  await old.callStructured('get_backlinks_overview', { domain: 'new.test' })
  await old.flushCache()
  const third = sessionFor(cache, transport)
  await third.callStructured('get_backlinks_overview', { domain: 'new.test' })
  check(calls.length === 3, 'an all-zero overview kept two hours ago is bought again')
}

async function main(): Promise<void> {
  await attempt('apify writes', apifyWrites)
  await attempt('openseo writes', openSeoWrites)
  await attempt('zero rules', async () => zeroRules())
  await attempt('zero through session', zeroThroughSession)
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(x => `  - ${x}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
