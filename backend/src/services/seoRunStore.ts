import pool from '../db/client'
import type { CallRecord } from '../report/run/runStore'
import type { Progress } from '../report/run/types'
import type { ReviewAnswer, ReviewQuestion } from '../report/run/reviewStep'
import { resolveSector } from '../lib/sector'
import { ESTIMATE_TTL_MIN } from './seoRunConfig'

// Everything the report runner and its routes read or write in Postgres. The tokens never
// get here: run_calls holds tool names, arguments and outcomes, not responses.

export const STALE_MIN = 20

export interface StoredEstimate {
  id: string; created_by: string; lead_id: string | null; business_type: string
  config: unknown; max_calls: number; plan_hash: string; request: unknown
}

// The app adds the input columns itself on first use (as partial_json below), so a deploy does not wait for 15_migration.sql.
// seo_run_estimates.request: the form as the admin sent it. seo_reports.user_input: the answers the run's questions got.
let inputColumnsReady: Promise<void> | null = null
export function ensureInputColumns(): Promise<void> {
  inputColumnsReady ??= Promise.all([
    pool.query('ALTER TABLE seo_run_estimates ADD COLUMN IF NOT EXISTS request JSONB'),
    pool.query('ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS user_input JSONB'),
  ]).then(() => undefined).catch((e: unknown) => { inputColumnsReady = null; throw e })
  return inputColumnsReady
}

export async function loadEstimate(id: string, user: string): Promise<StoredEstimate | null> {
  const { rows } = await pool.query<StoredEstimate>(
    `SELECT id, created_by, lead_id, business_type, config, max_calls, plan_hash, request FROM seo_run_estimates
     WHERE id=$1 AND created_by=$2 AND consumed_at IS NULL AND created_at > now() - make_interval(mins => $3)`,
    [id, user, ESTIMATE_TTL_MIN])
  return rows[0] ?? null
}

// Single use: the second of two concurrent starts on one estimate gets no row.
export async function consumeEstimate(id: string): Promise<boolean> {
  const { rowCount } = await pool.query('UPDATE seo_run_estimates SET consumed_at=now() WHERE id=$1 AND consumed_at IS NULL', [id])
  return rowCount === 1
}

