import fs from 'node:fs'
import path from 'node:path'
import { HandoffPending } from '../ai/pitchJson'
import type { JsonOptions } from '../ai/pitchJson'
import type { DesignBrief, EvalFailure, Facts, Teardown, Tier, TrailEntry } from '../pitch/types'
import { direct, libraryInteractions } from '../pitch/designDirector'
import { captureId, loadConceptRoute } from '../pitch/concept/load'
import { judgePage } from '../pitch/judge'
import { reviseByJudge } from '../pitch/judge/revise'
import type { JudgeResult } from '../pitch/judge'
import { loadReferences } from '../pitch/director/library'
import { loadLibrary } from '../pitch/autoRefs/load'
import { layoutSignature } from '../pitch/director/layouts'
import { BuildPending, buildPage } from '../pitch/buildPage'
import { loop, runChecks } from '../pitch/qaLoop'
import type { QaContext, Repair } from '../pitch/qaLoop'
import { makeRepair } from '../pitch/repairPage'
import { floorPage } from '../pitch/floorPage'
import { launchVariant } from '../pitch/seo/head'
import { gateSummary, seoGateFailures } from '../pitch/seo/gate'
import { crawlUrls } from '../pitch/qa/checkFixtures'
import { FoldChecker } from '../pitch/build/fold'
import { CachingRenderer } from '../pitch/trial/renderCache'
import { cachedProbe, loadTrialInput } from '../pitch/trial/inputs'
import { buildTrail, callSizes, finalChecks, loopTrail, rubric } from '../pitch/trial/results'
import type { LedgerRow } from '../pitch/build/types'

// Card C7b: second automatic-design trial (round b). Per site, zero human input:
//   Facts + ledger -> DesignBrief (R2 director cache; a missing brief becomes a handoff
//   request) -> buildPage (R1, hero render probe on) -> loop(runChecks with the vision
//   review ON, AI repair) for at most 3 repair rounds -> floorPage when still failing.
// Resumable like trial.ts: a pending builder/repair/review answer stops the site (exit 2).
// Answers live in research/pitch-pipeline/trial2/{handoff,ai-cache}/<host>/.
// Usage: npx ts-node --transpile-only src/scripts/trial2.ts [--only <host>]

const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')
const TRIAL = path.join(ROOT, 'trial2')
const STATE = path.join(TRIAL, 'state')
const AT = '2026-11-14T00:00:00.000Z'
// PITCH_AUTO_SELECT=1: code picks the references from the hand + code-derived library (autoRefs).
const AUTO = process.env.PITCH_AUTO_SELECT === '1'
// PITCH_CONCEPT=1: the brief comes from the saved concept brief (scripts/runConcept.ts), the system from the client's own brand.
const CONCEPT = process.env.PITCH_CONCEPT === '1'
// PITCH_JUDGE=1 (with PITCH_CONCEPT=1): the shipped AI page is judged against the client homepage and revised once from the judge's findings.
const JUDGE = process.env.PITCH_JUDGE === '1' && CONCEPT
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const arg = (name: string): string | null => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] ?? null : null }

interface Site { host: string; trade: string; city: string; tier: Tier }
const SITES: Site[] = [
  { host: 'www.conwayelectric.com', trade: 'electrician', city: 'Albuquerque', tier: 'B' },
  { host: 'www.trianglecrc.com', trade: 'chiropractor', city: 'Raleigh', tier: 'A' },
  { host: 'www.stephen.photography', trade: 'photographer', city: 'Richmond', tier: 'A' },
  { host: 'crystalclearpainting.com', trade: 'painter', city: 'Salt Lake City', tier: 'B' },
  { host: 'www.lessencedayspa.com', trade: 'spa', city: 'Reno', tier: 'C' },
  // Ingested by scripts/ingestClient.ts (facts.json, ledger.json, photo-verdicts.json in golden/<host>).
  { host: 'numaspa.com', trade: 'med spa', city: 'Newport News', tier: 'A' },
]

