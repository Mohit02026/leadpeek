import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'
import { getObject, listObjects, purgeOlderThan, putObject } from '../lib/pitchStore'
import { extractSite } from '../pitch/oneShot/extract'
import { clientFrom, runLoop } from '../pitch/oneShot/loop'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { Facts } from '../pitch/types'

// Admin-run one-shot page job: prepared client inputs (facts + brand anchors) come from the bucket, the live site is read once
// through Apify, the model writes the page, code measures it and the model repairs once. Everything is stored under runs/<id>/
// and swept after PITCH_RETENTION_DAYS. One run at a time per process (headless Chrome is heavy).

export const HOST_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/
export const AnchorsSchema = z.object({ groundHex: z.string().optional(), textHex: z.string().optional(), actionHex: z.string().optional(), accentHex: z.string().nullable().optional(), photoTreatment: z.string().nullable().optional(), tone: z.array(z.string()).optional(), wordmark: z.object({ imageUrl: z.string().nullable().optional() }).passthrough().nullable().optional() }).passthrough()

export interface RunRecord {
  id: string; host: string; status: 'queued' | 'extracting' | 'writing' | 'done' | 'failed'; startedAt: string; updatedAt: string; startedBy: string
  error?: string; capUsd: number; modelUsd?: number; apifyUsd?: number; http?: number | null; extraction?: { sections: number; gaps: number; shots: number }
  calls?: Array<{ label: string; inTok: number; outTok: number; stop: string; usd: number }>; defectsFirst?: string[]; defectsFinal?: string[]; seoFailures?: number; notes?: string[]
}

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

export async function getRun(id: string): Promise<RunRecord | null> {
  const b = (await getObject(runKey(id, 'run.json'))) ?? (await getObject(pageKey(id, 'run.json')))
  if (!b) return null
  const rec = JSON.parse(b.toString('utf8')) as RunRecord
  // A restart mid-run leaves the record in a working state for good; say so instead of waiting forever.
  if (['queued', 'extracting', 'writing'].includes(rec.status) && !busy && Date.now() - Date.parse(rec.updatedAt) > 15 * 60_000) return { ...rec, status: 'failed', error: 'the server restarted or the run stalled' }
  return rec
}

export async function saveInputs(host: string, facts: unknown, anchors: unknown): Promise<void> {
  await putObject(`inputs/${host}/facts.json`, json(Facts.parse(facts)), 'application/json')
  await putObject(`inputs/${host}/anchors.json`, json(AnchorsSchema.parse(anchors)), 'application/json')
}

async function todaysRuns(): Promise<number> {
  const since = Date.now() - 24 * 3_600_000
  return (await listObjects('runs/')).filter(o => o.key.endsWith('/run.json') && o.modified.getTime() > since).length
}

export async function startRun(host: string, by: string): Promise<{ ok: true; id: string } | { ok: false; code: number; error: string }> {
  if (!HOST_RE.test(host)) return { ok: false, code: 400, error: 'host must be a domain such as example.com' }
  if (busy) return { ok: false, code: 409, error: 'a run is already in progress' }
  if (!process.env.ANTHROPIC_API_KEY || !process.env.APIFY_API_TOKEN1) return { ok: false, code: 503, error: 'model or scraper credentials are not configured' }
  if (!(await getObject(`inputs/${host}/facts.json`)) || !(await getObject(`inputs/${host}/anchors.json`))) return { ok: false, code: 404, error: 'no prepared inputs for this host' }
  if ((await todaysRuns()) >= dailyRuns()) return { ok: false, code: 429, error: 'daily run limit reached' }
  const now = new Date().toISOString()
  const rec: RunRecord = { id: randomUUID(), host, status: 'queued', startedAt: now, updatedAt: now, startedBy: by, capUsd: capPerRun() }
  busy = true
  await save(rec)
  void execute(rec).finally(() => { busy = false })
  return { ok: true, id: rec.id }
}

