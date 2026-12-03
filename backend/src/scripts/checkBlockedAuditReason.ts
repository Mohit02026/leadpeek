import fs from 'node:fs'
import { collectSiteAudit } from '../report/collect/siteAudit'
import type { AuditContext, AuditOptions } from '../report/collect/siteAudit'
import type { AuditResult } from '../report/collect/siteAudit/types'
import { blockedAuditReason } from '../report/collect/siteAudit/skip'
import { RunSession } from '../report/run/session'
import { auditFake, fakeWeb, goodAudit } from './auditFixtures'
import type { AuditFake, FakeAudit, FakeWeb } from './auditFixtures'
import { makeCheck, out, tmp } from './auditCheckKit'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkBlockedAuditReason.ts </dev/null
// A thin past audit of a site whose home page is a wall (403, 503, a challenge page) says the crawler is blocked,
// not that the site has one page. Only the reason text differs: no audit is started either way.

const { check, failures } = makeCheck()
const DOMAIN = 'honey.test'
const ORIGIN = `https://${DOMAIN}`
const URL_ = `${ORIGIN}/`
const RUN = '2026-11-16'
const id = (n: number): string => `0000000${n}-aaaa-4000-8000-000000000000`
const NAV = '<nav><a href="/about/">About</a> <a href="/services/">Services</a> <a href="/contact/">Contact</a></nav>'
const ORIGINAL = 'An audit of this site 1 day ago read 1 page; another would likely read the same.'
const WALL_403 = 'The site blocks our audit crawler (HTTP 403), so an OpenSEO audit would read only the block page. An audit of this site 1 day ago read 1 page.'
const CHALLENGE_HTML = '<html><head><title>Just a moment...</title></head><body>Checking your browser before accessing the site. Please enable JavaScript and cookies.</body></html>'

type Getter = AuditOptions['get']
type PathBehaviour = { status: number; body?: string; contentType?: string }
interface Rig { fake: AuditFake; web: FakeWeb; dir: string; run: () => Promise<AuditResult> }

function rig(audits: FakeAudit[], paths: Record<string, PathBehaviour> = {}, over: Partial<AuditOptions> = {}): Rig {
  const fake = auditFake(audits, RUN)
  const dir = tmp('blockedAudit')
  const session = new RunSession({ runDir: dir, transport: fake.transport, projectId: 'proj-1', maxCalls: 80 })
  const web = fakeWeb({ [ORIGIN]: { status: 200, body: 'User-agent: *\nAllow: /', contentType: 'text/plain' } }, paths)
  const opts: AuditOptions = { runDate: RUN, maxAgeDays: 4, allowNew: true, get: web.get, isPublic: async () => true, sleep: async () => undefined, paid: fn => session.withPaidAudit(true, fn), ...over }
  const ctx: AuditContext = { company: { name: 'Honey', domain: DOMAIN, url: ORIGIN }, locations: [], treatments: [], now: () => new Date().toISOString(), session }
  return { fake, web, dir, run: () => collectSiteAudit(ctx, opts) }
}

const done = (r: Rig): void => fs.rmSync(r.dir, { recursive: true, force: true })
const reason = (x: AuditResult): string => (x.state === 'ok' ? '' : x.reason)
const paid = (r: Rig): number => r.fake.count('run_site_audit')
const home = (body: string): PathBehaviour => ({ status: 200, contentType: 'text/html', body: `<html><head><title>Home</title></head><body>${body}</body></html>` })
const wall = (status: number): PathBehaviour => ({ status, contentType: 'text/html', body: '<html><body>Forbidden</body></html>' })

async function wallCases(): Promise<void> {
  out('\n1. a thin past audit and a wall on the home page')
  const r = rig([goodAudit(id(1), URL_, '2026-11-15', { pages: 1 })], { [URL_]: wall(403) })
  const got = await r.run()
  check(paid(r) === 0 && got.state === 'not-run', '(1) a 403 home page: no paid call, recorded as not-run', `${paid(r)} calls, ${got.state}`)
  check(reason(got).includes('blocks our audit crawler') && reason(got).includes('HTTP 403') && reason(got).includes('1 day ago'), '(1) the reason names the block, the status and the age', reason(got))
  check(reason(got) === WALL_403, '(1) the reason is the exact wall text', reason(got))
  check(r.web.requests.includes(URL_) && r.web.requests.length === 1, 'the home page is probed once through the getter')
  done(r)

  const ch = rig([goodAudit(id(1), URL_, '2026-11-15', { pages: 1 })], { [URL_]: { status: 200, contentType: 'text/html', body: CHALLENGE_HTML } })
  const c = await ch.run()
  check(paid(ch) === 0 && c.state === 'not-run' && reason(c).includes('challenge') && reason(c).includes('blocks our audit crawler'), '(6) a challenge page with a 200: no paid call, the reason mentions the challenge', reason(c))
  done(ch)

  const failed = rig([goodAudit(id(1), URL_, '2026-11-15', { status: 'failed' })], { [URL_]: wall(403) })
  const f = await failed.run()
  check(paid(failed) === 0 && reason(f) === 'An audit of this site 1 day ago failed; another would likely fail the same.', 'a failed thin audit keeps its existing text even behind a wall', reason(f))
  check(failed.web.requests.length === 0, 'a failed thin audit does not probe the home page')
  done(failed)
}

async function originalCases(): Promise<void> {
  out('\n2. the original message stays where the home page is readable or cannot be probed')
  const readable = rig([goodAudit(id(1), URL_, '2026-11-15', { pages: 1 })], { [URL_]: home(NAV) })
  const a = await readable.run()
  check(paid(readable) === 0 && reason(a) === ORIGINAL, '(2) a home page with links: the original message, exactly', reason(a))
  done(readable)

  const throws: Getter = async () => { throw new Error('getter down') }
  const thrown = rig([goodAudit(id(1), URL_, '2026-11-15', { pages: 1 })], {}, { get: throws })
  const b = await thrown.run()
  check(paid(thrown) === 0 && b.state === 'not-run' && reason(b) === ORIGINAL, '(3) a getter that throws: the original message, exactly', reason(b))
  done(thrown)
}

async function normalPathCases(): Promise<void> {
  out('\n3. no thin past audit: the wall does not change the path')
  const r = rig([], { [URL_]: wall(403) })
  const got = await r.run()
  check(paid(r) === 1, '(4) no past audit and a 403 home page: the audit is not skipped', `${paid(r)} calls, ${got.state}`)
  check(!reason(got).includes('blocks our audit crawler'), '(4) no wall reason is recorded on the normal path', reason(got))
  done(r)

  const nav = rig([], { [URL_]: home(NAV) })
  await nav.run()
  check(nav.web.requests.filter(u => u === URL_).length === 1, 'the normal path fetches the home page once, in the pre-check only')
  done(nav)
}

function reasonText(): void {
  out('\n4. the reason text')
  const exact = blockedAuditReason(403, '1 day ago')
  check(exact === 'The site blocks our audit crawler (HTTP 403), so an OpenSEO audit would read only the block page. An audit of this site 1 day ago read 1 page.', '(5) blockedAuditReason(403, "1 day ago") is the exact string', exact)
  check(blockedAuditReason(null, '2 days ago').includes('challenge'), '(6) a null status names the challenge page')
}

async function main(): Promise<number> {
  await wallCases()
  await originalCases()
  await normalPathCases()
  reasonText()
  out(failures() ? `\nFAIL ${failures()} check(s)` : '\nPASS')
  return failures() ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
