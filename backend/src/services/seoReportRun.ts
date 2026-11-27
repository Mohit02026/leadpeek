import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { PitchMode } from '../ai/provider'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { profileCategoriesOf } from '../lib/sector'
import { validateData } from '../report/run/assemble'
import { cacheEnabled } from '../report/run/callCache'
import type { CallCache } from '../report/run/callCache'
import { companyHost, parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { readJson } from '../report/run/output'
import { selectProject } from '../report/run/project'
import { runReport } from '../report/run/runReport'
import { loadStored } from '../report/run/runStore'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import type { Progress, RunOutcome } from '../report/run/types'
import { isOk } from '../report/types'
import type { ReportData } from '../report/types'
import { OpenSeoError, openSeoSession } from './openseo'
import { RequestError, StartRequest } from './seoRunConfig'
import { makePdf } from './seoRunRender'
import { callLog, consumeEstimate, failRun, finishRun, insertRun, loadEstimate, runIsBusy, writeProgress } from './seoRunStore'
import { pgCallCache } from './callCacheStore'

// Railway runs this service with NODE_ENV=development, so the server is recognised by its Railway variable too.
const onServer = (): boolean => process.env.NODE_ENV === 'production' || Boolean(process.env.RAILWAY_ENVIRONMENT)

// Runs the 13-page report pipeline (backend/src/report) in this process, in the background,
// for one estimate the admin has confirmed. One run per business at a time and at most
// MAX_ACTIVE runs at once. Progress and the finished ReportData go to Postgres; the run
// folder on disk is a scratch copy of the raw responses.

const RUN_TIMEOUT_MS = 40 * 60_000
const SECTIONS = ['standing', 'grids', 'otherNames', 'profiles', 'backlinks', 'volumes', 'aiCheck', 'website'] as const

const MAX_ACTIVE = Math.min(2, Math.max(1, Number.parseInt(process.env.SEO_RUN_CONCURRENCY ?? '1', 10) || 1))
const active = new Set<string>()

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
async function liveTransport(): Promise<{ transport: Transport; close: () => void }> {
  let s = await openSeoSession()
  const transport: Transport = async (tool, args) => {
    try { return await s.callStructured(tool, args) } catch (e) {
      if (e instanceof OpenSeoError && /unreachable|unreadable/.test(e.message)) { s.close(); s = await openSeoSession() }
      throw e
    }
  }
  return { transport, close: () => s.close() }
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
    this.latest.set(p.stage, p.state === 'waiting' ? { ...p, detail: 'waiting for the narrative' } : p)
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

async function settle(id: string, outcome: RunOutcome, runDir: string, session: RunSession, mode: PitchMode, tracker: Tracker): Promise<void> {
  const calls = scrubbed(callLog(session.calls()))
  if (outcome.status === 'invalid') return failRun(id, `The collected data failed its checks (${outcome.issues.length} issues).`, calls, session.spent())
  if (outcome.status === 'failed') return failRun(id, oneLine(outcome.reason), calls, session.spent())
  const data = outcome.status === 'complete' ? outcome.data : templateData(runDir)
  if (!data) return failRun(id, 'The narrative could not be completed.', calls, session.spent())
  const source = outcome.status === 'complete' ? (mode === 'live' ? 'ai' : 'handoff') : 'template'
  tracker.push({ stage: 'narrative', state: 'done', detail: source === 'template' ? 'template wording (no AI answer)' : 'written' }, session.spent())
  tracker.push({ stage: 'render', state: 'running', detail: '' }, session.spent())
  const pdf = await makePdf(data)
  tracker.push({ stage: 'render', state: pdf.status === 'ready' ? 'done' : 'unavailable', detail: pdf.status === 'ready' ? '13 pages' : 'PDF not available on this server' }, session.spent())
  await tracker.flush()
  await finishRun(id, { status: sectionsDown(data) ? 'partial' : 'complete', data: scrubbed(data), pdf: pdf.pdf, pdfStatus: pdf.status, pdfNote: pdf.note, calls, used: session.spent(), narrativeSource: source, profileCategory: profileCategoriesOf(data)[0] ?? null })
}

interface Prepared { config: RunConfig; session: RunSession; cache: CallCache | undefined; close: () => void }

async function prepare(config: RunConfig, maxCalls: number, runDir: string): Promise<Prepared> {
  const replay = replayDir()
  if (replay) seedReplay(replay, runDir)
  const effective = replay ? parseRunConfig(JSON.parse(fs.readFileSync(path.join(runDir, 'config.json'), 'utf8')) as unknown) : config
  fs.writeFileSync(path.join(runDir, 'config.json'), JSON.stringify(effective, null, 2))
  const stored = loadStored(runDir)
  const live = replay ? null : await liveTransport()
  const cap = replay ? Math.max(1, stored.filter(s => !s.record.local).length) : maxCalls
  // Answers kept from earlier runs are reused (nothing bought, not counted). Never in a replay: that run already answers from its own saved files.
  const cache = live && cacheEnabled() ? pgCallCache() : undefined
  const session = new RunSession({ runDir, transport: live?.transport ?? null, projectId: null, maxCalls: cap, stored, ...(cache ? { cache } : {}) })
  return { config: effective, session, cache, close: () => live?.close() }
}

async function execute(id: string, config: RunConfig, maxCalls: number): Promise<void> {
  const runDir = path.join(runsRoot(), id)
  const tracker = new Tracker(id)
  let prepared: Prepared | null = null
  try {
    fs.mkdirSync(runDir, { recursive: true })
    prepared = await prepare(config, maxCalls, runDir)
    const { session } = prepared
    const mode = narrativeMode(replayDir() !== null)
    await selectProject(session)
    const outcome = await runReport(prepared.config, { session, runDir, skipRender: true, narrative: { mode }, ...(prepared.cache ? { apifyCache: prepared.cache } : {}), onProgress: p => tracker.push(p, session.spent()) })
    await tracker.flush()
    await settle(id, outcome, runDir, session, mode, tracker)
  } catch (e) {
    await tracker.flush()
    await failRun(id, failureMessage(e), scrubbed(callLog(prepared?.session.calls() ?? [])), prepared?.session.spent() ?? 0)
  } finally {
    prepared?.close()
    if (onServer()) fs.rmSync(runDir, { recursive: true, force: true })
  }
}

function withTimeout(id: string, work: Promise<void>): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<void>(resolve => { timer = setTimeout(() => { void failRun(id, 'The run took too long and was stopped.', [], 0).then(resolve) }, RUN_TIMEOUT_MS) })
  return Promise.race([work, limit]).finally(() => clearTimeout(timer))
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
    void withTimeout(row.id as string, execute(row.id as string, config, est.max_calls)).finally(() => active.delete(key))
    return row
  } catch (e) {
    active.delete(key)
    throw e
  }
}
