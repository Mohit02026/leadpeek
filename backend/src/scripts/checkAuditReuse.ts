import { collectSiteAudit, pollWaits, reusable } from '../report/collect/siteAudit'
import type { AuditContext, AuditOptions } from '../report/collect/siteAudit'
import { auditNotes } from '../report/collect/siteAudit/notes'
import { parseAuditList } from '../report/collect/siteAudit/parse'
import type { AuditResult } from '../report/collect/siteAudit/types'
import { ForbiddenTool, RunSession } from '../report/run/session'
import { readCalls } from '../report/run/runStore'
import { parseRunConfig, allowsNewAudit } from '../report/run/config'
import { creditsFromCalls, formatPlan, planRun } from '../report/run/estimate'
import { collectSources, matches } from './checkTrace'
import type { AuditFake, FakeAudit, HostBehaviour } from './auditFixtures'
import { auditFake, failedAudit, fakeWeb, goodAudit } from './auditFixtures'
import { makeCheck, out, tmp } from './auditCheckKit'
import { originTests } from './checkAuditOrigin'

// Usage: npx ts-node --transpile-only src/scripts/checkAuditReuse.ts
// Offline (fake OpenSEO transport, fake HTTP hosts, no sleeping). Site-audit reuse: a recent good audit is
// read and run_site_audit is not called; an old, thin or failed one is not reused and one new audit is
// run and polled; a new audit that also fails is reported as failed; the paid tool stays behind the guard.

const { check, failures } = makeCheck()
const DOMAIN = 'clinic.test'
const URL_ = `https://${DOMAIN}/`
const RUN = '2026-11-16'
const NOW = `${RUN}T12:00:00.000Z`
const id = (n: number): string => `0000000${n}-aaaa-4000-8000-000000000000`
const yes = async (): Promise<boolean> => true
const okSite = { status: 200, body: 'User-agent: *\nAllow: /' }

interface Rig { session: RunSession; fake: AuditFake; sleeps: number[]; dir: string; opts: AuditOptions; ctx: AuditContext; web: ReturnType<typeof fakeWeb> }

function rig(audits: FakeAudit[], over: Partial<AuditOptions> = {}, onRun?: (url: string) => FakeAudit, origins: Record<string, HostBehaviour> = { [`https://${DOMAIN}`]: okSite }): Rig {
  const fake = auditFake(audits, RUN, onRun)
  const dir = tmp('audit')
  const session = new RunSession({ runDir: dir, transport: fake.transport, projectId: 'proj-1', maxCalls: 80 })
  const sleeps: number[] = []
  const web = fakeWeb(origins)
  const opts: AuditOptions = { runDate: RUN, maxAgeDays: 4, allowNew: true, get: web.get, isPublic: yes, sleep: async ms => { sleeps.push(ms) }, paid: fn => session.withPaidAudit(true, fn), ...over }
  const ctx: AuditContext = { company: { name: 'Clinic', domain: DOMAIN, url: `https://${DOMAIN}` }, locations: [], treatments: [], now: () => new Date().toISOString(), session }
  return { session, fake, sleeps, dir, opts, ctx, web }
}

const run = (r: Rig): Promise<AuditResult> => collectSiteAudit(r.ctx, r.opts)
const tools = (r: Rig): string => r.fake.log.map(l => l.tool).join(',')

async function reuseTests(): Promise<void> {
  out('\n1. a recent good audit is reused')
  const r = rig([goodAudit(id(1), URL_, '2026-11-14', { errors: 2, noindex: 1 })])
  const got = await run(r)
  check(got.state === 'ok' && got.evidence.reused && got.evidence.auditedOn === '2026-11-14' && got.evidence.pages === 48, '2-day-old 48-page audit: reused, dated 2026-11-14')
  check(r.fake.count('run_site_audit') === 0, 'run_site_audit is NOT called', tools(r))
  check(tools(r) === 'list_site_audits,get_audit_status,get_audit_pages,get_audit_issues', 'only the free list and the three reads were called')
  check(r.web.requests.length === 0 && r.sleeps.length === 0, 'no HTTP request and no polling for a reused audit')
  const e = got.state === 'ok' ? got.evidence : null
  check(e?.issues?.critical === 1 && e.issues.warning === 2 && e.issues.notice === 1, 'issue counts by severity (info is notice)')
  check(e?.inSitemap.pages === 48 && e.inSitemap.httpErrors === 2 && e.inSitemap.notIndexable === 1, 'sitemap cross-check: 2 HTTP errors and 1 not indexable among 48 listed pages')
  const calls = readCalls(r.dir)
  const bad = collectSources(e).filter(s => !matches(s, calls))
  check(e !== null && collectSources(e).length === 2 && bad.length === 0, 'every audit source (get_audit_pages, get_audit_issues) matches a saved call')
  check(auditNotes(got, { status: 'ok', pagesFetched: 48, urlsInSitemap: 50 }, RUN).some(n => /reused \(2 days old\)/.test(n)), 'caveat says the audit was reused and how old')
  for (const [date, expectReuse] of [['2026-11-12', true], ['2026-11-11', false]] as const) {
    const b = rig([goodAudit(id(1), URL_, date)])
    await run(b)
    check((b.fake.count('run_site_audit') === 0) === expectReuse, `age ${expectReuse ? '4 days (the limit): reused' : '5 days: a new audit'}`)
  }
}

