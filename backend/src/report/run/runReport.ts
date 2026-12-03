import fs from 'node:fs'
import path from 'node:path'
import { CacheMissError, HandoffPending } from '../../ai/provider'
import type { JsonOptions } from '../../ai/provider'
import type { TreatmentPlan } from '../collect/treatments'
import type { ActorRunner } from '../collect/website/apify'
import { fallbackNarrative } from '../narrative/fallback'
import { writeNarrative } from '../narrative/stage'
import type { NarrativeTrailEntry } from '../narrative/stage'
import type { ReportBody } from '../narrative/corpus'
import { validateNarrative, vocabMode, vocabWarnings } from '../narrative/validate'
import type { ReportData } from '../types'
import { isOk } from '../types'
import { auditNotes } from '../collect/siteAudit/notes'
import type { AuditResult } from '../collect/siteAudit/types'
import { cachedActorRunner, cachedMapsRunner, keptHook, withStopSignal } from './apifyCache'
import { assembleBody, buildCaveats, buildMeta, validateData } from './assemble'
import * as stage from './collect'
import type { Env } from './collect'
import { companyHost } from './config'
import type { RunConfig } from './config'
import { readAudit, readServices, readWebsite, renderFiles, write, writeNarrativeRecord, writePartial } from './output'
import type { Rendered } from './output'
import type { MapsRunner } from './mapsLookup'
import { readManifest, writeManifest } from './runStore'
import { Notes, makeRunner, reasonOf, sectionOf } from './runner'
import type { Runner } from './runner'
import { reviewStep } from './reviewStep'
import { searchNote } from './searchNote'
import { termsStep } from './termsStep'
import type { TermsOutcome } from './termsStep'
import { FOUND_BY_WEBSITE, identifyCompany, locate, planTreatments, siteMismatchNote } from './setup'
import type { Identified } from './setup'
import type { Located } from './setup'
import type { RunOptions, RunOutcome } from './types'
import { collectedOf, gone } from './types'
import { plainReason } from '../collect/reason'
import { marketNote } from '../collect/typedCity'

// The orchestrator (card R3.2): runs the stages in dependency order, never lets one
// failed stage stop the report, validates the assembled data, then renders it.
// locations -> treatments -> [website, standing, grids, volumes] -> [aiCheck, backlinks fetch]
//   -> [otherNames, profiles] -> backlinks -> derive -> narrative -> render.

const emptyPlan = (reason: string): TreatmentPlan => ({ mode: 'derived', treatments: [], pairs: [], dropped: [], volumes: [], focusLocationId: null, volumeChecked: false, source: null, warnings: [reason] })

function manifestFor(o: RunOptions): { runDate: string } {
  const found = readManifest(o.runDir)
  if (found) return { runDate: found.runDate }
  const startedAt = new Date().toISOString()
  const runDate = o.runDate ?? startedAt.slice(0, 10)
  writeManifest(o.runDir, { startedAt, runDate, projectId: null, maxCalls: o.session.maxCalls })
  return { runDate }
}

// The terms step ends the stage: it emits the final treatments state, or stops the run when the admin cancels there.
async function plan(config: RunConfig, located: Located, o: RunOptions, notes: Notes, run: Runner): Promise<TermsOutcome> {
  run.emit('treatments', 'running')
  try {
    const saved = readServices(o.runDir)
    const got = await planTreatments(config, o.session, located, o.get, saved)
    if (got.derived) write(o.runDir, 'services.json', got.services)
    got.notes.forEach(n => notes.log(n))
    return await termsStep(config, located, o.session, got, o, run)
  } catch (e) {
    run.emit('treatments', 'unavailable', reasonOf(e))
    return { plan: emptyPlan(reasonOf(e)) }
  }
}

function noProfileNotes(located: Located, notes: Notes): void {
  for (const i of located.resolution.items) {
    if (i.state === 'no-profile') notes.add(6, `${i.location.label}: no Google Business Profile was matched (${i.reason}), so its front-door searches, grid and profile comparison are left out.`)
  }
}

// Every source the website section carries (sitemap crawl, browser) gets a local record in calls.json, so checkTrace finds it.
function sourcesOf(node: unknown, out: Map<string, { tool: string; query: string; at: string }> = new Map()): Map<string, { tool: string; query: string; at: string }> {
  if (Array.isArray(node)) node.forEach(v => sourcesOf(v, out))
  else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>
    const s = o.source as { tool?: unknown; query?: unknown; at?: unknown } | null | undefined
    if (s && typeof s.tool === 'string' && typeof s.query === 'string') out.set(`${s.tool}|${s.query}`, { tool: s.tool, query: s.query, at: typeof s.at === 'string' ? s.at : '' })
    Object.values(o).forEach(v => sourcesOf(v, out))
  }
  return out
}