const readJson = (file: string): unknown => JSON.parse(fs.readFileSync(file, 'utf8'))
const dirs = (host: string): { cacheDir: string; handoffDir: string } => ({ cacheDir: path.join(TRIAL, 'ai-cache', host), handoffDir: path.join(TRIAL, 'handoff', host) })
const slug = (host: string): string => host.replace(/[^a-z0-9]+/gi, '-')

// ---------- timing state (wall clock spans the handoff waits) ----------

interface State { startedAt: string; runs: Array<{ at: string; ms: number; outcome: string }>; finishedAt?: string }
const stateFile = (host: string): string => path.join(STATE, `${host}.json`)
const loadState = (host: string): State => fs.existsSync(stateFile(host)) ? (readJson(stateFile(host)) as State) : { startedAt: new Date().toISOString(), runs: [] }
const saveState = (host: string, s: State): void => fs.writeFileSync(stateFile(host), JSON.stringify(s, null, 2))

// ---------- one site ----------

interface Inputs { teardown?: Teardown; facts: Facts; ledger: LedgerRow[]; brief: DesignBrief; json: JsonOptions; ctx: QaContext; factsFrom: string }

async function inputs(site: Site, renderer: CachingRenderer): Promise<Inputs> {
  const input = loadTrialInput(site.host)
  // PITCH_AI_MODE=live asks the Anthropic API directly (PITCH_MAX_USD caps the spend); otherwise answers come through handoff files.
  const mode = process.env.PITCH_AI_MODE === 'live' ? 'live' : 'handoff'
  const directorJson: JsonOptions = { mode, handoffDir: path.join(ROOT, 'handoff', 'r2-director') }
  const route = CONCEPT ? loadConceptRoute(site.host, input.facts, input.ledger, libraryInteractions().map(x => ({ id: x.id, suits: x.suits })), { lockedType: ['locked', 'designer'].includes(process.env.PITCH_CONCEPT_VARIANT ?? '') }) : null
  const brief = route ? route.brief : (await direct({ facts: input.facts, ledger: input.ledger, protect: input.protect }, { trade: site.trade, city: site.city, tier: site.tier, domain: site.host }, { json: directorJson, ...(AUTO ? { autoSelect: true, library: loadLibrary() } : {}) })).brief
  fs.writeFileSync(path.join(STATE, `${site.host}.brief.json`), JSON.stringify(brief, null, 2))
  const json: JsonOptions = { mode, ...dirs(site.host) }
  const ctx: QaContext = { facts: input.facts, ledger: input.ledger, brief, knownUrls: crawlUrls(site.host), renderer, checkCopy: true, vision: { json } }
  return { ...(route ? { teardown: route.teardown } : {}), facts: input.facts, ledger: input.ledger, brief, json, ctx, factsFrom: input.factsFrom }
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

async function build(site: Site, i: Inputs, checker: FoldChecker): Promise<{ html: string; result: Awaited<ReturnType<typeof buildPage>> }> {
  const teardowns = i.teardown ? [i.teardown] : (AUTO ? loadLibrary() : loadReferences()).filter(t => i.brief.references.some(r => r.id === t.id))
  // The hero is measured without copy (the builder checks copy itself) and without vision.
  const measure = (html: string): Promise<EvalFailure[]> => runChecks(html, { ...i.ctx, checkCopy: false, vision: undefined })
  const photoLed = i.brief.tier === 'A' && !!i.facts.photos.hero
  const probe = cachedProbe(checker, path.join(STATE, 'probes'), `${slug(site.host)}-probe`, photoLed)
  const result = await buildPage({ facts: i.facts, brief: i.brief, ledger: i.ledger, teardowns, measure, probe, json: i.json, at: AT, lockScheme: !!i.teardown })
  fs.writeFileSync(path.join(STATE, `${site.host}.build0.html`), result.html)
  fs.writeFileSync(path.join(STATE, `${site.host}.build0.trail.json`), JSON.stringify(result.trail, null, 2))
  return { html: result.html, result }
}

async function floorFor(i: Inputs, host: string): Promise<Record<string, unknown>> {
  const floor = floorPage(i.facts, i.brief.tier, { noindex: true })
  const failures = await runChecks(floor.html, { ...i.ctx, vision: undefined })
  fs.writeFileSync(path.join(TRIAL, `${host}.floor.html`), floor.html)
  return { file: `${host}.floor.html`, checks: finalChecks(floor.html, i.facts, failures), rubric: rubric(floor.html, i.facts, i.brief, failures) }
}

const judgeBrief = (r: JudgeResult | null): Record<string, unknown> | null => r && { checklist: `${r.passed}/${r.total}`, creative: `${r.creative.passed}/${r.creative.total}`, winner: r.winner, beats: r.beats, failed: r.failed.map(x => x.id), creativeFailed: r.creative.failed.map(x => x.id), ...(r.gate ? { gate: `${r.gate.passed}/${r.gate.total}`, gateFailed: r.gate.failed.map(x => x.id) } : {}) }

async function judgeStage(site: Site, i: Inputs, html: string, repair: Repair, renderer: CachingRenderer): Promise<{ html: string; summary: Record<string, unknown> }> {
  const theirs = fs.readFileSync(path.join(ROOT, 'brand', `${captureId(site.host)}.png`))
  const meta = { business: i.facts.business.name.value, trade: i.facts.business.trade }
  const judge = (h: string): Promise<JudgeResult> => judgePage(h, renderer, theirs, meta, i.json, process.env.PITCH_JUDGE_GATE === '1')
  const blocks = async (h: string): Promise<number> => (await runChecks(h, { ...i.ctx, vision: undefined })).filter(f => f.severity === 'block').length
  const before = await judge(html)
  // PITCH_JUDGE_REVISE=0 judges only (experiments compare the raw output of a concept variant).
  const r = process.env.PITCH_JUDGE_REVISE === '0'
    ? { html, before, after: null, kept: 'original' as const, note: 'judged only; no revision' }
    : await reviseByJudge(html, before, { repair, judge, blocks })
  return { html: r.html, summary: { before: judgeBrief(r.before), after: judgeBrief(r.after), kept: r.kept, note: r.note, fixes: r.before.fixes } }
}

// PITCH_REVISE_FROM=<page.html>: judge a saved page, run the one judge-driven revision and judge again; no rebuild.
async function reviseSaved(site: Site, renderer: CachingRenderer, from: string): Promise<Record<string, unknown>> {
  const i = await inputs(site, renderer)
  const r = pendingAware(makeRepair({ facts: i.facts, brief: i.brief, ledger: i.ledger, json: i.json, onTrail: () => undefined }))
  const judged = await judgeStage(site, i, fs.readFileSync(from, 'utf8'), r.repair, renderer)
  fs.writeFileSync(process.env.PITCH_REVISE_OUT ?? path.join(TRIAL, `${site.host}.revised.html`), judged.html)
  return { host: site.host, shipped: 'revised from a saved page', loop: { passed: true }, judge: judged.summary }
}

async function runSite(site: Site, renderer: CachingRenderer, checker: FoldChecker): Promise<Record<string, unknown>> {
  if (process.env.PITCH_REVISE_FROM) return reviseSaved(site, renderer, process.env.PITCH_REVISE_FROM)
  const i = await inputs(site, renderer)
  const built = await build(site, i, checker)
  const repairTrail: TrailEntry[] = []
  const r = pendingAware(makeRepair({ facts: i.facts, brief: i.brief, ledger: i.ledger, json: i.json, onTrail: e => repairTrail.push(e) }))
  const res = await loop(built.html, i.ctx, r.repair)
  const pending = r.pending()
  if (pending) throw pending
  fs.writeFileSync(path.join(TRIAL, `${site.host}.ai.html`), res.html)
  // A page that fails only the AI vision review still ships: the best AI round beats the generic floor page.
  const ship = res.passed || res.visionOnly
  const judged = JUDGE && ship ? await judgeStage(site, i, res.html, r.repair, renderer) : null
  const shippedHtml = judged ? judged.html : res.html
  if (judged) fs.writeFileSync(path.join(TRIAL, `${site.host}.ai.html`), shippedHtml)
  const floor = ship ? null : await floorFor(i, site.host)
  const html = ship ? shippedHtml : fs.readFileSync(path.join(TRIAL, `${site.host}.floor.html`), 'utf8')
  // The shipped page always comes as a pair: preview (noindex) and launch (indexable); both go through the SEO gate.
  fs.writeFileSync(path.join(TRIAL, `${site.host}.html`), html)
  fs.writeFileSync(path.join(TRIAL, `${site.host}.launch.html`), launchVariant(html, i.facts))
  const seo = { preview: gateSummary(seoGateFailures(html, i.facts, 'preview')), launch: gateSummary(seoGateFailures(launchVariant(html, i.facts), i.facts, 'launch')) }
  return {
    host: site.host, tier: i.brief.tier, factsFrom: i.factsFrom, references: i.brief.references.map(x => x.id),
    heroArchetype: i.brief.heroArchetype, layoutSignature: layoutSignature(i.brief), sections: i.brief.sections.map(s => `${s.id}:${s.kind}${s.interaction ? `(${s.interaction})` : ''}`),
    fonts: i.brief.fontPair, accent: i.brief.accentHex, system: built.result.system.families,
    shipped: res.passed ? 'ai-build' : res.visionOnly ? 'ai-build (vision-only blocks)' : 'floor', seo, loop: { passed: res.passed, visionOnly: res.visionOnly, repairRounds: res.repairRounds, bestRound: res.bestRound, rounds: loopTrail(res.rounds) },
    repairs: repairTrail.map(e => ({ message: e.message, ...e.data })), builder: buildTrail(built.result.trail),
    finalChecks: finalChecks(res.html, i.facts, res.failures), rubric: rubric(res.html, i.facts, i.brief, res.failures),
    judge: judged ? judged.summary : null,
    floor, calls: callSizes(dirs(site.host).cacheDir, dirs(site.host).handoffDir),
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
  fs.writeFileSync(file, JSON.stringify({ ...all, note: 'Handoff mode: the local Claude Code session answers through files, so token counts are unavailable; calls carry request/response sizes in characters (images of the review stage not counted).' }, null, 2))
}

async function oneSite(site: Site, renderer: CachingRenderer, checker: FoldChecker): Promise<boolean> {
  const state = loadState(site.host)
  const t0 = Date.now()
  try {
    const result = await runSite(site, renderer, checker)
    state.runs.push({ at: new Date().toISOString(), ms: Date.now() - t0, outcome: 'complete' })
    state.finishedAt ??= new Date().toISOString()
    saveResult(site.host, { ...result, timing: timing(state), rendersThisRun: renderer.renders })
    out(`\n== ${site.host}: ${String(result.shipped)} (loop passed ${String((result.loop as { passed: boolean }).passed)})`)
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
  fs.mkdirSync(path.join(STATE, 'probes'), { recursive: true })
  const renderer = new CachingRenderer(path.join(STATE, 'renders'))
  const checker = new FoldChecker()
  let pending = 0
  try {
    for (const site of SITES.filter(s => !only || s.host === only)) if (!(await oneSite(site, renderer, checker))) pending++
  } finally { renderer.close(); checker.close() }
  out(`\n${pending ? `${pending} site(s) pending` : 'all sites complete'}; real renders this run: ${renderer.renders}, shots: ${renderer.shots}, replayed: ${renderer.hits}`)
  process.exit(pending ? 2 : 0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