async function newRunTests(): Promise<void> {
  out('\n2. an old audit: one new audit, polled')
  const r = rig([goodAudit(id(1), URL_, '2026-11-10')], {}, url => goodAudit(id(2), url, RUN, { runningPolls: 2 }))
  const got = await run(r)
  const start = r.fake.log.find(l => l.tool === 'run_site_audit')
  check(r.fake.count('run_site_audit') === 1 && start?.args.url === URL_ && start.args.maxPages === 50 && start.args.renderJavaScript === true && start.args.runLighthouse === false && start.args.projectId === 'proj-1', 'one run_site_audit: 50 pages, JavaScript rendered, no Lighthouse, on the reachable origin')
  check(r.fake.count('get_audit_status') === 3 && r.sleeps.join() === '5000,5000,10000', 'polled get_audit_status until completed (2 running, 1 done), waiting 5 s, 5 s, 10 s', `${r.fake.count('get_audit_status')} polls`)
  check(got.state === 'ok' && !got.evidence.reused && got.evidence.auditedOn === RUN && got.evidence.url === URL_, 'new audit: reused false, dated the run date')
  check(r.fake.count('get_audit_pages') === 1 && r.fake.count('get_audit_issues') === 1, 'pages and issues read once after it completed')
  const calls = readCalls(r.dir)
  check(got.state === 'ok' && collectSources(got.evidence).every(s => matches(s, calls)), 'a new audit traces to its saved calls too')
  check(calls.filter(c => c.tool === 'get_audit_status').length === 3, 'every poll is saved in calls.json (the memo does not swallow repeats)')

  out('\n3. a 1-page failed audit is not reusable')
  const t = rig([failedAudit(id(1), URL_, '2026-11-10')], {}, url => goodAudit(id(2), url, RUN))
  const gt = await run(t)
  check(t.fake.count('run_site_audit') === 1 && gt.state === 'ok' && !gt.evidence.reused, 'only a 1-page audit older than the window exists: not reused, a new audit runs (a recent one blocks it: checkHardening10Audit)')
  check(t.fake.count('get_audit_pages') === 1, 'the failed audit was never read')
  const u = rig([failedAudit(id(1), URL_, '2026-11-15'), goodAudit(id(2), URL_, '2026-11-14')])
  const gu = await run(u)
  check(gu.state === 'ok' && gu.evidence.auditId === id(2) && gu.evidence.reused && u.fake.count('run_site_audit') === 0, 'a newer failed audit is skipped; the older good one within 4 days is reused')

  out('\n4. the new audit also fails')
  const f = rig([failedAudit(id(1), URL_, '2026-11-10')], {}, url => failedAudit(id(2), url, RUN))
  const gf = await run(f)
  check(gf.state === 'failed' && /1 page/.test(gf.reason) && /not a clean site/.test(gf.reason), 'state failed, reason says 1 page and not a clean site', gf.state === 'failed' ? gf.reason : '')
  check(f.fake.count('run_site_audit') === 1 && f.fake.count('get_audit_issues') === 0, 'one paid run, no issue read, no second attempt')
  const note = auditNotes(gf, null, RUN)[0] ?? ''
  check(/did not read the site/.test(note) && /not a clean result/.test(note), 'page 9 caveat: honest unavailable audit evidence, never clean', note)
}

