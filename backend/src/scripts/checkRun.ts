import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { CapExceeded, NO_PROJECT, ReplayMiss, RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { loadStored, readCalls } from '../report/run/runStore'
import { parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { formatPlan, planRun } from '../report/run/estimate'
import { runReport } from '../report/run/runReport'
import { serviceNamesFromUrls } from '../report/run/services'
import { compareReports } from '../report/run/compare'
import { ReportData } from '../report/types'
import { fixtureTransport, GOLDEN, RAW, unreachableSite } from './runFixtures'
import { checkTrace } from './checkTrace'
import { auditFake, failedAudit, fakeWeb, goodAudit, smallSite } from './auditFixtures'

// Usage: npx ts-node --transpile-only src/scripts/checkRun.ts
// Card R3.2/R3.3, offline. (A) the session adapter: project id, cap, memo, concurrency, saved files,
// replay. (B) config and estimate. (C) the whole pipeline over the saved Glow responses: real
// collectors, derive, fallback narrative, render; compared with expected.json and traced.
// (D) handoff stop and resume without a new call, a tiny cap, a company with no Google profile.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failures = 0
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? `  (${note})` : ''}`) }
const tmp = (name: string): string => fs.mkdtempSync(path.join(os.tmpdir(), `lp-${name}-`))
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))
const echo: Transport = async (tool, args) => ({ text: `${tool} ${JSON.stringify(args)}`, structured: { tool } })

const GLOW: RunConfig = parseRunConfig({
  company: { name: 'Glow MedSpa', url: 'https://glowmedspa.com' },
  locations: [{ name: 'Glow Medspa Houston', phone: '(713) 783-2000' }, { name: 'Glow Medspa - Colleyville', address: '7153 Colleyville Blvd, Ste 102', city: 'Colleyville', region: 'Texas' }, { profileUrl: 'https://www.google.com/maps?cid=13255917399222464861' }],
  services: ['Laser Hair Removal', 'Microneedling', 'Laser Tattoo Removal', 'Laser Nail Fungus Removal'],
})
const NO_NET = { async transport(): Promise<never> { throw new Error('no network in this test') } }

async function sessionTests(): Promise<void> {
  out('\nA. session adapter')
  const dir = tmp('session')
  const seen: Array<{ tool: string; args: Record<string, unknown> }> = []
  let active = 0, peak = 0
  const t: Transport = async (tool, args) => { seen.push({ tool, args }); active++; peak = Math.max(peak, active); await sleep(15); active--; return echo(tool, args) }
  const s = new RunSession({ runDir: dir, transport: t, projectId: 'proj-1', maxCalls: 12 })
  await Promise.all(Array.from({ length: 10 }, (_, i) => s.callStructured('get_keyword_metrics', { keywords: [`k${i}`] })))
  check(peak <= 3, 'at most 3 calls in flight', `peak ${peak}`)
  check(seen.every(x => x.args.projectId === 'proj-1'), 'projectId added to a priced tool')
  await s.callStructured('search_serp_locations', { query: 'Austin' })
  check(seen[seen.length - 1].args.projectId === undefined, 'projectId not added to search_serp_locations')
  await s.callStructured('get_keyword_metrics', { keywords: ['k0'] })
  check(s.spent() === 11, 'an identical repeat is answered from memory and not counted', `spent ${s.spent()}`)
  const seenStatus: string[] = []
  const poller = new RunSession({ runDir: tmp('poll'), transport: async (tool, args) => { seenStatus.push(tool); return echo(tool, args) }, projectId: 'proj-1', maxCalls: 9 })
  await poller.callStructured('get_audit_status', { auditId: 'a' }); await poller.callStructured('get_audit_status', { auditId: 'a' })
  await poller.callFresh('get_audit_status', { auditId: 'a' }); await poller.callFresh('get_audit_status', { auditId: 'a' })
  check(seenStatus.length === 3 && poller.spent() === 3, 'callFresh sends an identical call again (a poll), callStructured still answers a repeat from memory', `${seenStatus.length} sent`)
  await s.callStructured('get_backlinks_overview', { target: 'a.com' })
  let capped = false
  try { await s.callStructured('get_backlinks_overview', { target: 'b.com' }) } catch (e) { capped = e instanceof CapExceeded }
  check(capped && s.capHit() && s.spent() === 12, 'the call past the cap throws CapExceeded and is not sent', `spent ${s.spent()}`)
  const calls = readCalls(dir)
  check(calls.length === 12 && calls.every(c => c.args.projectId === undefined && c.ok && c.bytes > 0 && fs.existsSync(path.join(dir, c.file))), 'calls.json holds 12 records without projectId, each with a raw file')
  const text = fs.readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.json')).map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('')
  const token = process.env.OPENSEO_MCP_TOKEN
  check(!/bearer/i.test(text) && (!token || !text.includes(token)), 'no token or Authorization text in any saved file')
}

async function replayTests(): Promise<void> {
  out('\nA2. failure record and replay')
  const dir = tmp('replay')
  let n = 0
  const flaky: Transport = async (tool, args) => { if (n++ === 0) throw new Error('provider hiccup'); return echo(tool, args) }
  const s = new RunSession({ runDir: dir, transport: flaky, projectId: null, maxCalls: 5 })
  await s.callStructured('get_serp_results', { q: 1 }).catch(() => undefined)
  await s.callStructured('get_serp_results', { q: 1 })
  const saved = readCalls(dir)
  check(saved.length === 2 && !saved[0].ok && saved[0].error === 'provider hiccup' && saved[1].ok, 'a failed call is saved with its error, the retry is a second record')
  const r = new RunSession({ runDir: dir, transport: null, projectId: null, maxCalls: 2, stored: loadStored(dir) })
  const first = await r.callStructured('get_serp_results', { q: 1 }).then(() => 'served', e => (e as Error).message)
  const second = await r.callStructured('get_serp_results', { q: 1 }).then(x => x.text, () => 'miss')
  check(first === 'provider hiccup' && second.startsWith('get_serp_results'), 'replay serves the saved failure first, then the saved success (same order as the first run)')
  let miss = false
  try { await r.callStructured('get_serp_results', { q: 2 }) } catch (e) { miss = e instanceof ReplayMiss }
  check(miss, 'a call with no saved response is a ReplayMiss when live calls are off')
  const live = new RunSession({ runDir: dir, transport: echo, projectId: null, maxCalls: 2, stored: loadStored(dir) })
  let over = false
  try { await live.callStructured('get_serp_results', { q: 3 }) } catch (e) { over = e instanceof CapExceeded }
  check(over, 'on resume the cap counts the saved calls too', `saved ${live.spent()}, cap 2`)
}

function projectRuleTest(): void {
  out('\nA3. projectId rule against raw/_tools.json')
  type Tool = { name: string; inputSchema?: { properties?: Record<string, unknown> } }
  const file = JSON.parse(fs.readFileSync(path.join(RAW, '_tools.json'), 'utf8')) as Tool[] | { tools: Tool[] }
  const tools = Array.isArray(file) ? file : file.tools
  const without = new Set(tools.filter(x => !x.inputSchema?.properties?.projectId).map(x => x.name))
  const used = ['list_site_audits', 'run_site_audit', 'get_audit_status', 'get_audit_pages', 'get_audit_issues', 'get_business_profile', 'get_keyword_metrics', 'get_local_serp_results', 'get_serp_results', 'get_local_rank_grid', 'explore_prompt', 'get_backlinks_overview']
  check([...NO_PROJECT].every(x => without.has(x)), 'every tool in NO_PROJECT has no projectId in its schema')
  check(used.every(x => !without.has(x)), 'every tool the run uses takes a projectId')
}

// Bug 9: the default service list from a sitemap. Fixture: the Juan & Only Plumber slugs (the live run picked
// "spring plumbing prep" and "thank you"). The sitemap URL list was not saved; see the fixture's note.
function servicesTest(): void {
  out('\nA4. default services from the Juan sitemap slugs')
  const fx = JSON.parse(fs.readFileSync(path.join(GOLDEN, '../juan/sitemap-urls.json'), 'utf8')) as { urls: string[]; cities: string[]; categories: string[] }
  const names = serviceNamesFromUrls(fx.urls, fx.cities, fx.categories)
  out(`     ${JSON.stringify(names)}`)
  const bad = ['spring plumbing prep', 'thank you', 'water heater summer guests tips', 'eco friendly plumbing solutions', 'fix common plumbing issues', 'plumbing maintenance checklist', 'hidden water leak signs', 'plumbing prep round rock holidays', 'leaky pipe repair solutions', 'contact plumber']
  check(bad.every(b => !names.includes(b)), 'thank-you, blog and fluff slugs are not services', names.filter(n => bad.includes(n)).join(', '))
  check(names.every(n => !/\b(round|rock|austin|tx|thank|prep|tips|checklist|expert)\b/.test(n)), 'place and marketing words are stripped from the names')
  check(names.slice(0, 2).join('|') === 'emergency plumber|water heater repair', 'pages under /services/ come first', names.slice(0, 2).join('|'))
  check(['drain cleaning services', 'bathroom installation repair services', 'plumbing inspection services', 'drain cleaning'].every(n => names.includes(n)), 'service-like slugs are kept')
  check(names.indexOf('drainage') > names.indexOf('plumbing inspection services'), 'a plain slug with no service word comes after the service-like ones')
  check(serviceNamesFromUrls(['https://a.test/thank-you/', 'https://a.test/thanks-for-booking/', 'https://a.test/contact/', 'https://a.test/services/botox/'], []).join('|') === 'botox', 'thank-you and nav pages never count, a /services/ page does')
}

function estimateTests(): void {
  out('\nB. config and estimate')
  check((() => { try { parseRunConfig({ company: { name: 'x', url: 'https://x.example' }, extra: 1 }); return false } catch { return true } })(), 'an unknown config key is rejected')
  const plan = planRun(GLOW, 90)
  formatPlan(plan).forEach(l => out(`      ${l}`))
  check(plan.doorPairs === 8 && plan.locations === 3, 'Glow plan: 3 locations, 8 clinic-and-search pairs')
  check(plan.totalCalls > 20 && plan.totalCalls < 60 && plan.creditsStated > 0, 'plan call count and stated credits are plausible', `${plan.totalCalls} calls, ${plan.creditsStated} credits`)
  check(planRun(GLOW, 10).warnings.length > 0, 'a cap below the plan gives a warning')
  check(planRun(parseRunConfig({ company: { name: 'x', url: 'https://x.example' } }), null).locations === 1, 'no locations means one')
  check(plan.steps.some(x => x.tool === 'list_site_audits' && x.credits === 0) && plan.steps.some(x => x.tool === 'run_site_audit' && x.credits === null) && plan.notStated.includes('run_site_audit'), 'the plan lists the free list_site_audits and the paid run_site_audit (credits not stated)')
}

const nofile = (runDir: string, name: string): boolean => !fs.existsSync(path.join(runDir, name))

async function pipelineTest(): Promise<void> {
  out('\nC. whole pipeline over the saved Glow responses (fallback narrative, real render)')
  const dir = tmp('glow')
  const log: string[] = []
  const session = new RunSession({ runDir: dir, transport: fixtureTransport(log), projectId: 'fixture', maxCalls: 90 })
  const r = await runReport(GLOW, { session, runDir: dir, narrative: { mode: 'live', transport: NO_NET.transport }, get: unreachableSite, openLinks: null, runDate: '2026-11-16' })
  check(r.status === 'complete', 'run completes', r.status)
  if (r.status !== 'complete') { r.warnings.forEach(w => out(`      ${w}`)); if (r.status === 'invalid') r.issues.forEach(i => out(`      ${i}`)); return }
  check(r.issues.length === 0, 'rendered 13 pages with no layout problem', r.issues.join('; '))
  const expected = JSON.parse(fs.readFileSync(path.join(GOLDEN, 'expected.json'), 'utf8')) as Record<string, unknown>
  delete expected._notes
  const rows = compareReports(r.data, ReportData.parse(expected))
  // Offline, the fixtures lack a city SERP for 'microneedling houston', a closed listing at the Colleyville suite, and the site; those sections and what derives from them may differ.
  const strict = new Set(['grids', 'profiles', 'backlinks', 'aiCheck'])
  const bad = rows.filter(x => x.level === 'diff' && (strict.has(x.section) || x.item.startsWith('front-door')))
  out(`      compare: ${rows.length} checks, ${rows.filter(x => x.level === 'same').length} same, ${rows.filter(x => x.level === 'info').length} info, ${bad.length} diff, ${rows.filter(x => x.level === 'must-explain').length} must-explain`)
  rows.filter(x => x.level === 'diff').forEach(x => out(`      DIFF${bad.includes(x) ? '' : ' (offline, expected)'} ${x.section}/${x.item}: ${x.actual.slice(0, 90)} | ${x.expected.slice(0, 90)}`))
  rows.filter(x => x.level === 'must-explain').forEach(x => out(`      MUST-EXPLAIN ${x.section}/${x.item}: ${x.actual} | ${x.expected}`))
  check(bad.length === 0, 'grids, profiles, backlinks, AI check and the front-door searches have the Spec structure', `${bad.length}`)
  check(checkTrace(dir) === 0, 'checkTrace passes on the run folder')
  check(session.spent() <= 90 && Object.keys(session.countsByTool()).length >= 8, 'calls under the cap, every collector tool used', `${session.spent()} calls`)
}

const instant = async (): Promise<void> => undefined
const AUDIT_RUN = { narrative: { mode: 'live' as const, transport: NO_NET.transport }, openLinks: null, runDate: '2026-11-16', isPublic: async () => true, auditSleep: instant }

async function auditPipelineTest(): Promise<void> {
  out('\nF. whole pipeline with the OpenSEO site audit (fake audit tools, fake site)')
  const web = fakeWeb({}, smallSite('glowmedspa.com', 6))
  const fake = auditFake([goodAudit('0000000a-aaaa-4000-8000-000000000000', 'https://glowmedspa.com/', '2026-11-14', { errors: 1 })], '2026-11-16')
  const dir = tmp('audit-reuse')
  const session = new RunSession({ runDir: dir, transport: fixtureTransport([], fake.transport), projectId: 'fixture', maxCalls: 90 })
  const r = await runReport(GLOW, { ...AUDIT_RUN, session, runDir: dir, get: web.get })
  check(r.status === 'complete' && r.issues.length === 0, 'run completes and renders 13 pages with the audit footer', r.status === 'complete' ? r.issues.join('; ') : r.status)
  if (r.status !== 'complete') return
  const w = r.data.website
  check(w.status === 'ok' && w.sitemap.audit?.reused === true && w.sitemap.audit.pages === 48 && w.sitemap.audit.inSitemap.httpErrors === 1, 'website.sitemap.audit holds the reused 2-day-old audit and its sitemap cross-check')
  check(r.html.includes('OpenSEO audit of 48 pages from 14 Nov 2026 (reused)'), 'page 9 Source line: OpenSEO audit of 48 pages from 14 Nov 2026 (reused)')
  check(r.data.meta.caveats.some(c => c.page === 9 && /reused \(2 days old\)/.test(c.text)) && r.data.meta.caveats.some(c => c.page === 9 && /audit read 48 pages and our crawl read 6/.test(c.text)), 'page 9 caveats: audit reused (2 days old), audit and crawl page counts differ')
  check(fake.count('run_site_audit') === 0 && session.countsByTool().run_site_audit === undefined && fake.count('list_site_audits') === 1, 'no run_site_audit in the run; the free list was read once')
  check(!nofile(dir, 'audit.json') && checkTrace(dir) === 0, 'audit.json saved; checkTrace passes with the audit sources in data.json')

  out('\nG. only a failed audit older than the reuse window: one new audit, which fails too')
  const bad = auditFake([failedAudit('0000000b-aaaa-4000-8000-000000000000', 'https://glowmedspa.com/', '2026-11-10')], '2026-11-16', url => failedAudit('0000000c-aaaa-4000-8000-000000000000', url, '2026-11-16'))
  const dir2 = tmp('audit-fail')
  const s2 = new RunSession({ runDir: dir2, transport: fixtureTransport([], bad.transport), projectId: 'fixture', maxCalls: 90 })
  const r2 = await runReport(GLOW, { ...AUDIT_RUN, session: s2, runDir: dir2, get: web.get, skipRender: true })
  check(r2.status === 'complete' && r2.data.website.status === 'ok' && r2.data.website.sitemap.audit === undefined, 'the crawl is ok and carries no audit evidence', r2.status)
  check(r2.status === 'complete' && r2.data.meta.caveats.some(c => c.page === 9 && /not a clean result/.test(c.text)), 'page 9 caveat says the audit failed and is not a clean result')
  check(bad.count('run_site_audit') === 1 && s2.countsByTool().run_site_audit === 1, 'exactly one paid run_site_audit')
  check(checkTrace(dir2) === 0, 'checkTrace passes on the failed-audit run')
}

async function handoffTest(): Promise<void> {
  out('\nD. narrative handoff stop, then resume with no new call')
  const dir = tmp('handoff')
  const session = new RunSession({ runDir: dir, transport: fixtureTransport(), projectId: 'fixture', maxCalls: 90 })
  const opts = { runDir: dir, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16' }
  const first = await runReport(GLOW, { ...opts, session, narrative: { mode: 'handoff' } })
  check(first.status === 'narrative-pending' && fs.existsSync(first.status === 'narrative-pending' ? first.requestPath : ''), 'with no answer the run stops and the request file exists', first.status)
  check(!nofile(dir, 'data.partial.json') && nofile(dir, 'data.json'), 'data.partial.json is saved and no data.json is written')
  if (first.status !== 'narrative-pending') return
  const before = fs.readFileSync(path.join(dir, 'calls.json'), 'utf8')
  const request = JSON.parse(fs.readFileSync(first.requestPath, 'utf8')) as { respondWith: string }
  const { fallbackNarrative } = await import('../report/narrative/fallback')
  const partial = JSON.parse(fs.readFileSync(path.join(dir, 'data.partial.json'), 'utf8')) as { data: Parameters<typeof fallbackNarrative>[0] }
  fs.writeFileSync(request.respondWith, JSON.stringify(fallbackNarrative(partial.data)))
  const replay = new RunSession({ runDir: dir, transport: null, projectId: null, maxCalls: 90, stored: loadStored(dir) })
  const second = await runReport(GLOW, { ...opts, session: replay, narrative: { mode: 'handoff' } })
  check(second.status === 'complete', 'resume from the saved responses completes once an answer exists', second.status)
  check(fs.readFileSync(path.join(dir, 'calls.json'), 'utf8').replace(/"n": \d+,?/g, '').length > 0 && readCalls(dir).filter(c => !c.local).length === JSON.parse(before).filter((c: { local?: boolean }) => !c.local).length, 'resume made no new OpenSEO call')
}

async function capTest(): Promise<void> {
  out('\nE. tiny cap, then a company with no Google profile')
  const dir = tmp('cap')
  const session = new RunSession({ runDir: dir, transport: fixtureTransport(), projectId: 'fixture', maxCalls: 6 })
  const r = await runReport(GLOW, { session, runDir: dir, narrative: { mode: 'live', transport: NO_NET.transport }, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16' })
  check(session.spent() <= 6 && session.capHit(), 'the cap holds and is reported', `${session.spent()} calls`)
  check(r.status === 'complete' && r.data.meta.caveats.some(c => c.page === 13 && /call limit/.test(c.text)), 'the report still completes, with a cap caveat on page 13', r.status)
  const none = tmp('noprofile')
  const s2 = new RunSession({ runDir: none, transport: fixtureTransport(), projectId: 'fixture', maxCalls: 40 })
  const cfg = parseRunConfig({ company: { name: 'Quillfeather Zyzzyva Studio', url: 'https://quillfeather-studio.example' }, locations: [{ city: 'Wichita Falls', region: 'Texas' }], services: ['Portrait Painting'], allowNoProfile: true })
  const r2 = await runReport(cfg, { session: s2, runDir: none, narrative: { mode: 'live', transport: NO_NET.transport }, get: unreachableSite, openLinks: null, runDate: '2026-11-16' })
  check(r2.status === 'complete' && r2.issues.length === 0, 'a company with no Google profile still renders 13 pages', r2.status)
  if (r2.status === 'complete') check(['standing', 'grids', 'otherNames', 'profiles', 'website'].every(k => r2.data[k as 'standing'].status === 'unavailable'), 'sections that need a profile are honest unavailable lines')
}

async function main(): Promise<number> {
  await sessionTests()
  await replayTests()
  projectRuleTest()
  servicesTest()
  estimateTests()
  await pipelineTest()
  await auditPipelineTest()
  await handoffTest()
  await capTest()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
