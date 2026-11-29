import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { guarded, usable } from '../report/run/callCache'
import type { CachedCall, CallCache } from '../report/run/callCache'
import { plainReason } from '../report/collect/reason'
import { ZodError, z } from 'zod'
import { cachedActorRunner, cachedMapsRunner, keptHook } from '../report/run/apifyCache'
import type { ActorRunner } from '../report/collect/website/apify'
import type { MapsRunner } from '../report/run/mapsLookup'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import type { OpenSeoResult } from '../services/openseo'

// Usage: npx tsx src/scripts/checkCallCache.ts
// The run session with a call cache: a kept answer is not bought, not counted and is marked in the call log;
// only the data tools are kept; a failed call and a broken store never fail a run.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }

class MemoryCache implements CallCache {
  readonly rows = new Map<string, { tool: string; result: OpenSeoResult; at: string }>()
  async get(key: string): Promise<CachedCall | null> {
    const r = this.rows.get(key)
    return r ? { result: r.result, cachedAt: r.at } : null
  }
  async put(key: string, tool: string, result: OpenSeoResult): Promise<void> { this.rows.set(key, { tool, result, at: '2026-11-25T10:00:00.000Z' }) }
}

const grid25 = Array.from({ length: 25 }, (_, i) => ({ row: Math.floor(i / 5), col: i % 5, rank: null }))
const BAD: Record<string, unknown> = {
  get_business_profile: { profile: null },
  get_keyword_metrics: { keywords: [] },
  get_serp_results: { results: [{ keyword: 'a', ok: true }, { keyword: 'b', ok: false, error: 'partial' }] },
  get_local_rank_grid: { status: 'processing', grid: grid25.slice(0, 3) },
  explore_prompt: { results: [{ status: 'success' }, { status: 'error' }] },
  get_local_serp_results: {},
  get_backlinks_overview: {},
}
const GOOD: Record<string, unknown> = {
  get_business_profile: { profile: { title: 'Acme' } },
  get_keyword_metrics: { keywords: [{ keyword: 'a', search_volume: 5 }] },
  get_serp_results: { results: [{ keyword: 'a', ok: true, items: [] }] },
  get_local_rank_grid: { status: 'completed', grid: grid25 },
  explore_prompt: { results: [{ status: 'success', text: 'Acme is a good choice.' }, { status: 'success', text: 'Try Acme.' }] },
  get_local_serp_results: { results: [{ rank: 1 }] },
  get_backlinks_overview: { overview: { overview: { summary: { rank: 30, backlinks: 3, referringDomains: 2 } } }, referringDomains: { rows: [{ domain: 'a.com', backlinks: 2 }] } },
}

const broken: CallCache = { get: () => Promise.reject(new Error('db down')), put: () => Promise.reject(new Error('db down')) }

function session(cache: CallCache | undefined, transport: Transport, maxCalls = 10): RunSession {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'callcache-'))
  return new RunSession({ runDir: dir, transport, projectId: 'p1', maxCalls, ...(cache ? { cache } : {}) })
}

const counter = (): { transport: Transport; calls: string[] } => {
  const calls: string[] = []
  const transport: Transport = async (tool, args) => {
    calls.push(tool)
    const structured = tool === 'get_business_profile' ? { profile: { title: 'Acme', args } } : tool === 'get_keyword_metrics' ? { keywords: [{ keyword: 'a', search_volume: 10 }] } : { tool, args }
    return { text: `answer for ${tool}`, structured }
  }
  return { transport, calls }
}

