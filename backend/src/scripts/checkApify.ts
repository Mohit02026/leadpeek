import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { collectWebsite } from '../report/collect/website'
import type { WebsiteOptions } from '../report/collect/website'
import type { CollectContext } from '../report/collect/context'
import type { Getter } from '../report/collect/website/http'
import { factsFromItem, crawlFromItems } from '../report/collect/website/apify'
import type { ActorInput, ActorRunner } from '../report/collect/website/apify'

// Usage: npx ts-node --transpile-only src/scripts/checkApify.ts [--live]
// Offline by default: a fake Apify runner replays the saved numa-home2.json item (full HTML, JSON-LD in
// metadata). --live makes ONE real collectWebsite run for numaspa.com through Apify (spend capped by
// APIFY_MAX_USD) and writes research/seo-report/apify-test/numa-website-apify.json.

const SAMPLE = path.resolve(process.cwd(), '../research/seo-report/apify-test/numa-home2.json')
const BASELINE = path.resolve(process.cwd(), '../research/seo-report/runs/numa-spa-2026-11-16/website.json')
const LIVE_OUT = path.resolve(process.cwd(), '../research/seo-report/apify-test/numa-website-apify.json')
const ENV_KEYS = ['WEBSITE_FETCH', 'APIFY_MAX_PAGES', 'APIFY_MAX_USD', 'RAILWAY_ENVIRONMENT', 'APIFY_API_TOKEN'] as const