function recordWebsite(env: Env, section: ReportData['website'], started: string, error: string | null): void {
  const have = env.session.calls().filter(c => c.local)
  for (const s of sourcesOf(section).values()) {
    // A re-crawl on a resumed run stamps the data with the run's clock; a record made by an earlier crawl starts later and would not cover it.
    const stamped = Date.parse(s.at)
    // Audit data is traced to the real OpenSEO calls in calls.json, not to a local record.
    if (env.session.calls().some(c => !c.local && c.tool === s.tool)) continue
    const covered = have.some(c => c.tool === s.tool && c.args.query === s.query && (Number.isNaN(stamped) || stamped >= Date.parse(c.startedAt) - 2000))
    if (!covered) env.session.recordLocal(s.tool, { query: s.query }, Number.isNaN(stamped) ? started : s.at, error === null, error, error === null ? { note: 'details are in website.json' } : null)
  }
}

// The audit runs first (free reads, or one paid audit when none is recent enough); its result is saved as
// audit.json. A resumed run with a saved website but no audit.json is an older run: no audit is read.
async function auditStage(env: Env, run: Runner, runDate: string): Promise<AuditResult | null> {
  const saved = readAudit(env.o.runDir)
  if (saved || readWebsite(env.o.runDir)) { run.emit('siteAudit', saved ? 'done' : 'skipped', saved ? 'read from the saved audit' : 'no audit in the saved run'); return saved }
  run.emit('siteAudit', 'running')
  const result = await stage.siteAudit(env, runDate)
  run.emit('siteAudit', result.state === 'ok' ? 'done' : 'unavailable', result.state === 'ok' ? `${result.evidence.pages} pages, ${result.evidence.reused ? 'reused' : 'new'}` : result.reason)
  // The audit may have been paid for: a failed write of the scratch copy must not lose its result.
  try { write(env.o.runDir, 'audit.json', result) } catch { /* the folder is a scratch copy */ }
  return result
}

// The audit and the crawl each fail alone: a paid audit that was started is not lost because the crawl broke, and a broken
// saved file or a failed write in one never takes the other stages' answers with it.
async function auditOrNull(env: Env, run: Runner, runDate: string): Promise<AuditResult | null> {
  try { return await auditStage(env, run, runDate) } catch (e) {
    run.emit('siteAudit', 'unavailable', reasonOf(e))
    env.notes.add(9, `OpenSEO audit evidence is not available: ${plainReason(e, 160)}`)
    return null
  }
}

async function crawlOrGone(env: Env, run: Runner, audit: AuditResult | null): Promise<ReportData['website']> {
  try { return await crawlSite(env, run, audit) } catch (e) {
    const reason = reasonOf(e)
    run.emit('website', 'unavailable', reason)
    return gone(reason) as ReportData['website']
  }
}

async function websiteStage(env: Env, run: Runner, runDate: string): Promise<ReportData['website']> {
  const audit = await auditOrNull(env, run, runDate)
  const section = await crawlOrGone(env, run, audit)
  const own = isOk(section) && audit?.state !== 'ok' ? section.sitemap.audit : undefined
  // The audit stage ran before the crawl and ended amber; once our own crawl has supplied the audit, it says so.
  if (own?.via === 'crawl') run.emit('siteAudit', 'done', `${own.pages} pages read by our own crawl, because the site blocks the OpenSEO audit crawler`)
  const crawl = isOk(section) ? { status: 'ok' as const, pagesFetched: section.sitemap.pagesFetched, urlsInSitemap: section.sitemap.urlsInSitemap, sitemapSizeKnown: section.sitemap.sitemapSizeKnown } : null
  try { auditNotes(audit, crawl, runDate, own?.via === 'crawl').forEach(t => env.notes.add(9, t)) } catch { /* the audit notes are extra; the section stands without them */ }
  return section
}

async function crawlSite(env: Env, run: Runner, audit: AuditResult | null): Promise<ReportData['website']> {
  const cached = readWebsite(env.o.runDir)
  if (cached) {
    run.emit('website', 'done', 'read from the saved crawl')
    recordWebsite(env, cached, readManifest(env.o.runDir)?.startedAt ?? new Date().toISOString(), null)
    return cached
  }
  const started = new Date().toISOString()
  const section = await run.section('website', () => stage.website(env, audit))
  recordWebsite(env, section as ReportData['website'], started, isOk(section) ? null : section.reason)
  write(env.o.runDir, 'website.json', section)
  return section as ReportData['website']
}

