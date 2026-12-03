import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { PitchMode } from '../ai/provider'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { profileCategoriesOf } from '../lib/sector'
import { validateData } from '../report/run/assemble'
import { cacheEnabled, freshable } from '../report/run/callCache'
import type { CallCache, Freshness } from '../report/run/callCache'
import { companyHost, parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { readJson, writeLayoutRecord } from '../report/run/output'
import { selectProject } from '../report/run/project'
import { runReport } from '../report/run/runReport'
import { loadStored } from '../report/run/runStore'
import { RunSession, RunStopped } from '../report/run/session'
import type { Transport } from '../report/run/session'
import type { Progress, RunOutcome } from '../report/run/types'
import { isOk } from '../report/types'
import type { ReportData } from '../report/types'
import { OpenSeoError, openSeoSession, resilientOpen } from './openseo'
import { RequestError, StartRequest } from './seoRunConfig'
import { drawReport } from '../report/render/layoutPdf'
import { expectedPageCount } from '../report/render'
import type { PdfResult } from './seoRunRender'
import { guardRun, startHeartbeat } from './seoRunGuard'
import { answeredType, appendUserInput, callLog, consumeEstimate, failRun, finishRun, insertRun, loadEstimate, packPartial, runIsBusy, savePartial, setBusinessType, touchRun, writeProgress } from './seoRunStore'
import { pgCallCache } from './callCacheStore'
import { askAndWait } from './seoReviewState'
import type { ReviewAnswer, ReviewHook, ReviewQuestion } from '../report/run/reviewStep'
import type { TermsAnswer, TermsQuestion } from '../report/run/termsStep'

// Railway runs this service with NODE_ENV=development, so the server is recognised by its Railway variable too.
const onServer = (): boolean => process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT)

// Runs the 13-page report pipeline (backend/src/report) in this process, in the background,
// for one estimate the admin has confirmed. One run per business at a time and at most
// MAX_ACTIVE runs at once. Progress and the finished ReportData go to Postgres; the run
// folder on disk is a scratch copy of the raw responses.

const RUN_TIMEOUT_MS = 40 * 60_000
// After the time limit the run is told to stop; this is how long it gets to write its own ending before its row is failed for it.
const STOP_GRACE_MS = 2 * 60_000
// A stage can be silent for minutes (the paid audit is polled for up to 5); the row must not look dead meanwhile.
const HEARTBEAT_MS = 60_000
const TIMEOUT_MESSAGE = 'The run took too long and was stopped.'
const SECTIONS = ['standing', 'grids', 'otherNames', 'profiles', 'backlinks', 'volumes', 'aiCheck', 'website'] as const

const MAX_ACTIVE = Math.min(2, Math.max(1, Number.parseInt(process.env.SEO_RUN_CONCURRENCY ?? '1', 10) || 1))
const active = new Set<string>()
const working = new Set<string>()

// A cancel is the answer given when no answer came in time, so it is what the waits return.
const CANCEL_REVIEW: ReviewAnswer = { choice: 'cancel' }
const CANCEL_TERMS: TermsAnswer = { choice: 'cancel' }

// The admin's answers to the run's two questions, kept on the row as given (seo_reports.user_input), cancels included.
function questionsOf(id: string, fresh: Freshness, signal: AbortSignal): Pick<ReviewHook, 'ask' | 'askTerms'> {
  const ask = async (q: ReviewQuestion): Promise<ReviewAnswer> => {
    const answer = await askAndWait(id, q, signal, CANCEL_REVIEW)
    if (answer.choice !== 'cancel' && answer.fresh) fresh.on = true
    // The report list shows the type the admin confirmed, not the one typed at the form.
    const type = answeredType(q, answer)
    if (type) await setBusinessType(id, type)
    await appendUserInput(id, 'review', { question: q, answer, at: new Date().toISOString() })
    return answer
  }
  const askTerms = async (q: TermsQuestion): Promise<TermsAnswer> => {
    const answer = await askAndWait(id, q, signal, CANCEL_TERMS)
    await appendUserInput(id, 'terms', { question: q, answer, at: new Date().toISOString() })
    return answer
  }
  return { ask, askTerms }
}

// Ids of the runs this process is working on right now; the stale-run sweep must leave them alone.
export const workingRunIds = (): string[] => [...working]

interface RunHandle { abort: AbortController; session: RunSession | null }

