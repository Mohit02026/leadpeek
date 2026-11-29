import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { OpenSeoResult } from '../services/openseo'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { runReport } from '../report/run/runReport'
import { renderReport } from '../report/render'
import { buildCorpus } from '../report/narrative/corpus'
import { validateNarrative } from '../report/narrative/validate'
import { isOk } from '../report/types'
import type { ReportData } from '../report/types'
import type { CallCache } from '../report/run/callCache'
import { BAD_TEXT, GLOW, dataProblems, instant, out, renderProblems, tmp } from './failureKit'
import type { Row } from './failureKit'
import { fixtureTransport, unreachableSite } from './runFixtures'

// Usage: npx tsx src/scripts/checkFailures.ts [tool] [--render]
// Failure injection over the saved Glow run (offline, no OpenSEO, no Apify, no model). For every OpenSEO tool the
// report uses, the answer is broken one way at a time (provider error, no structured data, empty or wrong-shaped
// data), and the run must still end in a defined state with the rules that always hold:
//   1. it ends (no throw, no hang) as complete or failed, never invalid or pending;
//   2. the call cap holds;
//   3. every section that is unavailable says why, in words;
//   4. the report text has no "undefined", "NaN", "[object" or empty number;
//   5. the fixed template wording passes the same validator the AI text must pass;
//   6. the HTML renders 13 pages from whatever data came back.
// --render also lays the report out in Chrome and reports overflow (slow).


const TOOLS = ['get_business_profile', 'search_serp_locations', 'get_keyword_metrics', 'get_local_serp_results', 'get_serp_results', 'get_local_rank_grid', 'explore_prompt', 'get_backlinks_overview'] as const
const MODES = ['error', 'no-data', 'null', 'empty-object', 'wrong-shape', 'empty-rows'] as const
type Mode = typeof MODES[number]

// The right shape with nothing in it, per tool: what a provider returns when it has no rows.
const EMPTY_ROWS: Record<string, unknown> = {
  get_business_profile: { profile: null }, search_serp_locations: { locations: [] }, get_keyword_metrics: { keywords: [] },
  get_local_serp_results: { results: [] }, get_serp_results: { results: [] }, get_local_rank_grid: { status: 'completed', grid: [] },
  explore_prompt: { results: [] }, get_backlinks_overview: {},
}

function broken(mode: Mode, tool: string): OpenSeoResult {
  switch (mode) {
    case 'error': throw new Error('Internal SE Server Error. The data provider is temporarily unavailable; this is not a problem with the request.')
    case 'no-data': return { text: 'ok', structured: undefined }
    case 'null': return { text: '', structured: null }
    case 'empty-object': return { text: '', structured: {} }
    case 'wrong-shape': return { text: '', structured: { results: 'none', keywords: 7, profile: [], locations: {} } }
    case 'empty-rows': return { text: '', structured: EMPTY_ROWS[tool] ?? {} }
  }
}

function faulty(tool: string, mode: Mode, log: string[]): Transport {
  const real = fixtureTransport(log)
  return async (t, args) => (t === tool ? broken(mode, tool) : real(t, args))
}


