import fs from 'node:fs'
import { collectSiteAudit } from '../report/collect/siteAudit'
import type { AuditContext, AuditOptions } from '../report/collect/siteAudit'
import type { AuditResult } from '../report/collect/siteAudit/types'
import { RunSession } from '../report/run/session'
import { auditFake, failedAudit, fakeWeb, goodAudit } from './auditFixtures'
import type { AuditFake, FakeAudit, FakeWeb } from './auditFixtures'
import { makeCheck, out, tmp } from './auditCheckKit'

// Usage: npx tsx src/scripts/checkHardening10Audit.ts
// A paid OpenSEO site audit is not started when it cannot pay off (offline, fake transport and fake web):
//   - the home page links to no other page and no sitemap lists one: a paid crawl would read one page;
//   - an audit of this site inside the reuse window already read 1 page or failed: another would likely do the same.
// A site with navigation links, and a past audit of 5 or more pages, work as before.

const { check, failures } = makeCheck()
const DOMAIN = 'honey.test'
const ORIGIN = `https://${DOMAIN}`
const URL_ = `${ORIGIN}/`
const RUN = '2026-11-16'
const id = (n: number): string => `0000000${n}-aaaa-4000-8000-000000000000`
const robots = { status: 200, body: 'User-agent: *\nAllow: /' }
const html = (body: string): { status: number; body: string; contentType: string } => ({ status: 200, contentType: 'text/html', body: `<html><head><title>Home</title></head><body>${body}</body></html>` })
const NAV = '<nav><a href="/about/">About</a> <a href="/services/">Services</a> <a href="/contact/">Contact</a></nav>'
const ONE_PAGE = '<h1>Bee removal</h1><p>Call us.</p>'
const REASON_ONE_PAGE = 'The home page links to no other page, so a paid crawl would read one page.'

interface Rig { fake: AuditFake; web: FakeWeb; dir: string; run: () => Promise<AuditResult> }

function rig(audits: FakeAudit[], paths: Record<string, { status: number; body?: string; contentType?: string }> = {}, over: Partial<AuditOptions> = {}): Rig {
  const fake = auditFake(audits, RUN)
  const dir = tmp('audit10')
  const session = new RunSession({ runDir: dir, transport: fake.transport, projectId: 'proj-1', maxCalls: 80 })
  const web = fakeWeb({ [ORIGIN]: robots }, paths)
  const opts: AuditOptions = { runDate: RUN, maxAgeDays: 4, allowNew: true, get: web.get, isPublic: async () => true, sleep: async () => undefined, paid: fn => session.withPaidAudit(true, fn), ...over }
  const ctx: AuditContext = { company: { name: 'Honey', domain: DOMAIN, url: ORIGIN }, locations: [], treatments: [], now: () => new Date().toISOString(), session }
  return { fake, web, dir, run: () => collectSiteAudit(ctx, opts) }
}

const done = (r: Rig): void => fs.rmSync(r.dir, { recursive: true, force: true })
const reason = (x: AuditResult): string => (x.state === 'ok' ? '' : x.reason)
const paid = (r: Rig): number => r.fake.count('run_site_audit')

async function oneCase(name: string, body: string, expectPaid: number, extra: Record<string, { status: number; body?: string; contentType?: string }> = {}): Promise<void> {
  const r = rig([], { [URL_]: html(body), ...extra })
  const got = await r.run()
  check(paid(r) === expectPaid, `${name}: ${expectPaid} run_site_audit call${expectPaid === 1 ? '' : 's'}`, `${paid(r)} calls, ${got.state}`)
  if (expectPaid === 0) check(got.state === 'not-run' && reason(got) === REASON_ONE_PAGE, `${name}: recorded as not-run with the plain reason`, reason(got))
  else check(got.state === 'ok', `${name}: the audit ran and was read`, `${got.state} ${reason(got)}`)
  done(r)
}