async function guardTests(): Promise<void> {
  out('\n5. the guard around run_site_audit')
  const r = rig([], { paid: undefined })
  const got = await run(r)
  check(got.state === 'unavailable' && /not allowed/.test(got.reason) && r.fake.count('run_site_audit') === 0, 'allowPaidAudit closed (no window): the stage is refused and nothing is sent', got.state === 'ok' ? '' : got.reason)
  const s = rig([]).session
  const refused = await s.callStructured('run_site_audit', { url: URL_ }).then(() => false, e => e instanceof ForbiddenTool)
  check(refused, 'a direct run_site_audit on a session with the window closed throws ForbiddenTool')
  const inWindow = await s.withPaidAudit(true, () => s.callStructured('delete_site_audit', { auditId: id(1) })).then(() => false, e => e instanceof ForbiddenTool)
  check(inWindow, 'delete_site_audit stays forbidden even with the paid window open')
  const closed = await s.withPaidAudit(false, () => s.callStructured('run_site_audit', { url: URL_ })).then(() => false, e => e instanceof ForbiddenTool)
  const afterRun = rig([])
  await afterRun.session.withPaidAudit(true, () => afterRun.session.callStructured('run_site_audit', { url: URL_ }))
  const again = await afterRun.session.callStructured('run_site_audit', { url: `${URL_}x` }).then(() => false, e => e instanceof ForbiddenTool)
  check(closed && again, 'withPaidAudit(false) opens nothing, and the window closes after the call')
  check(!allowsNewAudit(parseRunConfig({ company: { name: 'x', url: 'https://x.example' } }), false) && allowsNewAudit(parseRunConfig({ company: { name: 'x', url: 'https://x.example' } }), true) && !allowsNewAudit(parseRunConfig({ company: { name: 'x', url: 'https://x.example' }, allowNewAudit: false }), true), 'config: a new audit is allowed in a live run by default, never in a dry run, never when allowNewAudit is false')

  out('\n6. other cases')
  const n = rig([goodAudit(id(1), URL_, '2026-11-15')], { allowNew: false })
  const old = rig([goodAudit(id(1), URL_, '2026-11-01')], { allowNew: false })
  const go = await run(old)
  check(go.state === 'not-run' && /not allowed/.test(go.reason) && old.fake.count('run_site_audit') === 0, 'no recent audit and a new one is not allowed: not-run with the reason, nothing paid')
  check((await run(n)).state === 'ok', 'allowNew false still reuses a recent audit')
  const www = rig([goodAudit(id(1), 'https://www.clinic.test/', '2026-11-15'), goodAudit(id(2), 'https://other.test/', '2026-11-16')])
  const gw = await run(www)
  check(gw.state === 'ok' && gw.evidence.auditId === id(1), 'an audit of the www twin counts, an audit of another host does not')
  const broken = rig([], {})
  broken.fake.transport = async () => ({ text: 'something unexpected', structured: { weird: true } })
  const bs = new RunSession({ runDir: broken.dir, transport: broken.fake.transport, projectId: 'p', maxCalls: 10 })
  const gb = await collectSiteAudit({ ...broken.ctx, session: bs }, { ...broken.opts, paid: fn => bs.withPaidAudit(true, fn) })
  check(gb.state === 'unavailable' && /could not be read/.test(gb.reason), 'an unreadable list is not "no audit": nothing is started on a guess')
  const slow = rig([], { pollLimitMs: 30_000 }, url => goodAudit(id(3), url, RUN, { runningPolls: 99 }))
  const gs = await run(slow)
  check(gs.state === 'unavailable' && /did not finish/.test(gs.reason) && slow.fake.count('get_audit_status') === pollWaits(30_000).length, 'an audit that never finishes ends as unavailable after the poll limit', gs.state === 'ok' ? '' : gs.reason)
  const cut = rig([], {}, url => goodAudit(id(4), url, RUN), {})
  const gc = await run(cut)
  const cutStart = cut.fake.log.find(l => l.tool === 'run_site_audit')
  check(gc.state === 'ok' && cut.fake.count('run_site_audit') === 1 && cutStart?.args.url === URL_, 'our server reaches the site on no origin: the audit is still sent to OpenSEO, on the company address')
  const hidden = rig([], { isPublic: async () => false }, url => goodAudit(id(5), url, RUN))
  const gh = await run(hidden)
  check(gh.state === 'unavailable' && /public address/.test(gh.reason) && hidden.fake.count('run_site_audit') === 0, 'a host that is not a public address: no audit is sent, the reason says so')
  const mixed = rig([], { isPublic: async h => h.startsWith('www.') }, url => goodAudit(id(6), url, RUN), {})
  await run(mixed)
  check(mixed.fake.log.find(l => l.tool === 'run_site_audit')?.args.url === 'https://www.clinic.test/', 'only the www host is public and nothing answers: the audit goes to the public host')
  const fb = rig([], {}, undefined, { 'https://www.clinic.test': okSite })
  await run(fb)
  check(fb.fake.log.find(l => l.tool === 'run_site_audit')?.args.url === 'https://www.clinic.test/', 'apex resets, www answers: run_site_audit gets the www URL')
}

