import fs from 'node:fs'
import { collectSiteAudit } from '../report/collect/siteAudit'
import type { AuditContext, AuditOptions } from '../report/collect/siteAudit'
import type { AuditResult } from '../report/collect/siteAudit/types'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { auditFake, fakeWeb, goodAudit } from './auditFixtures'
import type { FakeAudit } from './auditFixtures'
import { out, tmp } from './failureKit'

// Usage: npx tsx src/scripts/checkHardening4Audit.ts
// The paid OpenSEO site audit under faults (offline, fake transport): a dropped poll is retried once, the audit id is kept
// on every failure, and run_site_audit is never called while an audit that could be reused exists but could not be read.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

const DOMAIN = 'clinic.test'
const URL_ = `https://${DOMAIN}/`
const RUN = '2026-11-16'
const id = (n: number): string => `0000000${n}-aaaa-4000-8000-000000000000`

// Faults for one tool: the first `times` calls throw ('throw') or answer something unreadable ('garbage' / 'empty-pages').
type Fault = { tool: string; mode: 'throw' | 'garbage' | 'empty-pages'; times: number }

interface Rig { fake: ReturnType<typeof auditFake>; run: () => Promise<AuditResult>; dir: string }

function rig(audits: FakeAudit[], faults: Fault[] = [], over: Partial<AuditOptions> = {}): Rig {
  const fake = auditFake(audits, RUN)
  const left = faults.map(f => ({ ...f }))
  const transport: Transport = async (tool, args) => {
    const f = left.find(x => x.tool === tool && x.times > 0)
    if (f) {
      f.times--
      if (f.mode === 'throw') throw new Error('Internal SE Server Error')
      return f.mode === 'garbage' ? { text: '', structured: { junk: true } } : { text: '', structured: { pages: [], total: 50 } }
    }
    return fake.transport(tool, args)
  }
  const dir = tmp('audit4')
  const session = new RunSession({ runDir: dir, transport, projectId: 'proj-1', maxCalls: 80 })
  const web = fakeWeb({ [`https://${DOMAIN}`]: { status: 200, body: 'User-agent: *\nAllow: /' } })
  const opts: AuditOptions = { runDate: RUN, maxAgeDays: 4, allowNew: true, get: web.get, isPublic: async () => true, sleep: async () => undefined, paid: fn => session.withPaidAudit(true, fn), ...over }
  const ctx: AuditContext = { company: { name: 'Clinic', domain: DOMAIN, url: `https://${DOMAIN}` }, locations: [], treatments: [], now: () => new Date().toISOString(), session }
  return { fake, dir, run: () => collectSiteAudit(ctx, opts) }
}

const done = (r: Rig): void => fs.rmSync(r.dir, { recursive: true, force: true })
const reason = (x: AuditResult): string => (x.state === 'ok' ? '' : x.reason)
const auditId = (x: AuditResult): string | undefined => (x.state === 'ok' ? x.evidence.auditId : x.auditId)

async function pollCases(): Promise<void> {
  const once = rig([], [{ tool: 'get_audit_status', mode: 'throw', times: 1 }])
  const a = await once.run()
  check(a.state === 'ok' && once.fake.count('run_site_audit') === 1, `one failed poll is retried: the new audit is read, and paid for once (${a.state}, ${reason(a)})`)
  done(once)

  const junk = rig([], [{ tool: 'get_audit_status', mode: 'garbage', times: 1 }])
  const b = await junk.run()
  check(b.state === 'ok' && junk.fake.count('run_site_audit') === 1, `one unreadable poll is retried (${b.state}, ${reason(b)})`)
  done(junk)

  const dead = rig([], [{ tool: 'get_audit_status', mode: 'throw', times: 99 }])
  const c = await dead.run()
  check(c.state === 'unavailable' && dead.fake.count('run_site_audit') === 1, 'polls that keep failing give up with a reason and never start a second paid audit')
  check(auditId(c) !== undefined, `the failure keeps the started audit id (${auditId(c)})`)
  done(dead)

  const readFails = rig([], [{ tool: 'get_audit_pages', mode: 'throw', times: 99 }])
  const d = await readFails.run()
  check(d.state === 'unavailable' && auditId(d) !== undefined && readFails.fake.count('run_site_audit') === 1, `a new audit whose pages cannot be read keeps its id (${auditId(d)})`)
  done(readFails)
}

async function reuseCases(): Promise<void> {
  const reusable = (): FakeAudit[] => [goodAudit(id(1), URL_, '2026-11-14', { pages: 50 })]
  const cases: Array<[string, Fault[]]> = [
    ['its pages come back in an unknown shape', [{ tool: 'get_audit_pages', mode: 'garbage', times: 99 }]],
    ['its page list comes back empty although it read 50 pages', [{ tool: 'get_audit_pages', mode: 'empty-pages', times: 99 }]],
    ['its status cannot be read', [{ tool: 'get_audit_status', mode: 'throw', times: 99 }]],
    ['its pages call throws', [{ tool: 'get_audit_pages', mode: 'throw', times: 99 }]],
  ]
  for (const [name, faults] of cases) {
    const r = rig(reusable(), faults)
    const got = await r.run()
    check(r.fake.count('run_site_audit') === 0, `a reusable audit exists but ${name}: NO paid audit is started`)
    check(got.state === 'unavailable' && reason(got).includes(id(1)), `... and the reason names the audit that could not be read (${got.state}: ${reason(got).slice(0, 90)})`)
    done(r)
  }

  const flaky = rig(reusable(), [{ tool: 'get_audit_pages', mode: 'throw', times: 1 }])
  const f = await flaky.run()
  check(f.state === 'ok' && f.evidence.reused && flaky.fake.count('run_site_audit') === 0, 'a single dropped read of a reusable audit is retried and the audit is reused')
  done(flaky)

  const bad = rig([goodAudit(id(2), URL_, '2026-11-14', { allFetchErrors: true })])
  const b = await bad.run()
  check(b.state === 'ok' && bad.fake.count('run_site_audit') === 1, 'an audit that was read and truly failed to fetch the site is still replaced by one new audit')
  done(bad)

  const running = rig([goodAudit(id(3), URL_, RUN, { status: 'running' })])
  const r = await running.run()
  check(running.fake.count('run_site_audit') === 0 && r.state === 'unavailable' && auditId(r) === id(3), 'an audit of this site still running today is waited on, not paid for a second time')
  done(running)
}

async function main(): Promise<void> {
  await pollCases()
  await reuseCases()
  out(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(f => `  - ${f}`).join('\n')}` : '\nPASS all checks')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