type Sections = Parameters<typeof assembleBody>[1]

async function collectAll(env: Env, run: Runner, runDate: string): Promise<Sections> {
  const [website, standing, grids, volumes] = await Promise.all([
    websiteStage(env, run, runDate),
    run.section('standing', () => stage.standing(env)),
    run.section('grids', () => stage.grids(env)),
    run.section('volumes', () => stage.volumes(env)),
  ])
  const [aiCheck, fetched] = await Promise.all([
    run.section('aiCheck', () => stage.aiCheck(env, standing as ReportData['standing'])),
    stage.backlinksFetch(env).catch((e: unknown) => gone(reasonOf(e))),
  ])
  const [otherNames, profiles] = await Promise.all([
    run.section('otherNames', () => stage.otherNames(env, standing as ReportData['standing'], aiCheck as ReportData['aiCheck'], fetched)),
    run.section('profiles', () => stage.profiles(env)),
  ])
  run.emit('backlinks', 'running')
  const backlinks = sectionOf(() => stage.backlinks(env, fetched, otherNames as ReportData['otherNames']))
  run.emit('backlinks', isOk(backlinks) ? 'done' : 'unavailable', isOk(backlinks) ? '' : backlinks.reason)
  return { standing, grids, otherNames, profiles, backlinks, volumes, aiCheck, website } as Sections
}

// Template-only narrative: no model call, the report's fixed wording from its own data. Set per run (narrativeMode) or for every run
// with the environment variable REPORT_NARRATIVE=template, so it can be switched without a deploy.
const templateOnly = (o: RunOptions): boolean => o.narrativeMode === 'template' || process.env.REPORT_NARRATIVE === 'template'

function narrativeOptions(o: RunOptions): JsonOptions {
  return { mode: 'handoff', cacheDir: path.join(o.runDir, 'narrative-cache'), handoffDir: path.join(o.runDir, 'narrative-handoff'), ...o.narrative }
}

// Assembly is code over data already collected, so a throw here is a bug, not a data problem; it must come back as a reason, not a crash.
export function assembleSafely(env: Env, sections: Sections, runDate: string): { body: ReportBody } | { reason: string } {
  try {
    const { session, notes, located } = env
    const caveats = buildCaveats(sections, located.meta, notes, session)
    return { body: assembleBody(buildMeta(env.config, located.meta, runDate, sections, caveats), sections).body }
  } catch (e) {
    // The exception text is for the log only: the reason reaches the report list and must stay generic.
    env.notes.log(`assembly failed: ${plainReason(e, 300)}`)
    return { reason: 'The report could not be put together from the collected data. The data was kept; try again or ask for a fix.' }
  }
}

function probeIssues(body: ReportBody): string[] | null {
  try {
    const probe = validateData({ ...body, narrative: fallbackNarrative(body) })
    return probe.ok ? null : probe.issues
  } catch (e) { return [`the template wording could not be built (${plainReason(e, 160)})`] }
}

interface Narrated { narrative: ReportData['narrative']; trail: NarrativeTrailEntry[]; unresolved?: Array<{ slot: string; reason: string }> }

// Only HandoffPending and CacheMissError leave this function; any other failure of the narrative step leaves the report on its fixed template wording.
async function narrate(env: Env, body: ReportBody): Promise<Narrated> {
  if (templateOnly(env.o)) return { narrative: fallbackNarrative(body), trail: [{ attempt: 0, kind: 'fallback', slot: '*', message: 'template text only, no model call' }] }
  try {
    const r = await writeNarrative(body, { json: narrativeOptions(env.o) })
    return { narrative: r.narrative, trail: r.narrativeTrail, unresolved: r.unresolved }
  } catch (e) {
    if (e instanceof HandoffPending || e instanceof CacheMissError) throw e
    return { narrative: fallbackNarrative(body), trail: [{ attempt: 0, kind: 'fallback', slot: '*', message: `the narrative step failed (${plainReason(e, 160)}), every slot is template text` }] }
  }
}

// The record is a diagnostic file; failing to write it must not fail a report whose text is fine.
function recordNarrative(o: RunOptions, body: ReportBody, done: Narrated): void {
  try { writeNarrativeRecord(o.runDir, validateNarrative(body, done.narrative), done.trail, vocabMode() === 'warn' ? vocabWarnings(body, done.narrative) : []) } catch { /* diagnostic only */ }
}