export const runsRoot = (): string => process.env.SEO_RUN_DIR ?? path.join(os.tmpdir(), 'leadpeek-seo-runs')

// Test switch: a saved run folder (research/seo-report/runs/<name>) whose OpenSEO responses are
// replayed instead of bought. Never honoured in production.
export function replayDir(): string | null {
  const dir = process.env.SEO_REPLAY_DIR
  return dir && !onServer() && fs.existsSync(path.join(dir, 'calls.json')) ? dir : null
}

function narrativeMode(replaying: boolean): PitchMode {
  return !replaying && process.env.PITCH_AI_MODE === 'live' && process.env.ANTHROPIC_API_KEY ? 'live' : 'handoff'
}

// One HTTP/2 connection for the run; the token stays inside openSeoSession and never reaches the run.
// A dead session is replaced and a read that cannot have been charged is re-sent once (see resilientOpen).
async function liveTransport(): Promise<{ transport: Transport; close: () => void }> {
  const conn = await resilientOpen(openSeoSession)
  return { transport: (tool, args) => conn.call(tool, args), close: () => conn.close() }
}

function seedReplay(from: string, runDir: string): void {
  for (const name of ['calls.json', 'run.json', 'config.json', 'website.json', 'services.json', 'raw', 'narrative-handoff', 'narrative-cache']) {
    const src = path.join(from, name)
    if (fs.existsSync(src)) fs.cpSync(src, path.join(runDir, name), { recursive: true })
  }
}

// Keeps the latest event per stage and writes them in order; a failed write never stops the run.
class Tracker {
  private readonly latest = new Map<string, Progress>()
  private chain: Promise<void> = Promise.resolve()
  constructor(private readonly id: string) {}
  push(p: Progress, used: number): void {
    // The narrative stage reports the path of its handoff request file; that is not for a browser.
    this.latest.set(p.stage, p.state === 'waiting' && p.stage === 'narrative' ? { ...p, detail: 'waiting for the narrative' } : p)
    const snapshot = [...this.latest.values()]
    this.chain = this.chain.then(() => writeProgress(this.id, snapshot, used))
  }
  flush(): Promise<void> { return this.chain }
}

// The OpenSEO token must not reach the database even by accident (an error text, a query).
function scrubbed<T>(value: T): T {
  const token = process.env.OPENSEO_MCP_TOKEN
  if (!token || token.length < 8) return value
  return JSON.parse(JSON.stringify(value).split(token).join('[removed]')) as T
}

const oneLine = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, 200)

function failureMessage(e: unknown): string {
  if (e instanceof OpenSeoError) return oneLine(e.message)
  return 'The report run failed. Check the server logs and try again.'
}

// The narrative was not answered (no live AI key): finish with the fixed template wording, which passes the same checks.
function templateData(runDir: string): ReportData | null {
  const partial = readJson(runDir, 'data.partial.json') as { data?: ReportBody } | null
  if (!partial?.data) return null
  const checked = validateData({ ...partial.data, narrative: fallbackNarrative(partial.data) })
  return checked.ok ? checked.data : null
}

const sectionsDown = (d: ReportData): boolean => SECTIONS.some(k => !isOk(d[k]))

// The narrative record says when every slot fell back to the template wording; then the text is not the AI's, whatever the mode.
function narrativeSource(runDir: string, mode: PitchMode): 'ai' | 'handoff' | 'template' {
  let allTemplate = false
  try {
    const record = readJson(runDir, 'narrative-validation.json') as { trail?: Array<{ kind?: string; slot?: string | null }> } | null
    allTemplate = record?.trail?.some(t => t.kind === 'fallback' && t.slot === '*') ?? false
  } catch { allTemplate = false }
  return allTemplate ? 'template' : mode === 'live' ? 'ai' : 'handoff'
}

// A PDF that does not have 13 pages is not delivered as the report's PDF: the row says why and the HTML can be printed instead.
export function deliverable(pdf: PdfResult): PdfResult {
  return pdf.status === 'ready' && pdf.note !== null ? { pdf: null, status: 'unavailable', note: pdf.note } : pdf
}

type Ended = Extract<RunOutcome, { status: 'failed' | 'invalid' }>

