import fs from 'node:fs'
import type { Transport } from '../report/run/session'
import { RunSession } from '../report/run/session'
import type { RunOptions } from '../report/run/types'
import { runReport } from '../report/run/runReport'
import type { ActorRunner } from '../report/collect/website/apify'
import type { ReportData } from '../report/types'
import { auditFake, fakeWeb, goodAudit, smallSite } from './auditFixtures'
import type { HostBehaviour } from './auditFixtures'
import { GLOW, dataProblems, instant, out, renderProblems, tmp } from './failureKit'
import type { Row } from './failureKit'
import { fixtureTransport } from './runFixtures'

// Usage: npx tsx src/scripts/checkFailuresSite.ts
// Failure injection for the site half of a run (offline): the OpenSEO site audit tools and the website read. The same rules as
// checkFailures.ts hold after every case (it ends, the cap holds, unavailable sections say why, no "undefined" or schema JSON in the
// text, the template wording passes the validator, 13 pages render), plus the rule for this half: a site we could not read is
// reported as unavailable with the reason, never as a clean result.

const HOST = 'https://glowmedspa.com'
const SITE = smallSite('glowmedspa.com', 6)
const WEB = fakeWeb({ [HOST]: { status: 200 } }, SITE)

const AUDIT_TOOLS = ['list_site_audits', 'run_site_audit', 'get_audit_status', 'get_audit_pages', 'get_audit_issues'] as const
const MODES = ['error', 'no-data', 'null', 'empty-object', 'wrong-shape', 'empty-rows'] as const
type Mode = typeof MODES[number]
const EMPTY: Record<string, unknown> = { list_site_audits: { audits: [] }, run_site_audit: {}, get_audit_status: { status: null }, get_audit_pages: { pages: [], total: 0 }, get_audit_issues: { summary: [], issues: [] } }

function broken(mode: Mode, tool: string): { text: string; structured: unknown } {
  switch (mode) {
    case 'error': throw new Error('Internal SE Server Error. The data provider is temporarily unavailable; this is not a problem with the request.')
    case 'no-data': return { text: 'ok', structured: undefined }
    case 'null': return { text: '', structured: null }
    case 'empty-object': return { text: '', structured: {} }
    case 'wrong-shape': return { text: '', structured: { audits: 'none', pages: 7, issues: {}, status: [], auditId: 12 } }
    case 'empty-rows': return { text: '', structured: EMPTY[tool] ?? {} }
  }
}

type Fake = ReturnType<typeof auditFake>
interface Case { name: string; audit: Fake; faultTool?: string; mode?: Mode; web: ReturnType<typeof fakeWeb>['get']; apify?: ActorRunner; unreadable?: boolean }

function transportFor(c: Case): Transport {
  const audit: Transport = async (tool, args) => (tool === c.faultTool && c.mode ? broken(c.mode, tool) : c.audit.transport(tool, args))
  return fixtureTransport([], audit)
}

// The website must say so when it could not read the site: unavailable with a reason, and no audit-based "all clear".
function siteRule(d: ReportData): string[] {
  const w = d.website
  if (w.status === 'ok') return ['the site could not be read but the website section is "ok"']
  return typeof w.reason === 'string' && w.reason.trim().length > 12 ? [] : ['the website section is unavailable with no usable reason']
}