async function finish(env: Env, run: Runner, sections: Sections, runDate: string): Promise<RunOutcome> {
  const { session, o, notes } = env
  run.emit('derive', 'running')
  const made = assembleSafely(env, sections, runDate)
  if ('reason' in made) return unassembled(env, run, sections, made.reason)
  const { body } = made
  const issues = probeIssues(body)
  if (issues) { run.emit('derive', 'unavailable', 'the assembled data failed its checks'); return invalid(env, issues, sections) }
  run.emit('derive', 'done', `${body.findings.length} findings`)
  run.emit('narrative', 'running')
  let done: Narrated
  try { done = await narrate(env, body) } catch (e) {
    if (e instanceof HandoffPending) return pending(env, run, body, e)
    if (e instanceof CacheMissError) return failedAt(o, notes, `narrative: ${e.message}`, sections)
    return failedAt(o, notes, `narrative: ${plainReason(e, 300)}`, sections)
  }
  recordNarrative(o, body, done)
  // Text that still fails the writer's checks after repair and template is delivered, but the run says so.
  for (const i of done.unresolved ?? []) notes.log(`narrative: ${i.slot} still fails its wording check: ${i.reason}`)
  run.emit('narrative', 'done', done.trail[done.trail.length - 1]?.message ?? '')
  return render(env, run, { ...body, narrative: done.narrative })
}

// What was collected is kept in the run folder; the failed outcome names why there is no report.
function unassembled(env: Env, run: Runner, sections: Sections, reason: string): RunOutcome {
  run.emit('derive', 'unavailable', reason)
  try { write(env.o.runDir, 'data.measured.json', sections) } catch { /* the folder is a scratch copy */ }
  return failedAt(env.o, env.notes, reason, sections)
}

function invalid(env: Env, issues: string[], held: unknown): RunOutcome {
  write(env.o.runDir, 'data.invalid.issues.json', issues)
  const collected = collectedOf(held)
  return { status: 'invalid', runDir: env.o.runDir, issues, calls: env.session.calls(), warnings: env.notes.warnings, ...(collected ? { collected } : {}) }
}

function pending(env: Env, run: Runner, body: Parameters<typeof writePartial>[1], e: HandoffPending): RunOutcome {
  writePartial(env.o.runDir, body, { requestPath: e.requestPath, responsePath: e.responsePath })
  run.emit('narrative', 'waiting', e.requestPath)
  run.emit('render', 'skipped', 'waiting for the narrative')
  return { status: 'narrative-pending', runDir: env.o.runDir, requestPath: e.requestPath, responsePath: e.responsePath, calls: env.session.calls(), warnings: env.notes.warnings }
}

function checkedData(full: unknown): ReturnType<typeof validateData> {
  try { return validateData(full) } catch (e) { return { ok: false, issues: [`the data could not be checked (${plainReason(e, 160)})`] } }
}

async function render(env: Env, run: Runner, full: unknown): Promise<RunOutcome> {
  const { session, o, notes } = env
  const checked = checkedData(full)
  if (!checked.ok) return invalid(env, checked.issues, full)
  try { write(o.runDir, 'data.json', checked.data) } catch (e) { notes.log(`data.json was not written (${plainReason(e, 120)})`) }
  if (o.skipRender) { run.emit('render', 'skipped', 'skipRender'); return { status: 'complete', data: checked.data, html: '', pdf: Buffer.alloc(0), runDir: o.runDir, calls: session.calls(), warnings: notes.warnings, issues: [] } }
  return renderStage(env, run, checked.data)
}

// Rules for the drawn report. The renderer or Chrome failing, or a page count other than 13, is a failed run: the files
// that were written stay in the run folder for inspection, but a wrong report is never returned as complete.
// Text that overflows a page is a layout finding on a correct page count: the run stays complete and lists it in `issues`.
export async function renderStage(env: Env, run: Runner, data: ReportData, renderer: (d: ReportData, dir: string) => Promise<Rendered> = renderFiles): Promise<RunOutcome> {
  const { session, o, notes } = env
  run.emit('render', 'running')
  let out: Rendered
  try { out = await renderer(data, o.runDir) } catch (e) {
    const reason = `render: ${plainReason(e, 300)}`
    run.emit('render', 'unavailable', reason)
    return failedAt(o, notes, reason, data)
  }
  if (out.pageProblems.length) {
    const reason = `render: ${out.pageProblems.join('; ')}`
    run.emit('render', 'unavailable', reason)
    return failedAt(o, notes, reason, data)
  }
  run.emit('render', out.problems.length ? 'unavailable' : 'done', out.problems[0] ?? `${out.pdfPages} pages`)
  return { status: 'complete', data, html: out.html, pdf: out.pdf, runDir: o.runDir, calls: session.calls(), warnings: notes.warnings, issues: out.problems }
}