// A run that failed after collecting: what it collected is saved so the paid data outlives the run folder. Best effort, like the
// progress writes: a failed save is logged and never masks the failure being recorded or reaches the caller.
export async function keepCollected(id: string, outcome: RunOutcome): Promise<void> {
  if ((outcome.status !== 'failed' && outcome.status !== 'invalid') || !outcome.collected) return
  try { await savePartial(id, packPartial(outcome.status, scrubbed(outcome.collected))) } catch (e) {
    process.stderr.write(`could not keep the partial data of run ${id}: ${(e instanceof Error ? e.message : String(e)).split('\n')[0].slice(0, 200)}\n`)
  }
}

// The row is failed first (that must never wait on the save); the sections are saved after it.
export async function endFailed(id: string, outcome: Ended, calls: unknown, used: number): Promise<void> {
  const message = outcome.status === 'invalid' ? `The collected data failed its checks (${outcome.issues.length} issues).` : oneLine(outcome.reason)
  await failRun(id, message, calls, used)
  await keepCollected(id, outcome)
}

async function settle(id: string, outcome: RunOutcome, runDir: string, session: RunSession, mode: PitchMode, tracker: Tracker): Promise<void> {
  const calls = scrubbed(callLog(session.calls()))
  if (outcome.status === 'invalid' || outcome.status === 'failed') return endFailed(id, outcome, calls, session.spent())
  const data = outcome.status === 'complete' ? outcome.data : templateData(runDir)
  if (!data) return failRun(id, 'The narrative could not be completed.', calls, session.spent())
  const source = outcome.status === 'complete' ? narrativeSource(runDir, mode) : 'template'
  tracker.push({ stage: 'narrative', state: 'done', detail: source === 'template' ? 'template wording (no AI answer)' : 'written' }, session.spent())
  tracker.push({ stage: 'render', state: 'running', detail: '' }, session.spent())
  // A page whose written text overflows is drawn again with template wording; the stored report is the one that was printed.
  const made = await drawReport(data)
  const pdf = deliverable(made)
  writeLayoutRecord(runDir, made.swapped, made.remaining, made.layoutNote)
  const detail = pdf.status === 'ready' ? [`${expectedPageCount(made.data)} pages`, made.layoutNote].filter(Boolean).join('. ') : (made.note ?? 'PDF not available on this server')
  tracker.push({ stage: 'render', state: pdf.status === 'ready' ? 'done' : 'unavailable', detail }, session.spent())
  await tracker.flush()
  await finishRun(id, { status: sectionsDown(data) ? 'partial' : 'complete', data: scrubbed(made.data), pdf: pdf.pdf, pdfStatus: pdf.status, pdfNote: pdf.status === 'ready' ? made.layoutNote : pdf.note, calls, used: session.spent(), narrativeSource: source, profileCategory: profileCategoriesOf(data)[0] ?? null })
}

interface Prepared { config: RunConfig; session: RunSession; cache: CallCache | undefined; fresh: Freshness; close: () => void }

async function prepare(config: RunConfig, maxCalls: number, runDir: string, signal: AbortSignal): Promise<Prepared> {
  const replay = replayDir()
  if (replay) seedReplay(replay, runDir)
  const effective = replay ? parseRunConfig(JSON.parse(fs.readFileSync(path.join(runDir, 'config.json'), 'utf8')) as unknown) : config
  fs.writeFileSync(path.join(runDir, 'config.json'), JSON.stringify(effective, null, 2))
  const stored = loadStored(runDir)
  const live = replay ? null : await liveTransport()
  const cap = replay ? Math.max(1, stored.filter(s => !s.record.local).length) : maxCalls
  // Answers kept from earlier runs are reused (nothing bought, not counted). Never in a replay: that run already answers from its own saved files.
  // "Fetch fresh" skips the reads but still writes, so the new answers replace the old ones.
  const fresh: Freshness = { on: effective.fresh === true }
  const cache = live && cacheEnabled() ? freshable(pgCallCache(), fresh) : undefined
  const session = new RunSession({ runDir, transport: live?.transport ?? null, projectId: null, maxCalls: cap, stored, signal, ...(cache ? { cache } : {}) })
  return { config: effective, session, cache, fresh, close: () => live?.close() }
}

