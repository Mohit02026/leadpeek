import { Router } from 'express'
import crypto from 'node:crypto'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, requireAdmin, AuthRequest } from '../middleware/auth'
import { runSeoReport } from '../services/seoAudit'
import { renderSeoPdf } from '../services/seoPdf'
import { getPublicOrigin } from '../lib/publicOrigin'
import type { SeoReportData } from '../lib/seoReport'
import { buildFacts } from '../lib/seoFacts'
import { NOT_A_SITE_MESSAGE, normalizeUrl, notBusinessSite } from '../lib/publicUrl'
import { buildFactsFromRun, leadProfileOf, parseRunData } from '../lib/seoFactsRun'
import { profileCategoriesOf, sectorDiffers } from '../lib/sector'
import { workingRunIds } from '../services/seoReportRun'
import { failStaleRuns } from '../services/seoRunStore'
import { seoRunRouter, sendRunPdf } from './seoRuns'

// Only fixed templates exist for now; the landing page is created when one is
// chosen — there is deliberately no default.
const TEMPLATE_IDS = ['standard'] as const

const runSchema = z.object({
  url: z.string().trim().min(3).max(2048),
  businessType: z.string().trim().min(2).max(80),
  businessName: z.string().trim().max(120).optional(),
  city: z.string().trim().max(80).optional(),
  // One search per line or comma-separated; capped later when the run picks its keywords.
  keywords: z.string().trim().max(600).optional(),
}).strict()

const templateSchema = z.object({ templateId: z.enum(TEMPLATE_IDS) }).strict()

function splitKeywords(raw?: string): string[] {
  return (raw ?? '').split(/[\n,]+/).map(k => k.trim()).filter(Boolean).slice(0, 8)
}