async function execute(rec: RunRecord): Promise<void> {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pitch-'))
  let renderer: LocalRenderer | null = null
  try {
    const facts = Facts.parse(JSON.parse((await getObject(`inputs/${rec.host}/facts.json`))!.toString('utf8')))
    const anchors = AnchorsSchema.parse(JSON.parse((await getObject(`inputs/${rec.host}/anchors.json`))!.toString('utf8')))
    await save(rec, { status: 'extracting' })
    const x = await extractSite(process.env.APIFY_API_TOKEN1!, facts.business.url)
    await putObject(runKey(rec.id, 'dna.md'), x.dna, 'text/markdown')
    for (const s of x.shots) await putObject(runKey(rec.id, `shots/${s.y}.jpg`), s.jpg, 'image/jpeg')
    await save(rec, { status: 'writing', apifyUsd: x.usd, http: x.http, extraction: { sections: x.cov.sections, gaps: x.cov.gaps.length, shots: x.shots.length } })
    if (!x.shots.length) throw new Error('the live site returned no screenshots')

    renderer = new LocalRenderer()
    const shots = await Promise.all(x.shots.map(async s => ({ y: s.y, jpg: (await getObject(runKey(rec.id, `shots/${s.y}.jpg`))) ?? s.jpg })))
    const r = await runLoop({ client: clientFrom(facts, anchors), dna: x.dna, targetShots: shots, renderer, workDir: work, budget: { capUsd: rec.capUsd, spentUsd: 0 } })
    await putObject(runKey(rec.id, 'page-1.html'), r.page1, 'text/html')
    if (r.page2) await putObject(runKey(rec.id, 'page-2.html'), r.page2, 'text/html')
    const line = (d: { code: string; where: string }): string => `${d.code} ${d.where}`
    await save(rec, { status: 'done', modelUsd: r.usd, calls: r.calls, defectsFirst: r.first.defects.map(line), defectsFinal: r.measured.defects.map(line), seoFailures: r.measured.seoFailures, notes: r.measured.notes })
    // The finished page and its record are kept for good (pages/); drafts, screenshots and the design record under runs/ expire.
    await putObject(pageKey(rec.id, 'final.html'), r.html, 'text/html')
    await putObject(pageKey(rec.id, 'run.json'), json(rec), 'application/json')
  } catch (e) {
    // Clients see a short message; details stay in the server log.
    process.stderr.write(`pitch run ${rec.id} failed: ${e instanceof Error ? e.stack : e}\n`)
    await save(rec, { status: 'failed', error: e instanceof Error ? e.message.slice(0, 300) : 'unknown error' }).catch(() => undefined)
  } finally {
    renderer?.close()
    fs.rmSync(work, { recursive: true, force: true })
  }
}

// Preview links carry an expiring signature so the page opens in a browser without an auth header.
const sign = (id: string, exp: number): string => createHmac('sha256', process.env.JWT_SECRET ?? '').update(`${id}.${exp}`).digest('hex')
export const previewToken = (id: string, minutes: number): string => { const exp = Date.now() + minutes * 60_000; return `${exp}.${sign(id, exp)}` }
export function previewValid(id: string, token: string): boolean {
  const [exp, sig] = token.split('.')
  if (!exp || !sig || Number(exp) < Date.now() || !process.env.JWT_SECRET) return false
  const want = Buffer.from(sign(id, Number(exp))), got = Buffer.from(sig)
  return want.length === got.length && timingSafeEqual(want, got)
}
export const finalPage = (id: string): Promise<Buffer | null> => getObject(pageKey(id, 'final.html'))

// Railway buckets have no expiry rules, so retention is ours. Only runs/ expires; pages/ and inputs/ are kept.
export async function sweep(): Promise<number> { return purgeOlderThan('runs/', retentionDays()) }
export function startSweeper(): void {
  if (!process.env.PITCH_S3_BUCKET) return
  const tick = (): void => { sweep().then(n => { if (n) process.stderr.write(`pitch storage: removed ${n} old objects\n`) }).catch(e => process.stderr.write(`pitch storage sweep failed: ${e instanceof Error ? e.message : e}\n`)) }
  setTimeout(tick, 60_000).unref()
  setInterval(tick, 24 * 3_600_000).unref()
}