async function main(): Promise<void> {
  const cache = new MemoryCache()
  const a = counter()
  const s1 = session(cache, a.transport)
  const r1 = await s1.callStructured('get_business_profile', { businessName: 'Acme' })
  await s1.callStructured('get_keyword_metrics', { keywords: ['a'] })
  await s1.callStructured('list_site_audits', {})
  await new Promise(r => setTimeout(r, 5))
  check(a.calls.length === 3 && s1.spent() === 3, 'first run: three live calls, all counted')
  check(cache.rows.size === 2 && !cache.rows.has('list_site_audits|{}'), 'only the two data answers were kept; the audit list was not')

  const b = counter()
  const s2 = session(cache, b.transport)
  const r2 = await s2.callStructured('get_business_profile', { businessName: 'Acme' })
  await s2.callStructured('get_keyword_metrics', { keywords: ['a'] })
  await s2.callStructured('list_site_audits', {})
  check(JSON.stringify(r2) === JSON.stringify(r1), 'second run: the kept answer is the same as the bought one')
  check(b.calls.join() === 'list_site_audits', 'second run: only the audit list went live')
  check(s2.spent() === 1, `second run: kept answers are not counted (spent ${s2.spent()})`)
  const logged = s2.calls().filter(c => c.cachedAt)
  check(logged.length === 2 && logged.every(c => c.local === true && c.cachedAt === '2026-11-25T10:00:00.000Z'), 'kept answers are in the call log as local, with the time they were fetched')
  check(s2.countsByTool().get_business_profile === undefined, 'kept answers do not show in the per-tool counts')

  const c = counter()
  const s3 = session(cache, c.transport)
  await s3.callFresh('get_business_profile', { businessName: 'Acme' })
  check(c.calls.length === 1, 'callFresh skips the cache')

  const d = counter()
  const s4 = session(cache, d.transport, 1)
  await s4.callStructured('get_business_profile', { businessName: 'Acme' })
  await s4.callStructured('get_keyword_metrics', { keywords: ['a'] })
  check(d.calls.length === 0, 'with a cap of 1, kept answers still pass (they cost nothing)')

  const failing: Transport = async () => { throw new Error('provider 500') }
  const cache2 = new MemoryCache()
  await session(cache2, failing).callStructured('get_business_profile', { businessName: 'X' }).catch(() => undefined)
  check(cache2.rows.size === 0, 'a failed call is not kept')

  const e = counter()
  const s5 = session(broken, e.transport)
  const r5 = await s5.callStructured('get_business_profile', { businessName: 'Acme' })
  check(r5.text.length > 0 && e.calls.length === 1, 'a broken store is a miss: the call goes live and the run goes on')

  const f = counter()
  const s6 = session(undefined, f.transport)
  await s6.callStructured('get_business_profile', { businessName: 'Acme' })
  check(f.calls.length === 1 && s6.calls().every(x => !x.cachedAt), 'no cache given: nothing changes')

  // The paid Apify reads go through the same cache.
  const apifyCache = new MemoryCache()
  let site = 0
  const baseSite: ActorRunner = async () => { site++; return { ok: true, items: [{ url: 'https://a.test/' }], usd: 0.04 } }
  const kept: string[] = []
  const s7 = session(undefined, counter().transport)
  const input = { startUrls: [{ url: 'https://a.test/' }], maxCrawlPages: 1 } as unknown as Parameters<ActorRunner>[0]
  const first = await cachedActorRunner(baseSite, apifyCache, (t) => kept.push(t))(input)
  await new Promise(r => setTimeout(r, 5))
  const again = await cachedActorRunner(baseSite, apifyCache, keptHook(s7))(input)
  check(site === 1 && first.ok && again.ok && again.usd === 0 && again.items.length === 1, 'site read: the second read is kept, not run again, and costs nothing')
  check(s7.calls().length === 1 && s7.calls()[0].cachedAt !== undefined && s7.calls()[0].local === true && s7.spent() === 0, 'a kept site read is in the call log as local with its fetch time, not counted')
  const failSite: ActorRunner = async () => ({ ok: false, reason: 'blocked' })
  const apifyCache2 = new MemoryCache()
  await cachedActorRunner(failSite, apifyCache2)(input)
  check(apifyCache2.rows.size === 0, 'a failed site read is not kept')
  check(cachedActorRunner(baseSite, undefined) === baseSite, 'no cache: the runner is returned as it was')

  let maps = 0
  const baseMaps: MapsRunner = async () => { maps++; return { ok: true, items: [{ title: 'Acme' }] } }
  const mapsCache = new MemoryCache()
  await cachedMapsRunner(baseMaps, mapsCache)('acme.test')
  await new Promise(r => setTimeout(r, 5))
  const m2 = await cachedMapsRunner(baseMaps, mapsCache, (t) => kept.push(t))('acme.test')
  await cachedMapsRunner(baseMaps, mapsCache)('other.test')
  check(maps === 2 && m2.ok && m2.items.length === 1, 'maps search: the repeat is kept; a different query runs')
  const brokenMaps = await cachedMapsRunner(baseMaps, broken)('acme.test')
  check(brokenMaps.ok && maps === 3, 'a broken store is a miss for the maps search too')

  // Only complete, usable answers are kept: asking again may do better, and a kept empty answer would make a retry useless.
  const quality = new MemoryCache()
  const q = session(quality, async (tool) => ({ text: '', structured: BAD[tool] }))
  for (const tool of Object.keys(BAD)) await q.callStructured(tool, { n: 1 }).catch(() => undefined)
  await new Promise(r => setTimeout(r, 5))
  check(quality.rows.size === 0, `no unfinished, empty or partly failed answer is kept (${[...quality.rows.values()].map(r => r.tool).join(', ')})`)
  const good = new MemoryCache()
  const g = session(good, async (tool) => ({ text: '', structured: GOOD[tool] }))
  for (const tool of Object.keys(GOOD)) await g.callStructured(tool, { n: 1 })
  await new Promise(r => setTimeout(r, 5))
  check(good.rows.size === Object.keys(GOOD).length, `a complete answer is kept for every cached tool (${good.rows.size} of ${Object.keys(GOOD).length})`)
  const emptySite = new MemoryCache()
  await cachedActorRunner(async () => ({ ok: true, items: [], usd: 0 }), emptySite)(input)
  await cachedMapsRunner(async () => ({ ok: true, items: [] }), emptySite)('nothing')
  await new Promise(r => setTimeout(r, 5))
  check(emptySite.rows.size === 0, 'an Apify run with no items is not kept')

  // A slow or dead cache costs one short wait, then is skipped for the rest of the run.
  let reads = 0
  const slow = guarded({ get: () => { reads++; return new Promise<null>(() => undefined) }, put: () => Promise.resolve() }, 30)
  const t0 = Date.now()
  const first1 = await slow.get('a')
  const first2 = await slow.get('b')
  check(first1 === null && first2 === null && reads === 1 && Date.now() - t0 < 500, `a hanging read is a miss after the wait, then the cache is skipped (${reads} read, ${Date.now() - t0} ms)`)
  const dead = guarded({ get: () => Promise.reject(new Error('db down')), put: () => Promise.reject(new Error('db down')) }, 30)
  check((await dead.get('a')) === null && (await dead.put('a', 'get_business_profile', { text: '', structured: {} })) === undefined, 'a failing store is a miss and a no-op')
  const okHit = { result: { text: '', structured: { keywords: [{ keyword: 'a', search_volume: 1 }] } }, cachedAt: '2026-11-20T00:00:00.000Z' }
  check(usable('get_keyword_metrics', okHit) && !usable('get_keyword_metrics', { ...okHit, cachedAt: 'not a date' }) && !usable('get_keyword_metrics', { ...okHit, result: { text: '', structured: { junk: 1 } } }), 'a kept row is used only with a real date and a shape that passes the keep rules')
  let zodError: unknown
  try { z.object({ a: z.string() }).parse({}) } catch (e) { zodError = e }
  check(zodError instanceof ZodError && !/code|path|received/.test(plainReason(zodError)), `a rejected shape is reported in words, not as schema JSON ("${plainReason(zodError)}")`)

  process.stdout.write(fails.length ? `\nFAIL ${fails.length}: ${fails.join('; ')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

void main()
