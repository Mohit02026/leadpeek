import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { HandoffPending } from '../ai/pitchJson'
import type { JsonOptions } from '../ai/pitchJson'
import { Facts, LedgerRowSchema } from '../pitch/types'
import type { DesignBrief, EvalFailure, Tier, TrailEntry } from '../pitch/types'
import { direct } from '../pitch/designDirector'
import { loadReferences } from '../pitch/director/library'
import { BuildPending, buildPage } from '../pitch/buildPage'
import { loop, runChecks } from '../pitch/qaLoop'
import type { QaContext, Repair } from '../pitch/qaLoop'
import { makeRepair } from '../pitch/repairPage'
import { floorPage } from '../pitch/floorPage'
import { crawlUrls } from '../pitch/qa/checkFixtures'
import { CachingRenderer } from '../pitch/trial/renderCache'
import { buildTrail, callSizes, finalChecks, loopTrail, rubric } from '../pitch/trial/results'
import type { LedgerRow } from '../pitch/build/types'

// Card C7: the automatic-design trial. Per site, with zero human input:
//   DesignBrief from the C3 replay cache -> buildPage (C4, builder in handoff mode,
//   hero measured by the C5 checks) -> loop(runChecks, AI repair) for at most 3 repair
//   rounds -> floorPage (C6) when the loop still fails.
// Resumable: a pending builder or repair answer stops the site with exit code 2 and
// prints the request paths; answer them and run again. Builder/repair answers live in
// research/pitch-pipeline/trial/{handoff,ai-cache}/<host>/ (only this trial's keys).
// Usage: npx ts-node --transpile-only src/scripts/trial.ts [--only <host>]

const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')
const TRIAL = path.join(ROOT, 'trial')
const AT = '2026-11-14T00:00:00.000Z'
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const arg = (name: string): string | null => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] ?? null : null }

interface Site { host: string; trade: string; city: string; tier: Tier }
const SITES: Site[] = [
  { host: 'www.conwayelectric.com', trade: 'electrician', city: 'Albuquerque', tier: 'B' },
  { host: 'www.trianglecrc.com', trade: 'chiropractor', city: 'Raleigh', tier: 'A' },
  { host: 'www.stephen.photography', trade: 'photographer', city: 'Richmond', tier: 'A' },
]

const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))
const golden = (host: string, file: string): unknown => readJson(path.join(ROOT, 'golden', host, file))
const dirs = (host: string): { cacheDir: string; handoffDir: string } => ({ cacheDir: path.join(TRIAL, 'ai-cache', host), handoffDir: path.join(TRIAL, 'handoff', host) })

// ---------- timing state (wall clock spans the handoff waits) ----------

interface State { startedAt: string; runs: Array<{ at: string; ms: number; outcome: string }>; finishedAt?: string }
const stateFile = (host: string): string => path.join(TRIAL, 'state', `${host}.json`)
function loadState(host: string): State {
  const f = stateFile(host)
  return fs.existsSync(f) ? (readJson(f) as State) : { startedAt: new Date().toISOString(), runs: [] }
}
function saveState(host: string, s: State): void {
  fs.mkdirSync(path.dirname(stateFile(host)), { recursive: true })
  fs.writeFileSync(stateFile(host), JSON.stringify(s, null, 2))
}

// ---------- one site ----------

interface Inputs { facts: Facts; ledger: LedgerRow[]; brief: DesignBrief; json: JsonOptions; ctx: QaContext }

async function inputs(site: Site, renderer: CachingRenderer): Promise<Inputs> {
  const facts = Facts.parse(golden(site.host, 'facts.json'))
  const ledger = z.array(LedgerRowSchema).parse(golden(site.host, 'ledger.json'))
  // C3's briefs are reused as they are: replay only, never a new director call.
  const { brief } = await direct({ facts, ledger, protect: [] }, { trade: site.trade, city: site.city, tier: site.tier }, { json: { mode: 'replay' } })
  fs.writeFileSync(path.join(TRIAL, 'state', `${site.host}.brief.json`), JSON.stringify(brief, null, 2))
  const json: JsonOptions = { mode: 'handoff', ...dirs(site.host) }
  const ctx: QaContext = { facts, ledger, brief, knownUrls: crawlUrls(site.host), renderer, checkCopy: true }
  return { facts, ledger, brief, json, ctx }
}

// The loop catches a throwing repair and stops; a pending handoff must stop the run instead.
function pendingAware(repair: Repair): { repair: Repair; pending: () => HandoffPending | null } {
  let pending: HandoffPending | null = null
  return {
    pending: () => pending,
    repair: async (html, failures, round) => {
      try { return await repair(html, failures, round) } catch (e) {
        if (e instanceof HandoffPending) pending = e
        throw e
      }
    },
  }
}