function makeSlug(domain: string, version: number): string {
  const base = domain.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${base}-v${version}-${crypto.randomBytes(3).toString('hex')}`
}

const LIST_COLUMNS = 'id, domain, version, business_type, status, error, template_id, slug, lead_id, progress, created_at, completed_at, report_version, pdf_status'

interface LeadSource {
  domain: string
  target_url: string
  business_type: string
  business_name: string | null
  city: string | null
  lead_id: string | null
  report: SeoReportData | null
  report_version: number
  report_json: unknown
}

interface LeadProfile { phone: string | null; address: string | null; rating: number | null; reviews: number | null }

// The Google profile facts a lead is created with: from the v0 report, or from the 13-page data.
function profileOf(row: LeadSource): LeadProfile | null {
  if (row.report_version === 2) {
    const data = parseRunData(row.report_json)
    return data ? leadProfileOf(data) : null
  }
  const p = row.report?.profile
  return p ? { phone: p.phone || null, address: p.address || null, rating: p.rating ?? null, reviews: p.reviews ?? null } : null
}

// "Austin, TX" -> city + state; falls back to the Google profile's address.
function placeOf(row: LeadSource, profile: LeadProfile | null): { city: string | null; state: string | null; zip: string | null } {
  const [city, state] = (row.city ?? '').split(',').map(s => s.trim())
  const address = /,\s*([^,]+),\s*([A-Z]{2})\s*(\d{5})?\s*$/.exec(profile?.address ?? '')
  return {
    city: city || address?.[1] || null,
    state: /^[A-Za-z]{2}$/.test(state ?? '') ? state.toUpperCase() : address?.[2] ?? null,
    zip: address?.[3] ?? null,
  }
}

async function createLeadFor(row: LeadSource): Promise<string> {
  const profile = profileOf(row)
  const place = placeOf(row, profile)
  const { rows } = await pool.query(
    `INSERT INTO leads (business_name, phone, address, city, state, zip, category, rating, review_count, has_website, website_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, $10) RETURNING id`,
    [row.business_name || row.domain, profile?.phone || null, profile?.address || null, place.city, place.state, place.zip,
      row.business_type, profile?.rating ?? null, profile?.reviews ?? null, row.target_url]
  )
  return rows[0].id as string
}

export const seoRouter = Router()
seoRouter.use(requireAuth, requireAdmin)
// 13-page reports: estimate, start, status, data, html. Before the /:id routes so '/estimate' is not read as an id.
seoRouter.use(seoRunRouter)

seoRouter.post('/', async (req: AuthRequest, res) => {
  const parsed = runSchema.safeParse(req.body)
  const url = parsed.success ? normalizeUrl(parsed.data.url) : null
  if (!parsed.success || !url) { res.status(400).json({ error: 'Enter a valid public website URL' }); return }
  if (notBusinessSite(url.hostname)) { res.status(400).json({ error: NOT_A_SITE_MESSAGE }); return }

  const domain = url.hostname.replace(/^www\./, '')
  try {
    const { rows } = await pool.query(
      `INSERT INTO seo_reports (domain, version, target_url, business_type, business_name, city, keywords)
       VALUES ($1, COALESCE((SELECT MAX(version) FROM seo_reports WHERE domain=$1), 0) + 1, $2, $3, $4, $5, $6)
       RETURNING ${LIST_COLUMNS}`,
      [domain, url.origin + url.pathname.replace(/\/$/, ''), parsed.data.businessType,
        parsed.data.businessName || null, parsed.data.city || null, splitKeywords(parsed.data.keywords)]
    )
    void runSeoReport(rows[0].id as string)
    res.status(201).json(rows[0])
  } catch {
    res.status(500).json({ error: 'Could not start the report' })
  }
})

seoRouter.get('/', async (_req, res) => {
  try {
    // A server restart mid-run would leave a row 'running' forever. 13-page runs are judged by their last progress, not their start.
    await pool.query(`UPDATE seo_reports SET status='failed', error='Run was interrupted' WHERE report_version=1 AND status='running' AND created_at < now() - interval '15 minutes'`)
    await failStaleRuns(workingRunIds())
    const { rows } = await pool.query(`SELECT ${LIST_COLUMNS} FROM seo_reports ORDER BY created_at DESC LIMIT 100`)
    res.json(rows)
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

// For the finished panel: what Google lists for the business, and whether the typed sector is not backed by it.
function sectorView(reportJson: unknown, sector: string): { profileCategories: string[]; sectorDiffers: boolean } {
  const data = parseRunData(reportJson)
  const profileCategories = data ? profileCategoriesOf(data) : []
  return { profileCategories, sectorDiffers: sectorDiffers(sector, profileCategories) }
}

seoRouter.get('/:id', async (req, res) => {
  try {
    const { rows } = await pool.query<{ business_type: string; slug: string | null; report_json: unknown }>(
      `SELECT ${LIST_COLUMNS}, report, report_json, pdf_note, narrative_source, run_max_calls, run_calls_used FROM seo_reports WHERE id=$1`, [req.params.id])
    if (!rows[0]) { res.status(404).json({ error: 'Report not found' }); return }
    const { report_json: reportJson, ...view } = rows[0]
    res.json({ ...view, previewUrl: view.slug ? `${getPublicOrigin()}/seo/${view.slug}` : null, ...sectorView(reportJson, view.business_type) })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

// Verified facts and the gap ledger used to brief a redesign page.
seoRouter.get('/:id/facts', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT report, report_json, report_version, business_type FROM seo_reports WHERE id=$1', [req.params.id])
    const row = rows[0] as { report: SeoReportData | null; report_json: unknown; report_version: number; business_type: string } | undefined
    // New-format reports build the ledger from their own findings; old ones keep the v0 builder.
    const data = row?.report_version === 2 ? parseRunData(row.report_json) : null
    if (data) { res.json(buildFactsFromRun(data, row?.business_type ?? '')); return }
    if (!row?.report) { res.status(404).json({ error: 'Report not ready' }); return }
    res.json(buildFacts(row.report))
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

// Turns the report's business into a lead (once) so the normal template editor
// and deploy pipeline can be used for it. Safe to call repeatedly.
seoRouter.post('/:id/lead', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT domain, target_url, business_type, business_name, city, lead_id, report, report_version, report_json FROM seo_reports WHERE id=$1', [req.params.id])
    const row = rows[0] as LeadSource | undefined
    if (!row) { res.status(404).json({ error: 'Report not found' }); return }
    if (row.lead_id) { res.json({ leadId: row.lead_id }); return }

    const leadId = await createLeadFor(row)
    await pool.query('UPDATE seo_reports SET lead_id=$2 WHERE id=$1', [req.params.id, leadId])
    res.status(201).json({ leadId })
  } catch {
    res.status(500).json({ error: 'Could not create the lead' })
  }
})

seoRouter.post('/:id/template', async (req, res) => {
  const parsed = templateSchema.safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Unknown template' }); return }
  try {
    const { rows } = await pool.query('SELECT domain, version, status, slug, report_version FROM seo_reports WHERE id=$1', [req.params.id])
    const row = rows[0] as { domain: string; version: number; status: string; slug: string | null; report_version: number } | undefined
    if (!row) { res.status(404).json({ error: 'Report not found' }); return }
    if (row.report_version === 2) { res.status(409).json({ error: 'A landing page is not available for the 13-page report yet' }); return }
    if (!['complete', 'partial'].includes(row.status)) { res.status(409).json({ error: 'Report is not ready' }); return }

    const slug = row.slug ?? makeSlug(row.domain, row.version)
    await pool.query('UPDATE seo_reports SET template_id=$2, slug=$3 WHERE id=$1', [req.params.id, parsed.data.templateId, slug])
    res.json({ slug, previewUrl: `${getPublicOrigin()}/seo/${slug}` })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

seoRouter.get('/:id/pdf', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT domain, version, report, report_version FROM seo_reports WHERE id=$1', [req.params.id])
    const row = rows[0] as { domain: string; version: number; report: SeoReportData | null; report_version: number } | undefined
    // 13-page reports serve the stored PDF; old rows are still drawn by the v0 renderer.
    if (row?.report_version === 2) { await sendRunPdf(req.params.id, res); return }
    if (!row?.report) { res.status(404).json({ error: 'Report not ready' }); return }
    const pdf = await renderSeoPdf(row.report)
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="seo-report-${row.domain}-v${row.version}.pdf"`)
    res.send(pdf)
  } catch {
    res.status(500).json({ error: 'Could not build the PDF' })
  }
})

// Public — no auth. Only reports whose landing page was generated (slug set).
export const publicSeoRouter = Router()

publicSeoRouter.get('/:slug', async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT report, template_id FROM seo_reports WHERE slug=$1 AND report IS NOT NULL', [req.params.slug])
    if (!rows[0]) { res.status(404).json({ error: 'Report not found' }); return }
    res.json({ templateId: rows[0].template_id, report: rows[0].report })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})