async function run(c: Case): Promise<Row> {
  const dir = tmp('site')
  const session = new RunSession({ runDir: dir, transport: transportFor(c), projectId: 'fixture', maxCalls: 90 })
  const opts: RunOptions = { session, runDir: dir, narrativeMode: 'template', auditSleep: instant, isPublic: async () => true, get: c.web, openLinks: null, skipRender: true, runDate: '2026-11-16', ...(c.apify ? { apifyRun: c.apify } : {}) }
  const t0 = Date.now()
  const problems: string[] = []
  let status = 'threw'
  try {
    const guard = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('did not finish in 120 s (hang)')), 120_000))
    const r = await Promise.race([runReport(GLOW, opts), guard])
    status = r.status
    if (r.status === 'complete') problems.push(...dataProblems(r.data), ...renderProblems(r.data), ...(c.unreadable ? siteRule(r.data) : []))
    else if (r.status !== 'failed') problems.push(r.status === 'invalid' ? `data failed its own checks: ${r.issues.slice(0, 3).join(' | ')}` : `ended as ${r.status}`)
  } catch (e) { problems.push(`the run threw: ${e instanceof Error ? e.message : String(e)}`) }
  if (session.spent() > 90) problems.push(`spent ${session.spent()} calls, above the cap of 90`)
  fs.rmSync(dir, { recursive: true, force: true })
  return { name: c.name, problems, status, ms: Date.now() - t0 }
}

const recent = (): Fake => auditFake([goodAudit('0000000a-aaaa-4000-8000-000000000000', `${HOST}/`, '2026-11-14', { errors: 1 })], '2026-11-16')
const none = (): Fake => auditFake([], '2026-11-16')

function auditCases(): Case[] {
  const cases: Case[] = []
  for (const [label, make] of [['audit reused', recent], ['new audit', none]] as const) {
    for (const tool of AUDIT_TOOLS) for (const mode of MODES) cases.push({ name: `${label} / ${tool} / ${mode}`, audit: make(), faultTool: tool, mode, web: WEB.get })
  }
  const stuck = auditFake([goodAudit('0000000b-aaaa-4000-8000-000000000000', `${HOST}/`, '2026-11-16', { status: 'running', runningPolls: 100_000 })], '2026-11-16')
  cases.push({ name: 'audit that stays "running" forever', audit: stuck, web: WEB.get })
  cases.push({ name: 'audit with 200 pages, all 404', audit: auditFake([goodAudit('0000000c-aaaa-4000-8000-000000000000', `${HOST}/`, '2026-11-16', { pages: 200, errors: 200 })], '2026-11-16'), web: WEB.get })
  cases.push({ name: 'audit with no issues and no pages', audit: auditFake([goodAudit('0000000d-aaaa-4000-8000-000000000000', `${HOST}/`, '2026-11-16', { pages: 0, issues: [] })], '2026-11-16'), web: WEB.get })
  return cases
}

type Page = { status: number; body: string; contentType: string }
const page = (body: string, status = 200, contentType = 'text/html'): Page => ({ status, body, contentType })
const robots = `${HOST}/robots.txt`
const sitemap = `${HOST}/sitemap.xml`