async function homePageCases(): Promise<void> {
  out('\n1. the home page decides')
  const one = rig([], { [URL_]: html(ONE_PAGE) })
  const got = await one.run()
  check(paid(one) === 0 && got.state === 'not-run' && reason(got) === REASON_ONE_PAGE, '(a) a home page with no links: zero run_site_audit calls, the reason is recorded', `${paid(one)} calls, ${got.state}: ${reason(got)}`)
  check(one.fake.count('list_site_audits') === 1 && one.fake.log.length === 1, '(f) only the free list was asked of OpenSEO: no status, pages or issues reads, nothing paid')
  check(one.web.requests.includes(URL_), 'the home page was fetched through the same getter')
  done(one)

  const nav = rig([], { [URL_]: html(NAV) })
  const n = await nav.run()
  check(paid(nav) === 1 && n.state === 'ok' && !n.evidence.reused, '(b) a home page with nav links: one audit runs and is read', `${paid(nav)} calls, ${n.state}`)
  check(nav.fake.count('get_audit_pages') === 1 && nav.fake.count('list_site_audits') === 1, '(f) the nav site: one list, one pages read')
  done(nav)

  const noise = '<a href="#top">Top</a><a href="mailto:a@b.test">Mail</a><a href="tel:+15551234567">Call</a><a href="/logo.png">Logo</a><a href="/menu.pdf">Menu</a><a href="/">Home</a><a href="https://honey.test/">Home again</a><a href="https://facebook.com/honey">Facebook</a><a href="javascript:void(0)">x</a><a href="/#about">About</a>'
  await oneCase('links that are anchors, mailto, tel, assets, the page itself and other hosts', noise, 0)
  await oneCase('a single internal link', '<a href="/contact/">Contact</a><a href="/contact/#form">Form</a>', 0)
  await oneCase('two distinct internal links, one of them on the www twin', '<a href="/about/">About</a><a href="https://www.honey.test/contact/">Contact</a>', 1)
  await oneCase('a one-page home with a sitemap that lists other pages', ONE_PAGE, 1, {
    [`${ORIGIN}/sitemap.xml`]: { status: 200, contentType: 'application/xml', body: `<urlset><url><loc>${URL_}</loc></url><url><loc>${ORIGIN}/services/</loc></url></urlset>` },
  })
  await oneCase('a one-page home whose sitemap lists only the home page', ONE_PAGE, 0, {
    [`${ORIGIN}/sitemap.xml`]: { status: 200, contentType: 'application/xml', body: `<urlset><url><loc>${URL_}</loc></url></urlset>` },
  })
  const wall = rig([], { [URL_]: { status: 403, contentType: 'text/html', body: '<html><body>Forbidden</body></html>' } })
  await wall.run()
  check(paid(wall) === 1, 'a home page that answers 403 cannot be judged: the audit is not skipped')
  done(wall)
  const text = rig([])
  await text.run()
  check(paid(text) === 1, 'a home page that is not HTML cannot be judged: the audit is not skipped')
  done(text)
}

async function pastAuditCases(): Promise<void> {
  out('\n2. an earlier audit of this site')
  const thin = rig([failedAudit(id(1), URL_, '2026-11-14')], { [URL_]: html(NAV) })
  const t = await thin.run()
  check(paid(thin) === 0 && t.state === 'not-run' && reason(t) === 'An audit of this site 2 days ago read 1 page; another would likely read the same.', '(c) a 1-page audit 2 days ago: no new audit, the reason says so', `${paid(thin)} calls, ${t.state}: ${reason(t)}`)
  // One home-page request is allowed: it tells a block page from a one-page site, so the reason can say which.
  check(thin.fake.count('get_audit_pages') === 0 && thin.web.requests.length <= 1, '(f) it is decided from the list and one home-page probe: no read of that audit, at most one page fetched')
  done(thin)

  const edge = rig([goodAudit(id(1), URL_, '2026-11-12', { pages: 1 })], { [URL_]: html(NAV) })
  await edge.run()
  check(paid(edge) === 0, 'a 1-page audit exactly 4 days old (the limit) still blocks')
  done(edge)

  const failed = rig([goodAudit(id(1), `https://www.${DOMAIN}/`, '2026-11-15', { status: 'failed' })], { [URL_]: html(NAV) })
  const f = await failed.run()
  check(paid(failed) === 0 && f.state === 'not-run' && /1 day ago/.test(reason(f)) && /failed/.test(reason(f)), 'a failed audit of the www twin 1 day ago blocks, the reason says it failed', reason(f))
  done(failed)

  const old = rig([failedAudit(id(1), URL_, '2026-11-10')], { [URL_]: html(NAV) })
  const o = await old.run()
  check(paid(old) === 1 && o.state === 'ok', '(e) a 1-page audit 6 days old is outside the window: a new audit is allowed', `${paid(old)} calls, ${o.state}`)
  done(old)

  const oldFailed = rig([goodAudit(id(1), URL_, '2026-11-09', { status: 'failed' })], { [URL_]: html(NAV) })
  await oldFailed.run()
  check(paid(oldFailed) === 1, '(e) a failed audit 7 days old does not block a new one')
  done(oldFailed)

  const other = rig([failedAudit(id(1), 'https://other.test/', '2026-11-15')], { [URL_]: html(NAV) })
  await other.run()
  check(paid(other) === 1, 'a 1-page audit of another host does not block')
  done(other)

  const big = rig([goodAudit(id(1), URL_, '2026-11-14', { pages: 24 }), failedAudit(id(2), URL_, '2026-11-15')], { [URL_]: html(ONE_PAGE) })
  const b = await big.run()
  check(paid(big) === 0 && b.state === 'ok' && b.evidence.reused && b.evidence.pages === 24 && b.evidence.auditId === id(1), '(d) a 24-page audit 2 days ago is reused, even beside a newer 1-page one and a one-page home', `${paid(big)} calls, ${b.state}`)
  check(big.web.requests.length === 0, '(f) a reused audit fetches no page')
  done(big)

  const noNew = rig([failedAudit(id(1), URL_, '2026-11-15')], {}, { allowNew: false })
  const nn = await noNew.run()
  check(nn.state === 'not-run' && /not allowed/.test(reason(nn)) && paid(noNew) === 0, 'a run that may not buy an audit keeps today\'s wording')
  done(noNew)
}

async function main(): Promise<number> {
  await homePageCases()
  await pastAuditCases()
  out(failures() ? `\nFAIL ${failures()} check(s)` : '\nPASS')
  return failures() ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