// Never rejects: whatever happens ends in the run's row being finished or failed, with the calls it made.
async function execute(id: string, config: RunConfig, maxCalls: number, businessType: string, handle: RunHandle): Promise<void> {
  const runDir = path.join(runsRoot(), id)
  const tracker = new Tracker(id)
  let prepared: Prepared | null = null
  working.add(id)
  const stopBeat = startHeartbeat(() => { void touchRun(id) }, HEARTBEAT_MS)
  try {
    fs.mkdirSync(runDir, { recursive: true })
    prepared = await prepare(config, maxCalls, runDir, handle.abort.signal)
    const { session } = prepared
    handle.session = session
    const mode = narrativeMode(replayDir() !== null)
    await selectProject(session)
    // A replay answers from its own saved files, so it is never reviewed.
    const review = replayDir() ? {} : { review: { typedType: businessType, ...questionsOf(id, prepared.fresh, handle.abort.signal) } }
    const outcome = await runReport(prepared.config, { session, runDir, skipRender: true, narrative: { mode }, ...review, ...(prepared.cache ? { apifyCache: prepared.cache } : {}), onProgress: p => tracker.push(p, session.spent()) })
    await tracker.flush()
    // Past the time limit most sections came back unavailable only because the run was stopped; that is not a report.
    if (handle.abort.signal.aborted) { await keepCollected(id, outcome); throw new RunStopped('the report') }
    // PENDING-WRITES HOOK: the one place to wait for the cache writes still in flight (a RunSession settle/flush), before the row is
    // finished and the run folder is removed.
    await session.flushCache()
    await settle(id, outcome, runDir, session, mode, tracker)
  } catch (e) {
    await tracker.flush()
    await prepared?.session.flushCache()
    const message = handle.abort.signal.aborted ? TIMEOUT_MESSAGE : failureMessage(e)
    await failRun(id, message, scrubbed(callLog(prepared?.session.calls() ?? [])), prepared?.session.spent() ?? 0)
  } finally {
    stopBeat()
    working.delete(id)
    try { prepared?.close() } catch { /* the connection is already gone */ }
    if (onServer()) fs.rmSync(runDir, { recursive: true, force: true })
  }
}

// At the time limit the run is stopped through its session, so it cannot keep buying. Its row is failed by the run itself
// (with the calls it made); only a run that ignores the stop is failed from here, still with the calls it made.
function startGuarded(id: string, config: RunConfig, maxCalls: number, businessType: string, key: string): void {
  const handle: RunHandle = { abort: new AbortController(), session: null }
  const work = execute(id, config, maxCalls, businessType, handle)
  const gaveUp = (): Promise<void> => failRun(id, TIMEOUT_MESSAGE, scrubbed(callLog(handle.session?.calls() ?? [])), handle.session?.spent() ?? 0)
  void guardRun(work, handle.abort, gaveUp, { limitMs: RUN_TIMEOUT_MS, graceMs: STOP_GRACE_MS })
  // The business stays locked until the run has really ended, so a run that is still going cannot be joined by a second one.
  void work.catch(() => undefined).finally(() => active.delete(key))
}

function claim(key: string): void {
  if (active.has(key)) throw new RequestError('A report for this business is already running', 409)
  if (active.size >= MAX_ACTIVE) throw new RequestError('Another report is running. Wait for it to finish, then start this one', 409)
  active.add(key)
}

// Start: only from an estimate the server made for this admin, unused and unexpired, whose hash the
// client echoes. The estimate holds the config and the cap; nothing in the start request can change them.
export async function startRun(user: string, body: unknown): Promise<Record<string, unknown>> {
  const parsed = StartRequest.safeParse(body)
  if (!parsed.success) throw new RequestError('Show the estimate before starting the report')
  const est = await loadEstimate(parsed.data.estimateId, user)
  if (!est) throw new RequestError('This estimate was not found, was already used, or expired. Run the estimate again', 410)
  if (est.plan_hash !== parsed.data.planHash) throw new RequestError('The estimate on screen is out of date. Run the estimate again', 409)
  const config = parseRunConfig(est.config)
  const domain = companyHost(config.company.url)
  const key = est.lead_id ?? domain
  if (await runIsBusy(est.lead_id, domain)) throw new RequestError('A report for this business is already running', 409)
  claim(key)
  try {
    if (!(await consumeEstimate(est.id))) throw new RequestError('This estimate was already used. Run the estimate again', 410)
    const row = await insertRun({ domain, targetUrl: config.company.url, businessType: est.business_type, businessName: config.company.name, city: config.locations[0]?.city ?? null, leadId: est.lead_id, config, maxCalls: est.max_calls, estimateId: est.id })
    await appendUserInput(row.id as string, 'form', est.request)
    startGuarded(row.id as string, config, est.max_calls, est.business_type, key)
    return row
  } catch (e) {
    active.delete(key)
    throw e
  }
}
