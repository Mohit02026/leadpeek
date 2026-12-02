import { Router } from 'express'
import type { Response } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { parseRunData } from '../lib/seoFactsRun'
import { STAGES } from '../report/run/types'
import { startRun } from '../services/seoReportRun'
import { citySuggestions } from '../services/seoCities'
import { checkServices } from '../services/seoHealth'
import { MIN_MATCH, purgeCache } from '../services/callCacheStore'
import { answerReview, pendingQuestion } from '../services/seoReviewState'
import { EstimateRequest, RequestError, createEstimate } from '../services/seoRunConfig'
import { NO_PDF_NOTE, htmlReport } from '../services/seoRunRender'
import { readDataRow, readStatus } from '../services/seoRunStore'
import type { StatusRow } from '../services/seoRunStore'
import type { AuthRequest } from '../middleware/auth'

// The 13-page report: estimate, start, progress, data, HTML and PDF. Mounted inside seoRouter, so
// requireAuth and requireAdmin already ran (the app has one admin role and no per-row owner; an
// estimate is bound to the admin who asked for it).

export const seoRunRouter = Router()

const limit = (max: number) => rateLimit({
  windowMs: 10 * 60_000, limit: max, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => (req as AuthRequest).user?.username ?? 'anonymous',
  message: { error: 'Too many requests, try again in a few minutes' },
})

const idOf = (raw: unknown): string | null => {
  const parsed = z.string().uuid().safeParse(raw)
  return parsed.success ? parsed.data : null
}

function fail(res: Response, e: unknown, fallback: string): void {
  if (e instanceof RequestError) { res.status(e.status).json({ error: e.message, ...(e.extra ?? {}) }); return }
  res.status(500).json({ error: fallback })
}

// Typing makes many requests, so this limit is far above the estimate's; the list is a local lookup with no paid call. Declared here,
// before the /:id routes in seo.ts, so "cities" is never read as a report id.
seoRunRouter.get('/cities', limit(240), (req, res) => {
  try {
    const result = citySuggestions(req.query)
    res.status(result.status).json(result.body)
  } catch { res.status(500).json({ error: 'Could not look up cities' }) }
})

// Stored answers of earlier runs: count what a word matches (apply false) or remove it (apply true). Admin only, like the whole router.
const PurgeBody = z.object({ match: z.string().trim().min(MIN_MATCH).max(120), apply: z.boolean().default(false) }).strict()
seoRunRouter.post('/cache/purge', limit(30), async (req, res) => {
  const parsed = PurgeBody.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: `Type at least ${MIN_MATCH} characters` }); return }
  try {
    res.json(await purgeCache(parsed.data.match, parsed.data.apply))
  } catch { res.status(500).json({ error: 'Could not reach the stored answers' }) }
})

// The form's "Check services" button. Declared before the /:id routes so "health" is never read as a report id.
seoRunRouter.get('/health', limit(20), async (_req, res) => {
  try { res.json(await checkServices()) } catch { res.status(500).json({ error: 'Could not check the services' }) }
})

seoRunRouter.post('/estimate', limit(30), async (req: AuthRequest, res) => {
  const parsed = EstimateRequest.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Check the form: some values are not valid' }); return }
  try {
    res.json(await createEstimate(req.user?.username ?? 'admin', parsed.data))
  } catch (e) { fail(res, e, 'Could not build the estimate') }
})

seoRunRouter.post('/start', limit(8), async (req: AuthRequest, res) => {
  try {
    res.status(201).json(await startRun(req.user?.username ?? 'admin', req.body))
  } catch (e) { fail(res, e, 'Could not start the report') }
})

// The stage list is fixed; a stage the run has not reached yet is 'pending'.
function statusView(row: StatusRow): Record<string, unknown> {
  const seen = new Map((row.stage_progress ?? []).map(p => [p.stage, p]))
  return {
    id: row.id, status: row.status, error: row.error, reportVersion: row.report_version,
    createdAt: row.created_at, completedAt: row.completed_at, updatedAt: row.progress_at,
    stages: STAGES.map(stage => ({ stage, state: seen.get(stage)?.state ?? 'pending', detail: seen.get(stage)?.detail ?? '' })),
    callsUsed: row.run_calls_used ?? 0, maxCalls: row.run_max_calls,
    pdfStatus: row.pdf_status, pdfNote: row.pdf_note, narrativeSource: row.narrative_source,
    review: pendingQuestion(row.id),
  }
}

// The admin's answer to the check a running report is waiting on (fit and spelling). One answer per question.
seoRunRouter.post('/:id/review', limit(30), (req, res) => {
  const id = idOf(req.params.id)
  if (!id) { res.status(400).json({ error: 'Invalid report id' }); return }
  const result = answerReview(id, req.body)
  if (result === 'invalid') { res.status(400).json({ error: 'Check the answer: some values are not valid' }); return }
  if (result === 'none') { res.status(409).json({ error: 'This report is not waiting for an answer' }); return }
  res.json({ ok: true })
})

seoRunRouter.get('/:id/status', async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) { res.status(400).json({ error: 'Invalid report id' }); return }
  try {
    const row = await readStatus(id)
    if (!row || row.report_version !== 2) { res.status(404).json({ error: 'Report not found' }); return }
    res.json(statusView(row))
  } catch { res.status(500).json({ error: 'Database error' }) }
})

seoRunRouter.get('/:id/data', async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) { res.status(400).json({ error: 'Invalid report id' }); return }
  try {
    const row = await readDataRow(id, false)
    const data = row?.report_version === 2 ? parseRunData(row.report_json) : null
    if (!data) { res.status(404).json({ error: 'Report not ready' }); return }
    res.json(data)
  } catch { res.status(500).json({ error: 'Database error' }) }
})

// Re-drawn from the stored data on every request. Same document the PDF is made from, with its print rules.
seoRunRouter.get('/:id/html', async (req, res) => {
  const id = idOf(req.params.id)
  if (!id) { res.status(400).json({ error: 'Invalid report id' }); return }
  try {
    const row = await readDataRow(id, false)
    const data = row?.report_version === 2 ? parseRunData(row.report_json) : null
    if (!data) { res.status(404).json({ error: 'Report not ready' }); return }
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data: https:")
    res.send(htmlReport(data))
  } catch { res.status(500).json({ error: 'Could not draw the report' }) }
})

// Used by seo.ts for report_version 2 rows (the v0 renderer stays for old rows).
export async function sendRunPdf(id: string, res: Response): Promise<void> {
  const row = await readDataRow(id, true)
  if (!row || !row.report_json) { res.status(404).json({ error: 'Report not ready' }); return }
  if (!row.report_pdf || row.pdf_status !== 'ready') {
    res.status(501).json({ error: row.pdf_note ?? NO_PDF_NOTE, code: 'pdf-unavailable' })
    return
  }
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `inline; filename="seo-report-${row.domain}-v${row.version}.pdf"`)
  res.send(row.report_pdf)
}
