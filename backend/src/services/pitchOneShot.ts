import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import { getObject, listObjects, purgeOlderThan, putObject } from '../lib/pitchStore'
import { anchorsFromTokens } from '../pitch/oneShot/anchors'
import type { Anchors } from '../pitch/oneShot/anchors'
import { extractSite } from '../pitch/oneShot/extract'
import { ingestSite } from '../pitch/oneShot/ingest'
import { clientFrom, runLoop } from '../pitch/oneShot/loop'
import type { ReportNotes } from '../pitch/oneShot/loop'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import type { GoogleProfile } from '../pitch/ingest/compose'
import { Facts } from '../pitch/types'
import { addVersion, getLatest, isId, listVersions, setLatest } from './pitchShare'

// One-shot page job. For a lead: the business facts are read from its site through Apify (or reused from the last run), the live site
// is read once for its design, the model writes the page, code measures it and the model repairs once. Every run becomes a version
// of the lead's page; the finished page is kept for good (pages/<id>), drafts and screenshots (runs/<id>) are swept after
// PITCH_RETENTION_DAYS. One run at a time per process (headless Chrome is heavy).

export const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/
export const AnchorsSchema = z.object({ groundHex: z.string().optional(), textHex: z.string().optional(), actionHex: z.string().optional(), accentHex: z.string().nullable().optional(), photoTreatment: z.string().nullable().optional(), tone: z.array(z.string()).optional(), wordmark: z.object({ imageUrl: z.string().nullable().optional() }).passthrough().nullable().optional() }).passthrough()

// One entry per stage the screen shows: inputs, site, write, check, repair, recheck, save. endedAt is set when the next begins.
export interface RunStep { key: string; startedAt: string; endedAt?: string; detail?: string }

export interface RunRecord {
  id: string; host: string; status: 'queued' | 'extracting' | 'writing' | 'done' | 'failed'; startedAt: string; updatedAt: string; startedBy: string
  leadId?: string; version?: number; step?: string; steps?: RunStep[]; finishedAt?: string
  error?: string; capUsd: number; modelUsd?: number; apifyUsd?: number; http?: number | null; extraction?: { sections: number; gaps: number; shots: number }
  calls?: Array<{ label: string; inTok: number; outTok: number; stop: string; usd: number }>; defectsFirst?: string[]; defectsFinal?: string[]; seoFailures?: number; notes?: string[]
}

export interface LeadInfo { id: string; name: string; trade: string; city: string; url: string; google: GoogleProfile; report?: ReportNotes | null }
export interface StartIn { host: string; by: string; lead?: LeadInfo; refresh?: boolean }

const num = (k: string, d: number): number => { const n = Number(process.env[k]); return Number.isFinite(n) && n > 0 ? n : d }
export const capPerRun = (): number => num('PITCH_ONESHOT_CAP_USD', 2)
const dailyRuns = (): number => num('PITCH_ONESHOT_DAILY', 3)
export const retentionDays = (): number => num('PITCH_RETENTION_DAYS', 7)
const runKey = (id: string, name: string): string => `runs/${id}/${name}`
const pageKey = (id: string, name: string): string => `pages/${id}/${name}`
let busy = false

const json = (v: unknown): string => JSON.stringify(v, null, 1)
async function save(rec: RunRecord, patch: Partial<RunRecord> = {}): Promise<RunRecord> {
  Object.assign(rec, patch, { updatedAt: new Date().toISOString() })
  await putObject(runKey(rec.id, 'run.json'), json(rec), 'application/json')
  return rec
}

// Closes the open step (with an optional note about it) and, unless key is null, opens the next one.
async function mark(rec: RunRecord, key: string | null, noteOnPrevious?: string): Promise<void> {
  const now = new Date().toISOString()
  const steps = rec.steps ?? []
  const open = steps[steps.length - 1]
  if (open && !open.endedAt) { open.endedAt = now; if (noteOnPrevious) open.detail = noteOnPrevious }
  if (key) steps.push({ key, startedAt: now })
  await save(rec, { steps, step: key ?? rec.step })
}

export async function getRun(id: string): Promise<RunRecord | null> {
  const b = (await getObject(runKey(id, 'run.json'))) ?? (await getObject(pageKey(id, 'run.json')))
  if (!b) return null
  const rec = JSON.parse(b.toString('utf8')) as RunRecord
  // A restart mid-run leaves the record in a working state for good; say so instead of waiting forever.
  if (['queued', 'extracting', 'writing'].includes(rec.status) && !busy && Date.now() - Date.parse(rec.updatedAt) > 15 * 60_000) return { ...rec, status: 'failed', error: 'the server restarted or the run stalled' }
  return rec
}