// `held`: what the run holds at this point (sections, body or data), kept on the outcome so a caller can save what was collected.
function failedAt(o: RunOptions, notes: Notes, reason: string, held?: unknown): RunOutcome {
  const collected = collectedOf(held)
  return { status: 'failed', runDir: o.runDir, reason, calls: o.session.calls(), warnings: notes.warnings, ...(collected ? { collected } : {}) }
}

const FINISH_FAILED = 'The report could not be finished after its data was collected.'

// Anything that throws after collection (a write to the scratch folder, a stage bug) is a failed outcome that still carries the paid sections.
async function finishSafely(env: Env, run: Runner, sections: Sections, runDate: string): Promise<RunOutcome> {
  try { return await finish(env, run, sections, runDate) } catch (e) {
    env.notes.log(`the report could not be finished (${plainReason(e, 200)})`)
    return failedAt(env.o, env.notes, FINISH_FAILED, sections)
  }
}

// Answers taken from the call cache were fetched before this run; the report says so, with the dates, so no figure passes as measured today.
function reuseNote(env: Env): void {
  const times = env.session.calls().flatMap(c => (c.cachedAt ? [c.cachedAt.slice(0, 10)] : [])).sort()
  if (!times.length) return
  const span = times[0] === times[times.length - 1] ? times[0] : `${times[0]} to ${times[times.length - 1]}`
  env.notes.add(13, `${times.length} of the answers behind this report were reused from stored results fetched ${span}. The rest were fetched while this report ran.`)
}

// Reads the site for the company's name and place. A throw is a failed run with a reason, before anything was bought.
async function identify(given: RunConfig, o: RunOptions, wrapRun: ((r: ActorRunner) => ActorRunner) | undefined): Promise<Identified> {
  try { return await identifyCompany(given, { get: o.get, ...(wrapRun ? { wrapRun } : {}) }) } catch (e) {
    return { config: given, caveat: null, failure: `the company could not be identified (${plainReason(e, 200)})` }
  }
}

export async function runReport(given: RunConfig, o: RunOptions): Promise<RunOutcome> {
  fs.mkdirSync(o.runDir, { recursive: true })
  const { runDate } = manifestFor(o)
  const notes = new Notes()
  const run = makeRunner(o.onProgress)
  run.emit('locations', 'running')
  const kept = o.apifyCache ? o.session.guard(o.apifyCache) : undefined
  const wrapRun = kept ? (r: ActorRunner): ActorRunner => cachedActorRunner(withStopSignal(r, o.session.stopSignal()), kept, keptHook(o.session)) : undefined
  const wrapMaps = kept ? (r: MapsRunner): MapsRunner => cachedMapsRunner(r, kept, keptHook(o.session)) : undefined
  const identified = await identify(given, o, wrapRun)
  if (identified.failure) { run.emit('locations', 'unavailable', identified.failure); return failedAt(o, notes, identified.failure) }
  if (identified.caveat) notes.add(13, identified.caveat)
  let located: Located
  try { located = await locate(identified.config, o.session, { ...(wrapMaps ? { wrapMaps } : {}), ...(identified.hints ? { hints: identified.hints } : {}) }) } catch (e) {
    run.emit('locations', 'unavailable', reasonOf(e))
    return failedAt(o, notes, plainReason(e, 300))
  }
  const config = located.config
  if (located.foundByWebsite) notes.add(13, FOUND_BY_WEBSITE)
  const mismatch = siteMismatchNote(companyHost(config.company.url), Object.values(located.locationUrls))
  if (mismatch) notes.add(13, mismatch)
  located.warnings.forEach(w => { const shown = marketNote(w); if (shown) notes.add(13, shown); else notes.log(w) })
  noProfileNotes(located, notes)
  run.emit('locations', 'done', `${located.resolved.length} of ${located.meta.length} with a Google profile`)
  const reviewed = await reviewStep(config, located, o, run)
  if ('cancelled' in reviewed) return failedAt(o, notes, reviewed.cancelled)
  const termed = await plan(reviewed.config, located, o, notes, run)
  if ('cancelled' in termed) return failedAt(o, notes, termed.cancelled)
  const env: Env = { config: reviewed.config, located, plan: termed.plan, session: o.session, o, notes }
  const sections = await collectAll(env, run, runDate)
  const searched = searchNote(env.config, env.plan)
  if (searched) notes.add(13, searched)
  reuseNote(env)
  return finishSafely(env, run, sections, runDate)
}