let failed = 0
const check = (ok: boolean, label: string): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`)
  if (!ok) failed++
}

const sampleItems = (): unknown[] => JSON.parse(fs.readFileSync(SAMPLE, 'utf8')) as unknown[]

function ctxFor(): CollectContext {
  const loc = {
    id: 'newport-news', label: 'Newport News', city: 'Newport News', region: 'Virginia',
    address: '703 Thimble Shoals Blvd, Newport News, VA 23606', phone: '(757) 223-5800', profileUrl: null,
    latitude: 0, longitude: 0, cid: '3203199201348426728', profileTitle: 'Numa Spa', serpLocationName: 'Newport News,Virginia,United States',
  }
  const session = { callStructured: async (): Promise<never> => { throw new Error('OpenSEO is not called in this check') } }
  return { company: { name: 'Numa Spa', domain: 'numaspa.com', url: 'https://numaspa.com' }, locations: [loc], treatments: [], session, now: () => '2026-11-16T00:00:00.000Z' }
}

const unreachable: Getter = async url => ({ url, finalUrl: url, httpStatus: null, contentType: '', bytes: Buffer.alloc(0), failure: 'the server reset the connection (ECONNRESET)' })

function fakeRunner(items: unknown[], usd = 0.01): { run: ActorRunner; calls: ActorInput[] } {
  const calls: ActorInput[] = []
  return { calls, run: async input => { calls.push(input); return { ok: true, items, usd } } }
}

function withEnv(set: Partial<Record<(typeof ENV_KEYS)[number], string>>, fn: () => Promise<void>): Promise<void> {
  const saved = ENV_KEYS.map(k => [k, process.env[k]] as const)
  for (const k of ENV_KEYS) delete process.env[k]
  Object.assign(process.env, set)
  return fn().finally(() => { for (const [k, v] of saved) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })
}

async function offline(): Promise<void> {
  const [item] = sampleItems() as Array<Record<string, unknown>>
  const facts = factsFromItem(item as Parameters<typeof factsFromItem>[0])
  check(facts.httpStatus === 200, 'item -> facts keeps the HTTP status (200)')
  check(facts.phones.includes('(757) 800-0756'), `phone read from tel link (${facts.phones.join(', ')})`)
  check(facts.schemaTypes.length > 0, `JSON-LD re-injected and read (${facts.schemaTypes.slice(0, 6).join(', ')})`)
  check(facts.status === 'ok' && facts.words > 100, `page is readable (${facts.status}, ${facts.words} words)`)

  const crawl = crawlFromItems([item])
  check(crawl.pages.length === 1 && crawl.urlsRead.length === 1 && crawl.stopped === null, 'one good item -> one page read, no stop')

  await withEnv({}, async () => {
    const fake = fakeRunner(sampleItems())
    const notes: string[] = []
    const opts: WebsiteOptions = { fetcher: 'apify', apifyToken: 'test-token', apifyRun: fake.run, openLinks: null, note: t => notes.push(t) }
    const s = await collectWebsite(ctxFor(), opts)
    check(s.status === 'ok', `apify mode -> ok (${s.status === 'unavailable' ? s.reason : 'ok'})`)
    if (s.status !== 'ok') return
    check(s.sitemap.pagesFetched === 1 && s.sitemap.urlsInSitemap === 1, 'pagesFetched and urlsInSitemap are the pages read')
    check(s.sitemap.source.tool === 'sitemap crawl' && s.sitemap.source.query === 'numaspa.com sitemap (via Apify)', 'sitemap source names the hosted read')
    check(s.defects.localPhone.source?.query === 'numaspa.com sitemap (via Apify)', 'defect source names the hosted read')
    check(s.defects.localPhone.evidence !== null && s.defects.localPhone.evidence.sitePhone === '(757) 800-0756', 'site phone is (757) 800-0756 in the defect evidence')
    check(notes.length === 1 && notes[0].includes('through Apify'), 'one page 9 note records the hosted read')
    check(fake.calls.length === 1 && fake.calls[0].maxCrawlPages === 60 && fake.calls[0].useSitemaps, 'one actor run, sitemap discovery, cap 60 by default')
    check(fake.calls[0].startUrls[0].url === 'https://numaspa.com/', 'run starts at the site origin')
  })

  await withEnv({ APIFY_MAX_PAGES: '5' }, async () => {
    const fake = fakeRunner(sampleItems())
    await collectWebsite(ctxFor(), { fetcher: 'apify', apifyToken: 'test-token', apifyRun: fake.run, openLinks: null })
    check(fake.calls[0].maxCrawlPages === 5, 'APIFY_MAX_PAGES caps the run')
  })

  await withEnv({}, async () => {
    const wall = [{ url: 'https://numaspa.com/', crawl: { httpStatusCode: 403, contentType: 'text/html' }, text: 'Just a moment', html: '<html><head><title>Just a moment...</title></head><body>cf-chl Checking your browser</body></html>', metadata: { title: 'Just a moment...' } }]
    const s = await collectWebsite(ctxFor(), { fetcher: 'apify', apifyToken: 'test-token', apifyRun: fakeRunner(wall).run, openLinks: null })
    check(s.status === 'unavailable' && /bot wall/.test(s.reason), `challenge page -> unavailable, not clean (${s.status === 'unavailable' ? s.reason.slice(0, 90) : s.status})`)
  })

  await withEnv({}, async () => {
    const s = await collectWebsite(ctxFor(), { fetcher: 'apify', apifyToken: 'test-token', apifyRun: fakeRunner([]).run, openLinks: null })
    check(s.status === 'unavailable' && /no pages/.test(s.reason), 'no items -> unavailable, not clean')
  })

  await withEnv({}, async () => {
    const fake = fakeRunner(sampleItems(), 2)
    const s = await collectWebsite(ctxFor(), { fetcher: 'apify', apifyToken: 'test-token', apifyRun: fake.run, openLinks: null })
    check(s.status === 'unavailable' && /cost/.test(s.reason), 'a run over APIFY_MAX_USD is refused')
  })

  await withEnv({}, async () => {
    const fake = fakeRunner(sampleItems())
    const s = await collectWebsite(ctxFor(), { fetcher: 'auto', apifyToken: '', apifyRun: fake.run, get: unreachable, isPublic: async () => true, openLinks: null })
    check(s.status === 'unavailable' && fake.calls.length === 0, 'no token -> hosted read not attempted, direct reason kept')
  })

  await withEnv({ RAILWAY_ENVIRONMENT: '' }, async () => {
    const fake = fakeRunner(sampleItems())
    const s = await collectWebsite(ctxFor(), { fetcher: 'auto', apifyToken: 'test-token', apifyRun: fake.run, get: unreachable, isPublic: async () => true, openLinks: null })
    check(s.status === 'unavailable' && fake.calls.length === 0, 'local auto run -> direct only, hosted read not attempted')
  })

  await withEnv({ RAILWAY_ENVIRONMENT: 'production' }, async () => {
    const fake = fakeRunner(sampleItems())
    const notes: string[] = []
    const s = await collectWebsite(ctxFor(), { fetcher: 'auto', apifyToken: 'test-token', apifyRun: fake.run, get: unreachable, isPublic: async () => true, openLinks: null, note: t => notes.push(t) })
    check(s.status === 'ok' && fake.calls.length === 1 && notes.length === 1, 'Railway auto run: refused direct read falls back to the hosted read once')
  })

  await withEnv({ WEBSITE_FETCH: 'sometimes' }, async () => {
    const s = await collectWebsite(ctxFor(), { apifyRun: fakeRunner(sampleItems()).run, openLinks: null, get: unreachable, isPublic: async () => true })
    check(s.status === 'unavailable' && /WEBSITE_FETCH must be/.test(s.reason), 'an unknown WEBSITE_FETCH value is reported, not guessed')
  })
}

interface Row { defect: string; status: string; detail: string }
const summary = (w: { status: string; defects?: Record<string, { status: string; evidence: unknown; note: string | null }>; sitemap?: { pagesFetched: number; urlsInSitemap: number } }): Row[] => {
  if (w.status !== 'ok' || !w.defects) return []
  return Object.entries(w.defects).map(([k, d]) => ({ defect: k, status: d.status, detail: JSON.stringify(d.evidence ?? d.note ?? '').slice(0, 160) }))
}

async function live(): Promise<void> {
  const runs: Array<{ status: string; usd: number; pages: number }> = []
  const base = process.env.APIFY_API_TOKEN ?? ''
  if (!base) { check(false, 'APIFY_API_TOKEN is set in backend/.env'); return }
  const { apifyHttpRunner } = await import('../report/collect/website/apify')
  const real = apifyHttpRunner(base, { maxUsd: Number(process.env.APIFY_MAX_USD ?? 1), timeoutMs: 300_000 })
  const recording: ActorRunner = async input => {
    const r = await real(input)
    runs.push({ status: r.ok ? 'ok' : r.reason, usd: r.ok ? r.usd : 0, pages: r.ok ? r.items.length : 0 })
    return r
  }
  const started = Date.now()
  const section = await collectWebsite(ctxFor(), { fetcher: 'apify', apifyRun: recording, contactUrl: null, note: t => console.log(`note: ${t}`) })
  const elapsedS = Math.round((Date.now() - started) / 1000)
  fs.writeFileSync(LIVE_OUT, JSON.stringify({ section, runs, elapsedS }, null, 2) + '\n')
  console.log(`live: status ${section.status}, ${elapsedS}s, runs ${JSON.stringify(runs)}`)
  if (section.status !== 'ok') { console.log(`reason: ${section.reason}`); return }
  const mine = summary(section)
  const theirs = summary(JSON.parse(fs.readFileSync(BASELINE, 'utf8')) as Parameters<typeof summary>[0])
  console.log(`pages fetched ${section.sitemap.pagesFetched} of ${section.sitemap.urlsInSitemap} (direct baseline: 72 of 72)`)
  for (const m of mine) {
    const t = theirs.find(x => x.defect === m.defect)
    console.log(`${m.defect.padEnd(18)} apify=${m.status.padEnd(7)} direct=${(t?.status ?? '-').padEnd(7)} ${t && t.status === m.status ? 'same status' : 'DIFFERENT STATUS'}`)
    console.log(`  apify:  ${m.detail}`)
    console.log(`  direct: ${t?.detail ?? '-'}`)
  }
}

async function main(): Promise<void> {
  if (process.argv.includes('--live')) await live()
  else await offline()
  console.log(failed === 0 ? 'checkApify: all checks passed' : `checkApify: ${failed} check(s) failed`)
  if (failed > 0) process.exitCode = 1
}

void main()