function pureTests(): void {
  out('\n7. plan, parsing and notes')
  const cfg = parseRunConfig({ company: { name: 'x', url: 'https://x.example' } })
  const unknown = planRun(cfg, 90)
  const paid = unknown.steps.find(s => s.tool === 'run_site_audit')
  check(cfg.reuseAuditDays === 4 && unknown.steps.some(s => s.tool === 'list_site_audits' && s.credits === 0) && paid?.credits === null && paid.note.includes('unknown until live'), 'dry-run plan: free list_site_audits, paid run_site_audit with credits not stated, "unknown until live"')
  check(formatPlan(unknown).some(l => l.includes('run_site_audit') && l.includes('credits not stated')), 'the printed plan says "credits not stated" for run_site_audit')
  check(!planRun(cfg, 90, 'reuse').steps.some(s => s.tool === 'run_site_audit' && s.calls > 0), 'forecast reuse: no run_site_audit call planned')
  check(planRun(cfg, 90, 'run').steps.find(s => s.tool === 'run_site_audit')?.calls === 1, 'forecast run: one run_site_audit planned')
  check(!planRun(parseRunConfig({ company: { name: 'x', url: 'https://x.example' }, allowNewAudit: false }), 90).steps.some(s => s.tool === 'run_site_audit' && s.calls > 0), 'allowNewAudit false: no paid call planned')
  const c = creditsFromCalls([{ tool: 'list_site_audits', args: {}, ok: true }, { tool: 'get_audit_pages', args: {}, ok: true }, { tool: 'run_site_audit', args: {}, ok: true }])
  check(c.notStated.join() === 'run_site_audit', 'cost readback: the audit reads are free, only run_site_audit is "not stated"')
  const list = [{ id: id(1), url: URL_, status: 'completed', pages: 48, date: '2026-11-14' }, { id: id(2), url: URL_, status: 'completed', pages: 1, date: '2026-11-15' }, { id: id(3), url: URL_, status: 'running', pages: 20, date: '2026-11-16' }]
  check(reusable(list, DOMAIN).map(a => a.id).join() === id(1), 'reusable(): completed, 5+ pages, same host, newest first')
  const text = parseAuditList({ structured: undefined, text: `Audits:\n- ${id(1)} https://${DOMAIN}/ completed 48 pages 2026-11-14\n- ${id(2)} https://${DOMAIN}/ failed 1 page 2026-11-15` })
  check(text?.length === 2 && text[0].pages === 48 && text[0].date === '2026-11-14' && text[1].status === 'failed', 'a plain-text list is read when there is no structured content')
  check(parseAuditList({ structured: undefined, text: 'No site audits yet.' })?.length === 0 && parseAuditList({ structured: undefined, text: 'garbled' }) === null, '"no audits" is an empty list, garbled text is unreadable (null)')
  const ok: AuditResult = { state: 'ok', rowsRead: 200, evidence: { auditId: id(1), url: URL_, auditedOn: '2026-11-14', reused: false, pages: 300, issues: null, inSitemap: { pages: 200, httpErrors: 3, notIndexable: 0 }, source: { tool: 'get_audit_pages', query: id(1), at: NOW } } }
  const notes = auditNotes(ok, { status: 'ok', pagesFetched: 118, urlsInSitemap: 118 }, RUN)
  check(notes.length === 2 && /read 300 pages and our crawl read 118/.test(notes[0]) && /3 sitemap pages with an HTTP error/.test(notes[1]) && /first 200 of 300/.test(notes[1]), 'notes: page count difference and the flagged sitemap pages (with the row cap)')
  check(auditNotes(ok, null, RUN)[0].includes('could not read the site'), 'a good audit with our own crawl failed: said, and not shown')
}

async function main(): Promise<number> {
  await reuseTests()
  await newRunTests()
  await guardTests()
  pureTests()
  await originTests(check, out)
  out(failures() ? `\nFAIL ${failures()} check(s)` : '\nPASS')
  return failures() ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
