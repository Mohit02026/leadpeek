import fs from 'node:fs'
import path from 'node:path'
import { RunSession } from '../report/run/session'
import { parseRunConfig } from '../report/run/config'
import { runReport, assembleSafely, renderStage } from '../report/run/runReport'
import type { Env } from '../report/run/collect'
import { Notes, makeRunner, sectionOf } from '../report/run/runner'
import type { Rendered } from '../report/run/output'
import type { RunOutcome } from '../report/run/types'
import type { ReportData } from '../report/types'
import { deliverable } from '../services/seoReportRun'
import { GLOW, instant, out, tmp } from './failureKit'
import { fixtureTransport, unreachableSite } from './runFixtures'

// Usage: npx tsx src/scripts/checkHardening1Run.ts
// Offline: failures after the paid collection (a broken scratch file, an assembly or render error, a wrong page count) must come
// back as a section that says why, or as a failed outcome with a reason, never as a throw that discards the report.

let failures = 0
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? `  (${note})` : ''}`) }
const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))

async function attempt(what: string, fn: () => Promise<void>): Promise<void> {
  try { await fn() } catch (e) { check(false, what, `threw: ${msg(e).slice(0, 160)}`) }
}

const BASE = { auditSleep: instant, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16', narrativeMode: 'template' } as const

async function run(prepare: (dir: string) => void): Promise<{ r: RunOutcome | null; error: string; dir: string }> {
  const dir = tmp('run')
  prepare(dir)
  const session = new RunSession({ runDir: dir, transport: fixtureTransport([]), projectId: 'fixture', maxCalls: 90 })
  try { return { r: await runReport(GLOW, { session, runDir: dir, ...BASE }), error: '', dir } } catch (e) { return { r: null, error: msg(e), dir } }
}

async function collectionTests(): Promise<void> {
  out('\nA. a broken scratch file or a failed write does not cost the paid sections (finding 5)')
  await attempt('corrupt audit.json', async () => {
    const { r, error } = await run(dir => fs.writeFileSync(path.join(dir, 'audit.json'), '{ not json'))
    const ok = r !== null && r.status === 'complete' && r.data.standing.status === 'ok'
    check(ok, 'a corrupt audit.json leaves the report complete with the other sections intact', r ? `${r.status}` : `threw: ${error}`)
    check(r !== null && r.status === 'complete' && r.data.meta.caveats.some(c => c.page === 9 && /audit/i.test(c.text)), 'and page 9 says the audit evidence is not available')
  })
  await attempt('corrupt website.json', async () => {
    const { r, error } = await run(dir => { fs.writeFileSync(path.join(dir, 'audit.json'), '{'); fs.writeFileSync(path.join(dir, 'website.json'), '[') })
    const site = r !== null && r.status === 'complete' ? r.data.website : null
    check(site !== null && site.status === 'unavailable' && site.reason.length > 12 && r !== null && r.status === 'complete' && r.data.standing.status === 'ok', 'a corrupt website.json makes the website section unavailable, with a reason, and nothing else', r ? r.status : `threw: ${error}`)
  })
  await attempt('record is a directory', async () => {
    const { r, error } = await run(dir => fs.mkdirSync(path.join(dir, 'narrative-validation.json')))
    check(r !== null && r.status === 'complete', 'a narrative record that cannot be written does not fail the report', r ? r.status : `threw: ${error}`)
  })
  await attempt('identify throws', async () => {
    const dir = tmp('identify')
    const cfg = parseRunConfig({ company: { name: 'glowmedspa.com', url: 'https://glowmedspa.com' }, locations: [] })
    const session = new RunSession({ runDir: dir, transport: fixtureTransport([]), projectId: 'fixture', maxCalls: 90 })
    const boom = (): never => { throw new TypeError('getter blew up') }
    let r: RunOutcome | null = null
    let error = ''
    try { r = await runReport(cfg, { session, runDir: dir, ...BASE, get: boom as never }) } catch (e) { error = msg(e) }
    check(r !== null && r.status === 'failed' && r.reason.length > 12, 'an exception while reading the site identity is a failed outcome with a reason, not a throw', r ? `${r.status}` : `threw: ${error}`)
  })
  await attempt('sectionOf', async () => {
    const s = sectionOf(() => { throw new Error('boom in the builder') })
    check(s.status === 'unavailable' && 'reason' in s && s.reason.length > 12, 'a throw in a section built from collected answers becomes an unavailable section with a reason')
  })
}

function fakeEnv(dir: string): Env {
  const session = new RunSession({ runDir: dir, transport: fixtureTransport([]), projectId: 'fixture', maxCalls: 10 })
  return { config: GLOW, located: { meta: [] }, plan: {}, session, o: { session, runDir: dir }, notes: new Notes() } as unknown as Env
}

const rendered = (over: Partial<Rendered>): Rendered => ({ html: '<p>x</p>', pdf: Buffer.from('%PDF'), pdfPages: 13, problems: [], pageProblems: [], ...over })

async function assembleAndRenderTests(): Promise<void> {
  out('\nB. assembly and render failures (findings 5 and 9)')
  await attempt('assembleSafely', async () => {
    const env = fakeEnv(tmp('assemble'))
    const r = assembleSafely(env, {} as never, '2026-11-16')
    check('reason' in r && r.reason.length > 12, 'a throw while assembling comes back as a reason, not an exception', 'reason' in r ? r.reason.slice(0, 100) : 'no failure')
  })
  const data = {} as ReportData
  const env = fakeEnv(tmp('render'))
  const run = makeRunner()
  await attempt('render throws', async () => {
    const r = await renderStage(env, run, data, async () => { throw new Error('No Chrome or Edge found. Set CHROME_PATH.') })
    check(r.status === 'failed' && r.reason.startsWith('render: ') && /Chrome/.test(r.reason), 'a render error after the narrative is a failed outcome with reason "render: ..."', r.status)
  })
  await attempt('wrong page count', async () => {
    const r = await renderStage(env, run, data, async () => rendered({ pdfPages: 12, pageProblems: ['the PDF has 12 pages, not 13'], problems: ['the PDF has 12 pages, not 13'] }))
    check(r.status === 'failed' && /12 pages, not 13/.test(r.status === 'failed' ? r.reason : ''), 'a PDF that is not 13 pages is never returned as complete', r.status)
  })
  await attempt('overflow only', async () => {
    const r = await renderStage(env, run, data, async () => rendered({ problems: ['page 5 overflow: text runs past the box'] }))
    check(r.status === 'complete' && r.issues.length === 1, 'text overflow on 13 pages stays complete and is listed in issues', r.status)
  })
  await attempt('clean render', async () => {
    const r = await renderStage(env, run, data, async () => rendered({}))
    check(r.status === 'complete' && r.issues.length === 0, 'a clean render is complete with no issues', r.status)
  })
  await attempt('deliverable', async () => {
    const ready = { pdf: Buffer.from('%PDF'), status: 'ready' as const, note: null }
    const wrong = { pdf: Buffer.from('%PDF'), status: 'ready' as const, note: 'The PDF has 12 pages, not 13.' }
    check(deliverable(ready).pdf !== null && deliverable(wrong).pdf === null && deliverable(wrong).status === 'unavailable' && deliverable(wrong).note !== null, 'the server stores a PDF only when it has 13 pages, and keeps the reason otherwise')
  })
}

async function main(): Promise<number> {
  await collectionTests()
  await assembleAndRenderTests()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