const readJson = async <T>(key: string): Promise<T | null> => { const b = await getObject(key); return b ? (JSON.parse(b.toString('utf8')) as T) : null }
async function loadInputs(host: string): Promise<{ facts: Facts | null; anchors: Anchors | null }> {
  const f = await readJson<unknown>(`inputs/${host}/facts.json`)
  const a = await readJson<unknown>(`inputs/${host}/anchors.json`)
  return { facts: f ? Facts.parse(f) : null, anchors: a ? (AnchorsSchema.parse(a) as unknown as Anchors) : null }
}
export async function saveInputs(host: string, facts: unknown, anchors: unknown): Promise<void> {
  await putObject(`inputs/${host}/facts.json`, json(Facts.parse(facts)), 'application/json')
  await putObject(`inputs/${host}/anchors.json`, json(AnchorsSchema.parse(anchors)), 'application/json')
}

async function todaysRuns(): Promise<number> {
  const since = Date.now() - 24 * 3_600_000
  return (await listObjects('runs/')).filter(o => o.key.endsWith('/run.json') && o.modified.getTime() > since).length
}

export async function startRun(i: StartIn): Promise<{ ok: true; id: string } | { ok: false; code: number; error: string }> {
  if (!HOST_RE.test(i.host)) return { ok: false, code: 400, error: 'host must be a domain such as example.com' }
  if (busy) return { ok: false, code: 409, error: 'a run is already in progress' }
  if (!process.env.ANTHROPIC_API_KEY || !process.env.APIFY_API_TOKEN1) return { ok: false, code: 503, error: 'model or scraper credentials are not configured' }
  if (!i.lead && !(await getObject(`inputs/${i.host}/facts.json`))) return { ok: false, code: 404, error: 'no prepared inputs for this host' }
  if ((await todaysRuns()) >= dailyRuns()) return { ok: false, code: 429, error: 'daily run limit reached' }
  const now = new Date().toISOString()
  const rec: RunRecord = { id: randomUUID(), host: i.host, status: 'queued', startedAt: now, updatedAt: now, startedBy: i.by, capUsd: capPerRun(), leadId: i.lead?.id }
  busy = true
  await save(rec)
  if (i.lead) await setLatest(i.lead.id, rec.id)
  void execute(rec, i).finally(() => { busy = false })
  return { ok: true, id: rec.id }
}