async function runSite(site: Site, renderer: CachingRenderer): Promise<Record<string, unknown>> {
  const i = await inputs(site, renderer)
  const teardowns = loadReferences().filter(t => i.brief.references.some(r => r.id === t.id))
  const measure = (html: string): Promise<EvalFailure[]> => runChecks(html, { ...i.ctx, checkCopy: false })
  const built = await buildPage({ facts: i.facts, brief: i.brief, ledger: i.ledger, teardowns, measure, json: i.json, at: AT })
  fs.writeFileSync(path.join(TRIAL, 'state', `${site.host}.build0.html`), built.html)
  const repairTrail: TrailEntry[] = []
  const r = pendingAware(makeRepair({ facts: i.facts, brief: i.brief, ledger: i.ledger, json: i.json, onTrail: e => repairTrail.push(e) }))
  const res = await loop(built.html, i.ctx, r.repair)
  const pending = r.pending()
  if (pending) throw pending
  fs.writeFileSync(path.join(TRIAL, `${site.host}.html`), res.html)
  const floor = res.passed ? null : floorPage(i.facts, i.brief.tier, { noindex: true })
  const floorFailures = floor ? await runChecks(floor.html, i.ctx) : null
  if (floor) fs.writeFileSync(path.join(TRIAL, `${site.host}.floor.html`), floor.html)
  return {
    host: site.host, tier: i.brief.tier, references: i.brief.references.map(x => x.id), system: built.system.families,
    shipped: res.passed ? 'ai-build' : 'floor', loop: { passed: res.passed, repairRounds: res.repairRounds, bestRound: res.bestRound, rounds: loopTrail(res.rounds) },
    repairs: repairTrail.map(e => ({ message: e.message, ...e.data })), builder: buildTrail(built.trail),
    finalChecks: finalChecks(res.html, i.facts, res.failures), rubric: rubric(res.html, i.facts, i.brief, res.failures),
    floor: floorFailures && floor ? { file: `${site.host}.floor.html`, checks: finalChecks(floor.html, i.facts, floorFailures), rubric: rubric(floor.html, i.facts, i.brief, floorFailures) } : null,
    calls: callSizes(dirs(site.host).cacheDir, dirs(site.host).handoffDir),
  }
}

// ---------- driver ----------

function report(host: string, pending: HandoffPending): void {
  const all = pending instanceof BuildPending ? pending.all : [pending]
  out(`\n== ${host}: PENDING ${all.length} ${pending.stage} answer(s)`)
  all.forEach(p => out(`  request ${p.requestPath}\n  respond ${p.responsePath}`))
}

function timing(s: State): Record<string, unknown> {
  const wall = Date.parse(s.finishedAt ?? new Date().toISOString()) - Date.parse(s.startedAt)
  return { startedAt: s.startedAt, finishedAt: s.finishedAt, wallClockMin: +(wall / 60000).toFixed(1), runs: s.runs.length, codeMsAllRuns: s.runs.reduce((a, r) => a + r.ms, 0) }
}

function saveResult(host: string, result: Record<string, unknown>): void {
  const file = path.join(TRIAL, 'results.json')
  const all = fs.existsSync(file) ? (readJson(file) as { sites: Record<string, unknown> }) : { sites: {} }
  all.sites[host] = result
  fs.writeFileSync(file, JSON.stringify({ ...all, note: 'Token counts are unavailable in handoff mode (the local Claude Code session answers through files); calls carry request/response sizes in characters instead.' }, null, 2))
}

async function oneSite(site: Site, renderer: CachingRenderer): Promise<boolean> {
  const state = loadState(site.host)
  const t0 = Date.now()
  try {
    const result = await runSite(site, renderer)
    state.runs.push({ at: new Date().toISOString(), ms: Date.now() - t0, outcome: 'complete' })
    state.finishedAt ??= new Date().toISOString()
    saveResult(site.host, { ...result, timing: timing(state), rendersThisRun: renderer.renders })
    out(`\n== ${site.host}: ${result.shipped} (loop passed ${(result.loop as { passed: boolean }).passed})`)
    return true
  } catch (e) {
    if (!(e instanceof HandoffPending)) throw e
    state.runs.push({ at: new Date().toISOString(), ms: Date.now() - t0, outcome: `pending ${e.stage}` })
    report(site.host, e)
    return false
  } finally { saveState(site.host, state) }
}

async function main(): Promise<void> {
  const only = arg('--only')
  fs.mkdirSync(path.join(TRIAL, 'state'), { recursive: true })
  const renderer = new CachingRenderer(path.join(TRIAL, 'state', 'renders'))
  let pending = 0
  try {
    for (const site of SITES.filter(s => !only || s.host === only)) if (!(await oneSite(site, renderer))) pending++
  } finally { renderer.close() }
  out(`\n${pending ? `${pending} site(s) pending` : 'all sites complete'}; real renders this run: ${renderer.renders}, replayed: ${renderer.hits}`)
  process.exit(pending ? 2 : 0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