export async function runIsBusy(leadId: string | null, domain: string): Promise<boolean> {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM seo_reports WHERE report_version=2 AND status='running'
       AND COALESCE(progress_at, created_at) > now() - make_interval(mins => $3) AND (domain=$1 OR lead_id=$2)`,
    [domain, leadId, STALE_MIN])
  return (rowCount ?? 0) > 0
}

export interface NewRun {
  domain: string; targetUrl: string; businessType: string; businessName: string; city: string | null
  leadId: string | null; config: unknown; maxCalls: number; estimateId: string
}

export const RUN_COLUMNS = 'id, domain, version, business_type, status, error, template_id, slug, lead_id, progress, created_at, completed_at, report_version, pdf_status'

export async function insertRun(r: NewRun): Promise<Record<string, unknown>> {
  const { rows } = await pool.query(
    `INSERT INTO seo_reports (domain, version, target_url, business_type, business_name, city, lead_id, report_version, run_config, run_max_calls, run_calls_used, estimate_id, stage_progress, progress_at)
     VALUES ($1, COALESCE((SELECT MAX(version) FROM seo_reports WHERE domain=$1), 0) + 1, $2, $3, $4, $5, $6, 2, $7, $8, 0, $9, '[]'::jsonb, now())
     RETURNING ${RUN_COLUMNS}`,
    [r.domain, r.targetUrl, r.businessType, r.businessName, r.city, r.leadId, JSON.stringify(r.config), r.maxCalls, r.estimateId])
  return rows[0]
}

// Best effort: a failed progress write must never fail the report itself.
export async function writeProgress(id: string, latest: Progress[], used: number): Promise<void> {
  const last = latest[latest.length - 1]
  await pool.query(
    'UPDATE seo_reports SET stage_progress=$2, progress=$3, run_calls_used=$4, progress_at=now() WHERE id=$1',
    [id, JSON.stringify(latest), last?.stage ?? null, used]).catch(() => undefined)
}

export interface Finished {
  status: 'complete' | 'partial'; data: unknown; pdf: Buffer | null; pdfStatus: 'ready' | 'unavailable'; pdfNote: string | null
  calls: unknown; used: number; narrativeSource: 'ai' | 'handoff' | 'template'; profileCategory: string | null
}

// The lead's category is read here, not at the estimate, because the estimate may run before a lead exists.
async function detectedSector(id: string, profileCategory: string | null): Promise<string> {
  const { rows } = await pool.query<{ lead_category: string | null }>(
    'SELECT l.category AS lead_category FROM seo_reports r LEFT JOIN leads l ON l.id = r.lead_id WHERE r.id=$1', [id])
  return resolveSector('', profileCategory, rows[0]?.lead_category ?? null)
}

export async function finishRun(id: string, f: Finished): Promise<void> {
  const sector = await detectedSector(id, f.profileCategory)
  await pool.query(
    `UPDATE seo_reports SET status=$2, report_json=$3, report_pdf=$4, pdf_status=$5, pdf_note=$6, run_calls=$7, run_calls_used=$8,
       narrative_source=$9, business_type=CASE WHEN business_type='' THEN $10 ELSE business_type END,
       progress='done', progress_at=now(), completed_at=now(), error=NULL WHERE id=$1 AND status='running'`,
    [id, f.status, JSON.stringify(f.data), f.pdf, f.pdfStatus, f.pdfNote, JSON.stringify(f.calls), f.used, f.narrativeSource, sector])
}

export async function failRun(id: string, message: string, calls: unknown, used: number): Promise<void> {
  await pool.query(
    `UPDATE seo_reports SET status='failed', error=$2, run_calls=$3, run_calls_used=$4, progress_at=now(), completed_at=now() WHERE id=$1 AND status='running'`,
    [id, message, JSON.stringify(calls), used]).catch(() => undefined)
}

// The type the admin picked at the review question, as the report should list it. Google's own primary category is used when
// the admin chose Google's categories; a cancel (or no category) keeps what the row already has.
export function answeredType(q: Pick<ReviewQuestion, 'google'>, answer: ReviewAnswer): string | null {
  if (answer.choice === 'typed') return answer.type.trim() || null
  if (answer.choice === 'google') return q.google[0]?.categories[0]?.trim() || null
  return null
}

// Best effort, like the progress writes: the Type column must never fail the run. The status guard keeps a finished row as it is.
export async function setBusinessType(id: string, type: string): Promise<void> {
  await pool.query("UPDATE seo_reports SET business_type=$2 WHERE id=$1 AND status='running'", [id, type]).catch(() => undefined)
}

// Best effort, like the progress writes: a failed save of an answer must never fail the run that asked. Keys are fixed by the caller.
export async function appendUserInput(id: string, key: string, value: unknown): Promise<void> {
  try {
    await ensureInputColumns()
    await pool.query(
      "UPDATE seo_reports SET user_input = COALESCE(user_input, '{}'::jsonb) || jsonb_build_object($2::text, $3::jsonb) WHERE id=$1",
      [id, key, JSON.stringify(value ?? null)])
  } catch { /* the saved input is a record; the run goes on without it */ }
}

// What a run that failed after collecting had collected (seo_reports.partial_json). The typed sections only: no call log, no raw
// response, no narrative. Kept so the paid data outlives the run folder; resume and people read it with loadPartial.
// 1 MB of JSON text: a whole Glow report's sections are about 60 KB, so this leaves a wide margin and bounds the row.
export const PARTIAL_CAP_BYTES = 1_000_000
const WRAPPER_BYTES = 1_000

export interface StoredPartial { savedAt: string; status: 'failed' | 'invalid'; sections: Record<string, unknown>; omitted: string[] }

// Sections are kept whole or left out whole, smallest first, so one oversize section cannot push out the others. Omitted ones are named.
export function packPartial(status: StoredPartial['status'], sections: Record<string, unknown>, now: Date = new Date()): StoredPartial {
  const sized = Object.entries(sections).map(([name, value]) => ({ name, value, bytes: Buffer.byteLength(JSON.stringify(value) ?? 'null') }))
  const kept = new Set<string>()
  let total = WRAPPER_BYTES
  for (const s of [...sized].sort((a, b) => a.bytes - b.bytes)) {
    if (total + s.bytes > PARTIAL_CAP_BYTES) continue
    total += s.bytes
    kept.add(s.name)
  }
  return {
    savedAt: now.toISOString(), status,
    sections: Object.fromEntries(sized.filter(s => kept.has(s.name)).map(s => [s.name, s.value])),
    omitted: sized.filter(s => !kept.has(s.name)).map(s => s.name),
  }
}

// The app adds the column itself on first use, as the call cache does its table, so a deploy does not wait for the migration file.
let columnReady: Promise<void> | null = null
function ensureColumn(): Promise<void> {
  columnReady ??= pool.query('ALTER TABLE seo_reports ADD COLUMN IF NOT EXISTS partial_json JSONB').then(() => undefined).catch((e: unknown) => { columnReady = null; throw e })
  return columnReady
}

export async function savePartial(id: string, partial: StoredPartial): Promise<void> {
  await ensureColumn()
  await pool.query('UPDATE seo_reports SET partial_json=$2::jsonb WHERE id=$1', [id, JSON.stringify(partial)])
}

export async function loadPartial(id: string): Promise<StoredPartial | null> {
  try {
    const { rows } = await pool.query<{ partial_json: StoredPartial | null }>('SELECT partial_json FROM seo_reports WHERE id=$1', [id])
    return rows[0]?.partial_json ?? null
  } catch (e) {
    if ((e as { code?: string } | null)?.code === '42703') return null
    throw e
  }
}

// Proof of life while a stage is silent (a paid audit is polled for minutes without a stage change). Only a running row moves.
export async function touchRun(id: string): Promise<void> {
  await pool.query("UPDATE seo_reports SET progress_at=now() WHERE id=$1 AND status='running'", [id]).catch(() => undefined)
}

// A server restart mid-run leaves a row 'running'; no progress for STALE_MIN means it died. A run this process is still working
// on (`working`) is never swept, however quiet its stage: failing its row would throw away the report when it finishes.
export async function failStaleRuns(working: string[] = []): Promise<void> {
  await pool.query(
    `UPDATE seo_reports SET status='failed', error='Run was interrupted' WHERE report_version=2 AND status='running'
       AND COALESCE(progress_at, created_at) < now() - make_interval(mins => $1) AND NOT (id::text = ANY($2::text[]))`, [STALE_MIN, working])
}

export interface StatusRow {
  id: string; status: string; error: string | null; created_at: Date; completed_at: Date | null; progress_at: Date | null
  stage_progress: Progress[] | null; run_max_calls: number | null; run_calls_used: number | null
  pdf_status: string | null; pdf_note: string | null; narrative_source: string | null; report_version: number
}

export async function readStatus(id: string): Promise<StatusRow | null> {
  const { rows } = await pool.query<StatusRow>(
    `SELECT id, status, error, created_at, completed_at, progress_at, stage_progress, run_max_calls, run_calls_used,
            pdf_status, pdf_note, narrative_source, report_version FROM seo_reports WHERE id=$1`, [id])
  return rows[0] ?? null
}

export interface DataRow { report_json: unknown; report_pdf: Buffer | null; pdf_status: string | null; pdf_note: string | null; domain: string; version: number; report_version: number }

export async function readDataRow(id: string, withPdf: boolean): Promise<DataRow | null> {
  const { rows } = await pool.query<DataRow>(
    `SELECT report_json, ${withPdf ? 'report_pdf' : 'NULL::bytea AS report_pdf'}, pdf_status, pdf_note, domain, version, report_version FROM seo_reports WHERE id=$1`, [id])
  return rows[0] ?? null
}

// The call log kept in the row: what ran, never what came back.
export const callLog = (calls: CallRecord[]): unknown =>
  calls.map(c => ({ n: c.n, tool: c.tool, args: c.args, ok: c.ok, error: c.error, bytes: c.bytes, startedAt: c.startedAt, endedAt: c.endedAt, ...(c.local ? { local: true } : {}), ...(c.cachedAt ? { cachedAt: c.cachedAt } : {}) }))