async function execute(rec: RunRecord, i: StartIn): Promise<void> {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-'))
  let renderer: LocalRenderer | null = null
  try {
    await mark(rec, 'inputs')
    const saved = i.refresh ? { facts: null, anchors: null } : await loadInputs(i.host)
    let facts = saved.facts
    let ingestModelUsd = 0, factsNote = 'facts reused from the last run'
    if (!facts) {
      if (!i.lead) throw new Error('no prepared inputs for this host')
      const g = await ingestSite(process.env.APIFY_API_TOKEN1!, { url: i.lead.url, name: i.lead.name, trade: i.lead.trade, city: i.lead.city, google: i.lead.google })
      facts = g.facts; ingestModelUsd = g.modelUsd
      await putObject(`inputs/${i.host}/facts.json`, json(facts), 'application/json')
      factsNote = `${g.pages} pages read · ${facts.services.length} services · ${facts.photos.supporting.length + (facts.photos.hero ? 1 : 0)} photos · $${(g.apifyUsd + g.modelUsd).toFixed(2)}${g.unknowns.length ? ` · not found: ${g.unknowns.join(', ')}` : ''}`
      await save(rec, { apifyUsd: g.apifyUsd })
    }
    await save(rec, { status: 'extracting' })
    await mark(rec, 'site', factsNote)
    const x = await extractSite(process.env.APIFY_API_TOKEN1!, facts.business.url)
    const anchors = saved.anchors ?? anchorsFromTokens(x.raw.tokens)
    if (!saved.anchors) await putObject(`inputs/${i.host}/anchors.json`, json(anchors), 'application/json')
    await putObject(runKey(rec.id, 'dna.md'), x.dna, 'text/markdown')
    for (const s of x.shots) await putObject(runKey(rec.id, `shots/${s.y}.jpg`), s.jpg, 'image/jpeg')
    await save(rec, { status: 'writing', apifyUsd: (rec.apifyUsd ?? 0) + x.usd, http: x.http, extraction: { sections: x.cov.sections, gaps: x.cov.gaps.length, shots: x.shots.length } })
    if (!x.shots.length) throw new Error('the live site returned no screenshots')

    renderer = new LocalRenderer()
    const shots = await Promise.all(x.shots.map(async s => ({ y: s.y, jpg: (await getObject(runKey(rec.id, `shots/${s.y}.jpg`))) ?? s.jpg })))
    // The loop reports write, check, repair and recheck; its first call closes 'site' with what was read from the live site.
    let started = false
    const onStep = async (step: string, note?: string): Promise<void> => {
      const siteNote = `${x.cov.sections} sections, ${x.shots.length} screenshots read ($${x.usd.toFixed(2)})`
      if (!started) { started = true; await mark(rec, 'write', siteNote); return }
      await mark(rec, step === 'end' ? null : step, note)
    }
    const r = await runLoop({ client: clientFrom(facts, anchors as unknown as Record<string, any>, null, i.lead?.report ?? null, `${i.host}:${i.lead ? (await listVersions(i.lead.id)).length : 0}`), dna: x.dna, targetShots: shots, renderer, workDir: work, budget: { capUsd: rec.capUsd, spentUsd: ingestModelUsd }, onStep })
    await mark(rec, 'save')
    await putObject(runKey(rec.id, 'page-1.html'), r.page1, 'text/html')
    if (r.page2) await putObject(runKey(rec.id, 'page-2.html'), r.page2, 'text/html')
    const line = (d: { code: string; where: string }): string => `${d.code} ${d.where}`
    await mark(rec, null, 'page and run record kept')
    let version: number | undefined
    if (rec.leadId) version = (await addVersion(rec.leadId, { runId: rec.id, createdAt: new Date().toISOString(), host: rec.host, modelUsd: r.usd + ingestModelUsd, apifyUsd: rec.apifyUsd ?? 0, defects: r.measured.defects.length, seoFailures: r.measured.seoFailures })).version
    await save(rec, { status: 'done', version, finishedAt: new Date().toISOString(), modelUsd: r.usd + ingestModelUsd, calls: r.calls, defectsFirst: r.first.defects.map(line), defectsFinal: r.measured.defects.map(line), seoFailures: r.measured.seoFailures, notes: r.measured.notes })
    // The finished page and its record are kept for good (pages/); drafts, screenshots and the design record under runs/ expire.
    await putObject(pageKey(rec.id, 'final.html'), r.html, 'text/html')
    await putObject(pageKey(rec.id, 'run.json'), json(rec), 'application/json')
  } catch (e) {
    // Clients see a short message; details stay in the server log.
    process.stderr.write(`pitch run ${rec.id} failed: ${e instanceof Error ? e.stack : e}\n`)
    const message = e instanceof Error ? e.message.slice(0, 300) : 'unknown error'
    await mark(rec, null, 'stopped').catch(() => undefined)
    await save(rec, { status: 'failed', error: message, finishedAt: new Date().toISOString() }).catch(() => undefined)
  } finally {
    renderer?.close()
    fs.rmSync(work, { recursive: true, force: true })
  }
}

// What the lead screen shows: every version of the lead's page (newest first) and the latest run, which may still be working.
export async function leadState(leadId: string): Promise<{ versions: Awaited<ReturnType<typeof listVersions>>; latest: RunRecord | null }> {
  const runId = await getLatest(leadId)
  return { versions: await listVersions(leadId), latest: runId && isId(runId) ? await getRun(runId) : null }
}

export const finalPage = (id: string): Promise<Buffer | null> => getObject(pageKey(id, 'final.html'))

// Railway buckets have no expiry rules, so retention is ours. Only runs/ expires; pages/, links/, leads/ and inputs/ are kept.
export async function sweep(): Promise<number> { return purgeOlderThan('runs/', retentionDays()) }
export function startSweeper(): void {
  if (!process.env.PITCH_S3_BUCKET) return
  const tick = (): void => { sweep().then(n => { if (n) process.stderr.write(`pitch storage: removed ${n} old objects\n`) }).catch(e => process.stderr.write(`pitch storage sweep failed: ${e instanceof Error ? e.message : e}\n`)) }
  setTimeout(tick, 60_000).unref()
  setInterval(tick, 24 * 3_600_000).unref()
}
