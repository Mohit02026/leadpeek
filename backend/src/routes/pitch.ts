import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, requireAdmin, AuthRequest } from '../middleware/auth'
import { getProvider } from '../ai/provider'
import { runPitch } from '../services/pitchPage'
import type { SeoReportData } from '../lib/seoReport'
import { buildFacts } from '../lib/seoFacts'
import type { SeoFacts } from '../lib/seoFacts'
import { buildFactsFromRun, parseRunData } from '../lib/seoFactsRun'

const DAILY_CAP = Number(process.env.PITCH_DAILY_CAP ?? 5)

interface ReportRow { report: SeoReportData | null; report_json: unknown; report_version: number; business_type: string }

// A 13-page report (version 2) gets its gap ledger from its own findings; old reports keep the v0 builder.
function factsOf(row: ReportRow | undefined): { facts: SeoFacts; businessType: string } | null {
  if (!row) return null
  if (row.report_version === 2) {
    const data = parseRunData(row.report_json)
    return data ? { facts: buildFactsFromRun(data, row.business_type), businessType: row.business_type } : null
  }
  return row.report ? { facts: buildFacts(row.report), businessType: row.report.businessType } : null
}

const startSchema = z.object({ reportId: z.string().uuid() }).strict()

export const pitchRouter = Router()
pitchRouter.use(requireAuth, requireAdmin)

// Paid endpoint: limited per admin, on top of the daily cap below.
const limiter = rateLimit({
  windowMs: 10 * 60_000, limit: 4, standardHeaders: true, legacyHeaders: false,
  keyGenerator: req => (req as AuthRequest).user?.username ?? 'anonymous',
  message: { error: 'Too many requests, try again in a few minutes' },
})

pitchRouter.get('/engine', (_req, res) => {
  res.json({ provider: getProvider()?.name ?? null })
})

pitchRouter.get('/', async (req, res) => {
  const reportId = z.string().uuid().safeParse(req.query.reportId)
  if (!reportId.success) { res.status(400).json({ error: 'reportId is required' }); return }
  try {
    const { rows } = await pool.query(
      `SELECT id, status, provider, attempts, checks, error, html_template_id, created_at, completed_at
       FROM pitch_pages WHERE report_id=$1 ORDER BY created_at DESC LIMIT 5`, [reportId.data])
    res.json(rows)
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

pitchRouter.post('/', limiter, async (req, res) => {
  const parsed = startSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'reportId is required' }); return }
  const provider = getProvider()
  if (!provider) { res.status(503).json({ error: 'No AI engine is configured' }); return }
  try {
    const { rows } = await pool.query('SELECT report, report_json, report_version, business_type FROM seo_reports WHERE id=$1', [parsed.data.reportId])
    const found = factsOf(rows[0] as ReportRow | undefined)
    if (!found) { res.status(404).json({ error: 'Report not ready' }); return }

    const busy = await pool.query(`SELECT 1 FROM pitch_pages WHERE report_id=$1 AND status='generating' AND created_at > now() - interval '1 hour'`, [parsed.data.reportId])
    if (busy.rowCount) { res.status(409).json({ error: 'A page is already being generated for this report' }); return }
    // Only the paid engine counts against the cap; the local file engine is free.
    const used = await pool.query(`SELECT count(*)::int AS n FROM pitch_pages WHERE provider='anthropic' AND created_at > now() - interval '24 hours'`)
    if (provider.name === 'anthropic' && used.rows[0].n >= DAILY_CAP) { res.status(429).json({ error: 'Daily page generation limit reached' }); return }

    const created = await pool.query(
      `INSERT INTO pitch_pages (report_id, provider) VALUES ($1, $2)
       RETURNING id, status, provider, attempts, checks, error, html_template_id, created_at, completed_at`,
      [parsed.data.reportId, provider.name])
    void runPitch(created.rows[0].id as string, parsed.data.reportId, found.facts, found.businessType)
    res.status(201).json(created.rows[0])
  } catch {
    res.status(500).json({ error: 'Could not start the page' })
  }
})