function siteCases(): Case[] {
  const wall = (status: number, body = 'blocked'): HostBehaviour => ({ status, body, contentType: 'text/html' })
  const ok: HostBehaviour = { status: 200 }
  const web = (origins: Record<string, HostBehaviour>, paths: Record<string, Page> = {}): Case['web'] => fakeWeb(origins, paths).get
  const big = `<html><head><title>Big</title></head><body><main>${'lorem ipsum '.repeat(500_000)}</main></body></html>`
  const manyUrls = `<urlset>${Array.from({ length: 400 }, (_, i) => `<url><loc>${HOST}/p${i}/</loc></url>`).join('')}</urlset>`
  const untitled = Object.fromEntries(Object.keys(SITE).filter(u => u.endsWith('/')).map(u => [u, page('<html><body>just text</body></html>')]))
  const downAudit = auditFake([], '2026-11-16', url => goodAudit('0000000e-aaaa-4000-8000-000000000000', url, '2026-11-16', { allFetchErrors: true }))
  return [
    { name: 'site resets every request', audit: none(), web: web({}), unreadable: true },
    { name: 'site answers 403 (a bot wall)', audit: none(), web: web({ [HOST]: wall(403) }), unreadable: true },
    { name: 'site answers 429', audit: none(), web: web({ [HOST]: wall(429, 'slow down') }), unreadable: true },
    { name: 'site answers 500', audit: none(), web: web({ [HOST]: wall(500, 'oops') }), unreadable: true },
    { name: 'site answers 404 everywhere', audit: none(), web: web({ [HOST]: wall(404, 'not found') }), unreadable: true },
    { name: 'site answers 200 with an empty body', audit: none(), web: web({ [HOST]: wall(200, '') }), unreadable: true },
    { name: 'site answers 200 with binary junk as html', audit: none(), web: web({ [HOST]: wall(200, '\u0000\u0001\u0002�'.repeat(2000)) }) },
    { name: 'robots.txt answers 500', audit: none(), web: web({ [HOST]: ok }, { ...SITE, [robots]: page('error', 500, 'text/plain') }) },
    { name: 'robots.txt disallows everything', audit: none(), web: web({ [HOST]: ok }, { ...SITE, [robots]: page('User-agent: *\nDisallow: /', 200, 'text/plain') }), unreadable: true },
    { name: 'sitemap answers 404', audit: none(), web: web({ [HOST]: ok }, { ...SITE, [sitemap]: page('missing', 404, 'text/plain') }) },
    { name: 'sitemap is broken xml', audit: none(), web: web({ [HOST]: ok }, { ...SITE, [sitemap]: page('<urlset><url><loc>', 200, 'application/xml') }) },
    { name: 'sitemap lists 400 pages that do not exist', audit: none(), web: web({ [HOST]: ok }, { ...SITE, [sitemap]: page(manyUrls, 200, 'application/xml') }) },
    { name: 'site redirects to another domain', audit: none(), web: web({ [HOST]: { status: 200, body: '<html><title>x</title></html>', finalUrl: 'https://elsewhere.test/', contentType: 'text/html' } }) },
    { name: 'a 6 MB homepage', audit: none(), web: web({ [HOST]: ok }, { ...SITE, [`${HOST}/`]: page(big) }) },
    { name: 'pages with no title and no headings', audit: none(), web: web({ [HOST]: ok }, untitled) },
    { name: 'site down and the audit failed too', audit: downAudit, web: web({}), unreadable: true },
  ]
}

function hostedCases(): Case[] {
  const hosted = (name: string, run: ActorRunner): Case => ({ name: `hosted read: ${name}`, audit: none(), web: WEB.get, apify: run, unreadable: true })
  return [
    hosted('the run fails', async () => ({ ok: false, reason: 'the run ended as FAILED' })),
    hosted('no pages come back', async () => ({ ok: true, items: [], usd: 0.01 })),
    hosted('junk items come back', async () => ({ ok: true, items: [null, 7, 'x', { url: 5 }, {}], usd: 0.01 })),
    hosted('it costs more than the cap', async () => ({ ok: true, items: [{ url: `${HOST}/`, text: 'hi', crawl: { httpStatusCode: 200 } }], usd: 5 })),
    hosted('it throws', async () => { throw new Error('socket hang up') }),
    hosted('it returns a bot wall page', async () => ({ ok: true, items: [{ url: `${HOST}/`, text: 'Access denied', crawl: { httpStatusCode: 403 } }], usd: 0.01 })),
  ]
}

async function main(): Promise<number> {
  const rows: Row[] = []
  for (const c of [...auditCases(), ...siteCases(), ...hostedCases()]) {
    const row = await run(c)
    rows.push(row)
    out(`${row.problems.length ? 'FAIL' : 'ok  '} ${row.name.padEnd(62)} ${row.status.padEnd(9)} ${String(row.ms).padStart(6)} ms`)
    row.problems.forEach(p => out(`       - ${p}`))
  }
  const bad = rows.filter(r => r.problems.length)
  out(bad.length ? `\nFAIL ${bad.length} of ${rows.length} scenarios` : `\nPASS ${rows.length} scenarios`)
  return bad.length ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