async function scenario(tool: string, mode: Mode): Promise<Row> {
  const dir = tmp(`${tool}-${mode}`)
  const log: string[] = []
  const session = new RunSession({ runDir: dir, transport: faulty(tool, mode, log), projectId: 'fixture', maxCalls: 90 })
  const t0 = Date.now()
  const problems: string[] = []
  let status = 'threw'
  try {
    const guard = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('did not finish in 120 s (hang)')), 120_000))
    const r = await Promise.race([runReport(GLOW, { session, runDir: dir, narrativeMode: 'template', auditSleep: instant, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16' }), guard])
    status = r.status
    if (r.status === 'complete') problems.push(...dataProblems(r.data), ...renderProblems(r.data))
    else if (r.status === 'failed') { if (r.reason.trim().length < 12) problems.push('failed with no usable reason') }
    else problems.push(r.status === 'invalid' ? `data failed its own checks: ${r.issues.slice(0, 3).join(' | ')}` : `ended as ${r.status}`)
  } catch (e) {
    problems.push(`the run threw: ${e instanceof Error ? e.message : String(e)}`)
  }
  if (session.spent() > 90) problems.push(`spent ${session.spent()} calls, above the cap of 90`)
  fs.rmSync(dir, { recursive: true, force: true })
  return { name: `${tool} / ${mode}`, problems, status, ms: Date.now() - t0 }
}

// The call cache failing in every way a database can: down, slow, answering with rows that are not what was stored.
const never = <T>(): Promise<T> => new Promise<T>(() => undefined)
const CACHE_FAULTS: Record<string, CallCache> = {
  'cache down': { get: () => Promise.reject(new Error('connection refused')), put: () => Promise.reject(new Error('connection refused')) },
  'cache hangs on read': { get: () => never(), put: () => Promise.resolve() },
  'cache hangs on write': { get: () => Promise.resolve(null), put: () => never() },
  'cache returns junk rows': { get: () => Promise.resolve({ result: { text: 'x', structured: { junk: [1, 2, 3] } }, cachedAt: '2026-11-20T00:00:00.000Z' }), put: () => Promise.resolve() },
  'cache returns empty rows': { get: () => Promise.resolve({ result: { text: '', structured: undefined }, cachedAt: '2026-11-20T00:00:00.000Z' }), put: () => Promise.resolve() },
  'cache returns a bad date': { get: () => Promise.resolve({ result: { text: '', structured: {} }, cachedAt: 'not a date' }), put: () => Promise.resolve() },
}

async function cacheScenario(name: string, cache: CallCache): Promise<Row> {
  const dir = tmp('cache')
  const session = new RunSession({ runDir: dir, transport: fixtureTransport([]), projectId: 'fixture', maxCalls: 90, cache })
  const t0 = Date.now()
  const problems: string[] = []
  let status = 'threw'
  try {
    const guard = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('did not finish in 60 s (hang)')), 60_000))
    const r = await Promise.race([runReport(GLOW, { session, runDir: dir, narrativeMode: 'template', auditSleep: instant, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16' }), guard])
    status = r.status
    if (r.status === 'complete') problems.push(...dataProblems(r.data), ...renderProblems(r.data))
    else if (r.status !== 'failed') problems.push(`ended as ${r.status}`)
  } catch (e) { problems.push(`the run threw: ${e instanceof Error ? e.message : String(e)}`) }
  fs.rmSync(dir, { recursive: true, force: true })
  return { name, problems, status, ms: Date.now() - t0 }
}

interface Regression { name: string; transport: (log: string[]) => Transport; expect: (r: Awaited<ReturnType<typeof runReport>>, log: string[], waits: number[]) => string[] }

// Real bugs this suite found or that production showed once; each keeps the bug from coming back.
const REGRESSIONS: Regression[] = [
  {
    name: 'grid answers "processing" first, the poll completes it',
    transport: log => {
      const real = fixtureTransport(log)
      const seen = new Set<string>()
      return async (tool, args) => {
        if (tool !== 'get_local_rank_grid') return real(tool, args)
        const key = JSON.stringify(args)
        if (!seen.has(key)) { seen.add(key); return { text: '', structured: { status: 'processing', retryAfterSeconds: 1, grid: [] } } }
        return real(tool, args)
      }
    },
    expect: r => (r.status === 'complete' && r.data.grids.status === 'ok' ? [] : [`grids were ${r.status === 'complete' ? r.data.grids.status : r.status}: the second call was answered from memory instead of reaching the provider`]),
  },
  {
    name: 'a final grid answer with no grid is not waited on',
    transport: log => { const real = fixtureTransport(log); return async (t, a) => (t === 'get_local_rank_grid' ? { text: '', structured: { status: 'completed', grid: [] } } : real(t, a)) },
    expect: (_r, _log, waits) => (waits.length === 0 ? [] : [`waited ${waits.length} times (${waits.join(', ')} ms) for an answer that cannot change`]),
  },
  {
    name: 'a rejected answer shape never puts schema JSON in the report',
    transport: log => { const real = fixtureTransport(log); return async (t, a) => (t === 'get_local_serp_results' ? { text: '', structured: {} } : real(t, a)) },
    expect: r => (r.status === 'complete' ? dataProblems(r.data).filter(p => p.startsWith('caveats') || p.startsWith('narrative')).concat(renderProblems(r.data)) : [`ended as ${r.status}`]),
  },
]

async function regression(c: Regression): Promise<Row> {
  const dir = tmp('reg')
  const log: string[] = []
  const session = new RunSession({ runDir: dir, transport: c.transport(log), projectId: 'fixture', maxCalls: 90 })
  const t0 = Date.now()
  let problems: string[] = []
  let status = 'threw'
  const waits: number[] = []
  try {
    const r = await runReport(GLOW, { session, runDir: dir, narrativeMode: 'template', auditSleep: async ms => { waits.push(ms) }, get: unreachableSite, openLinks: null, skipRender: true, runDate: '2026-11-16' })
    status = r.status
    problems = c.expect(r, log, waits)
  } catch (e) { problems = [`the run threw: ${e instanceof Error ? e.message : String(e)}`] }
  fs.rmSync(dir, { recursive: true, force: true })
  return { name: c.name, problems, status, ms: Date.now() - t0 }
}

async function main(): Promise<number> {
  const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null
  const tools = TOOLS.filter(t => !only || t === only)
  const rows: Row[] = []
  for (const tool of tools) for (const mode of MODES) {
    const row = await scenario(tool, mode)
    rows.push(row)
    out(`${row.problems.length ? 'FAIL' : 'ok  '} ${row.name.padEnd(42)} ${row.status.padEnd(9)} ${String(row.ms).padStart(5)} ms`)
    row.problems.forEach(p => out(`       - ${p}`))
  }
  if (!only) for (const [name, cache] of Object.entries(CACHE_FAULTS)) {
    const row = await cacheScenario(name, cache)
    rows.push(row)
    out(`${row.problems.length ? 'FAIL' : 'ok  '} ${row.name.padEnd(60)} ${row.status.padEnd(9)} ${String(row.ms).padStart(5)} ms`)
    row.problems.forEach(p => out(`       - ${p}`))
  }
  if (!only) for (const c of REGRESSIONS) {
    const row = await regression(c)
    rows.push(row)
    out(`${row.problems.length ? 'FAIL' : 'ok  '} ${row.name.padEnd(60)} ${row.status.padEnd(9)} ${String(row.ms).padStart(5)} ms`)
    row.problems.forEach(p => out(`       - ${p}`))
  }
  const bad = rows.filter(r => r.problems.length)
  out(bad.length ? `\nFAIL ${bad.length} of ${rows.length} scenarios` : `\nPASS ${rows.length} scenarios`)
  return bad.length ? 1 : 0
}

void isOk
main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
