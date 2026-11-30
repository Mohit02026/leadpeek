import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'
import pool from '../db/client'
import { parseRunConfig } from '../report/run/config'
import { RunSession } from '../report/run/session'
import { runReport, renderStage } from '../report/run/runReport'
import { Notes, makeRunner } from '../report/run/runner'
import type { Env } from '../report/run/collect'
import type { Rendered } from '../report/run/output'
import type { RunOutcome } from '../report/run/types'
import type { ReportData } from '../report/types'
import { endFailed, keepCollected } from '../services/seoReportRun'
import { loadPartial, PARTIAL_CAP_BYTES } from '../services/seoRunStore'
import { GLOW, instant, out, tmp } from './failureKit'
import { fixtureTransport, unreachableSite } from './runFixtures'

// Usage: npx ts-node --transpile-only src/scripts/checkHardening5Partial.ts
// Offline, no Postgres: a run that fails after it collected keeps the collected sections in seo_reports.partial_json before the
// run folder is deleted. Postgres is replaced by a small in-memory seo_reports; the report pipeline is the real one over the saved
// Glow responses, so the sections that are saved are real ones.

let failures = 0
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? `  (${note})` : ''}`) }
const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))
async function attempt(what: string, fn: () => Promise<void>): Promise<void> {
  try { await fn() } catch (e) { check(false, what, `threw: ${msg(e).slice(0, 160)}`) }
}

interface Row { id: string; status: string; error: string | null; partial_json: unknown }
type Query = (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>>; rowCount: number }>
const rows = new Map<string, Row>()
let breakPartialWrite = false
let partialWrites = 0

// Only the statements the failed-run path sends: failRun, the partial write and the partial read.
const fakeQuery: Query = async (text, values = []) => {
  const id = String(values[0])
  if (/ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS partial_json/i.test(text)) return { rows: [], rowCount: 0 }
  if (/UPDATE seo_reports SET partial_json/i.test(text)) {
    partialWrites++
    if (breakPartialWrite) throw new Error('connection terminated unexpectedly')
    const row = rows.get(id)
    if (!row) return { rows: [], rowCount: 0 }
    row.partial_json = JSON.parse(String(values[1]))
    return { rows: [], rowCount: 1 }
  }
  if (/UPDATE seo_reports SET status='failed'/i.test(text)) {
    const row = rows.get(id)
    if (!row || row.status !== 'running') return { rows: [], rowCount: 0 }
    row.status = 'failed'; row.error = String(values[1])
    return { rows: [], rowCount: 1 }
  }
  if (/SELECT partial_json FROM seo_reports/i.test(text)) {
    const row = rows.get(id)
    return { rows: row ? [{ partial_json: row.partial_json }] : [], rowCount: row ? 1 : 0 }
  }
  throw new Error(`the fake database does not know this statement: ${text.slice(0, 80)}`)
}
;(pool as unknown as { query: Query }).query = fakeQuery

const newRow = (id: string): void => { rows.set(id, { id, status: 'running', error: null, partial_json: null }) }

// A session whose derive step throws once: the capped-run caveat is the first thing derive asks the session for.
class DeriveBomb extends RunSession {
  armed = false
  capHit(): boolean { if (this.armed) { this.armed = false; throw new TypeError('derive exploded: secret-looking detail /srv/app/derive.ts:41') } return super.capHit() }
}

const BASE = { auditSleep: instant, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16', narrativeMode: 'template' } as const
const SECTION_KEYS = ['standing', 'grids', 'otherNames', 'profiles', 'backlinks', 'volumes', 'aiCheck', 'website']

async function deriveFailure(): Promise<RunOutcome> {
  const dir = tmp('derive')
  const session = new DeriveBomb({ runDir: dir, transport: fixtureTransport(), projectId: 'fixture', maxCalls: 90 })
  return runReport(GLOW, { session, runDir: dir, ...BASE, onProgress: p => { if (p.stage === 'derive' && p.state === 'running') session.armed = true } })
}

// What the row said before this change: the outcome's reason on one line, at most 200 characters.
const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, 200)

async function deriveCase(): Promise<void> {
  out('\nA. derive throws after collection')
  let outcome: RunOutcome | null = null
  await attempt('run', async () => { outcome = await deriveFailure() })
  const o = outcome as RunOutcome | null
  check(o !== null && o.status === 'failed', 'the run comes back failed, not thrown', o?.status ?? 'none')
  const collected = o !== null && o.status === 'failed' ? o.collected : undefined
  check(collected !== undefined && SECTION_KEYS.every(k => k in collected), 'the failed outcome carries all eight collected sections')
  check(collected?.standing?.status === 'ok' && collected.grids?.status === 'ok', 'and they are the real collected data (standing and grids are ok)')
  if (o === null || o.status !== 'failed') return
  newRow('r-derive')
  await endFailed('r-derive', o, [], 7)
  const row = rows.get('r-derive')
  check(row?.status === 'failed' && row.error === oneLine(o.reason), 'the row is failed with the same message as before this change', `${row?.status} / ${row?.error}`)
  const saved = await loadPartial('r-derive')
  const savedSections = (saved?.sections ?? {}) as Record<string, { status?: string }>
  check(saved !== null && SECTION_KEYS.every(k => k in savedSections), 'loadPartial returns every collected section')
  check(savedSections.standing?.status === 'ok', 'the saved standing section matches what was collected')
  check(saved !== null && saved.omitted.length === 0 && saved.status === 'failed', 'nothing omitted, status recorded as failed')
  check(!JSON.stringify(saved).includes('derive.ts'), 'the stored partial holds no error text, only sections')
}

async function finishThrows(): Promise<void> {
  out('\nA2. something after collection throws out of the finish step')
  const dir = tmp('finish')
  fs.mkdirSync(path.join(dir, 'data.partial.json'))
  const session = new RunSession({ runDir: dir, transport: fixtureTransport(), projectId: 'fixture', maxCalls: 90 })
  let o: RunOutcome | null = null
  let error = ''
  try { o = await runReport(GLOW, { session, runDir: dir, auditSleep: instant, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16', narrative: { mode: 'handoff' } }) } catch (e) { error = msg(e) }
  check(o !== null && o.status === 'failed', 'a throw after collection is a failed outcome, not a rejected run', o ? o.status : `threw: ${error.slice(0, 100)}`)
  check(o !== null && o.status === 'failed' && /could not be finished/.test(o.reason) && !/EISDIR|data.partial/.test(o.reason), 'with a generic reason, no internal text', o && o.status === 'failed' ? o.reason : '')
  check(o !== null && o.status === 'failed' && o.collected?.standing?.status === 'ok', 'and the collected sections ride along')
}

const NO_LOCATIONS = parseRunConfig({ company: { name: 'glowmedspa.com', url: 'https://glowmedspa.com' }, locations: [] })

async function beforeCollection(): Promise<void> {
  out('\nB. failure before any collection')
  const dir = tmp('early')
  const session = new RunSession({ runDir: dir, transport: fixtureTransport(), projectId: 'fixture', maxCalls: 90 })
  const boom = (): never => { throw new TypeError('getter blew up') }
  let o: RunOutcome | null = null
  await attempt('run', async () => { o = await runReport(NO_LOCATIONS, { session, runDir: dir, ...BASE, get: boom as never }) })
  const r = o as RunOutcome | null
  check(r !== null && r.status === 'failed', 'the run comes back failed', r?.status ?? 'none')
  check(r !== null && r.status === 'failed' && r.collected === undefined, 'a failure before collection has no collected field')
  newRow('r-early')
  const before = partialWrites
  if (r && r.status === 'failed') await attempt('endFailed', () => endFailed('r-early', r, [], 0))
  check(rows.get('r-early')?.status === 'failed', 'the row is still failed')
  check(partialWrites === before && (await loadPartial('r-early')) === null, 'nothing is written and nothing loads back')
}

async function saveThrows(): Promise<void> {
  out('\nC. saving the partial fails')
  const o = await deriveFailure()
  if (o.status !== 'failed') { check(false, 'needs a failed outcome', o.status); return }
  newRow('r-save')
  breakPartialWrite = true
  const writes: string[] = []
  const realWrite = process.stderr.write.bind(process.stderr)
  process.stderr.write = ((chunk: string | Uint8Array): boolean => { writes.push(String(chunk)); return true }) as typeof process.stderr.write
  try { await endFailed('r-save', o, [], 3) } catch (e) { check(false, 'endFailed must not throw when the save fails', msg(e)) } finally { process.stderr.write = realWrite }
  breakPartialWrite = false
  check(rows.get('r-save')?.status === 'failed' && rows.get('r-save')?.error === oneLine(o.reason), 'the original failure is still recorded, with the same message')
  check(writes.some(w => /partial/i.test(w) && /connection terminated/.test(w)), 'the save failure is logged', writes.join('|').slice(0, 120))
  check(!writes.join('').includes('collected'), 'and the log line holds no collected data')
  check((await loadPartial('r-save')) === null, 'nothing was stored')
}

const bigText = (n: number): string => 'x'.repeat(n)

async function oversize(): Promise<void> {
  out('\nD. oversize data is capped')
  const o = await deriveFailure()
  if (o.status !== 'failed' || !o.collected) { check(false, 'needs a failed outcome with collected sections'); return }
  const huge = { ...o.collected, standing: { status: 'ok', blob: bigText(PARTIAL_CAP_BYTES + 5000) } } as unknown as typeof o.collected
  newRow('r-big')
  await attempt('endFailed', () => endFailed('r-big', { ...o, collected: huge }, [], 1))
  const saved = await loadPartial('r-big')
  const bytes = Buffer.byteLength(JSON.stringify(saved ?? {}))
  check(saved !== null && bytes <= PARTIAL_CAP_BYTES, `stored size stays under the cap (${PARTIAL_CAP_BYTES} bytes)`, `${bytes} bytes`)
  check(saved !== null && saved.omitted.includes('standing'), 'the section that did not fit is named in omitted')
  check(saved !== null && 'grids' in (saved.sections as object) && !('standing' in (saved.sections as object)), 'the other sections are kept whole')
}

async function scrubbed(): Promise<void> {
  out('\nE. secrets never reach the row')
  const token = 'tok-live-0123456789abcdef'
  process.env.OPENSEO_MCP_TOKEN = token
  const o = await deriveFailure()
  if (o.status !== 'failed' || !o.collected) { check(false, 'needs a failed outcome with collected sections'); return }
  const tainted = { ...o.collected, website: { status: 'unavailable', reason: `fetch failed with ${token}` } } as unknown as typeof o.collected
  newRow('r-secret')
  await attempt('endFailed', () => endFailed('r-secret', { ...o, collected: tainted }, [], 1))
  delete process.env.OPENSEO_MCP_TOKEN
  check(!JSON.stringify(rows.get('r-secret')?.partial_json).includes(token), 'a token inside a section is removed before it is stored')
}

async function wrongPageCount(data: ReportData, session: RunSession, dir: string): Promise<void> {
  const env = { config: GLOW, located: { meta: [] }, plan: {}, session, o: { session, runDir: dir }, notes: new Notes() } as unknown as Env
  const bad = async (): Promise<Rendered> => ({ html: '', pdf: Buffer.alloc(0), pdfPages: 12, problems: ['the PDF has 12 pages, not 13'], pageProblems: ['the PDF has 12 pages, not 13'] })
  const r = await renderStage(env, makeRunner(), data, bad)
  check(r.status === 'failed' && r.collected?.standing?.status === 'ok' && r.collected.website !== undefined, 'a wrong page count is a failed outcome that still carries the collected sections', r.status)
  const boom = async (): Promise<Rendered> => { throw new Error('No Chrome found') }
  const t = await renderStage(env, makeRunner(), data, boom)
  check(t.status === 'failed' && t.collected?.grids?.status === 'ok', 'a render error is a failed outcome that still carries the collected sections', t.status)
}

async function successUnchanged(): Promise<void> {
  out('\nF. a successful run is unchanged')
  const dir = tmp('ok')
  const session = new RunSession({ runDir: dir, transport: fixtureTransport(), projectId: 'fixture', maxCalls: 90 })
  const o = await runReport(GLOW, { session, runDir: dir, ...BASE })
  check(o.status === 'complete', 'the run completes', o.status)
  check(!('collected' in o), 'a complete outcome has no collected field')
  if (o.status === 'complete') await wrongPageCount(o.data, session, dir)
  newRow('r-ok')
  const before = partialWrites
  await keepCollected('r-ok', o)
  check(partialWrites === before && rows.get('r-ok')?.partial_json === null, 'keepCollected writes nothing for a complete run')
}

async function main(): Promise<number> {
  await attempt('A', deriveCase)
  await attempt('finish throws', finishThrows)
  await attempt('B', beforeCollection)
  await attempt('C', saveThrows)
  await attempt('D', oversize)
  await attempt('E', scrubbed)
  await attempt('F', successUnchanged)
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
