import { Router } from 'express'
import type { Response } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import pool from '../db/client'
import { requireAdmin, requireAuth } from '../middleware/auth'
import type { AuthRequest } from '../middleware/auth'
import { storeConfigured } from '../lib/pitchStore'
import { factsOf } from '../lib/seoFactsOf'
import type { ReportRow } from '../lib/seoFactsOf'
import type { GoogleProfile } from '../pitch/ingest/compose'
import type { ReportNotes } from '../pitch/oneShot/loop'
import { finalPage, getRun, leadState, startRun } from '../services/pitchOneShot'
import { createLink, isId, listLinks, resolveLink, revokeLink } from '../services/pitchShare'

// Admin-only one-shot page job. A run starts from a lead (POST /lead/:leadId/run) and returns at once; GET reports its steps and the
// versions made so far. Each finished version has a permanent copy and any number of expiring share links, which the admin creates
// with an expiry of their choice. The public link serves the page in a sandbox so it cannot touch this origin.

export const pitchOneShotRouter = Router()
export const pitchPreviewRouter = Router()

const leadRunSchema = z.object({ refresh: z.boolean().optional() }).strict()
const linkSchema = z.object({ minutes: z.number().int().min(1).max(525_600) }).strict()
const limiter = rateLimit({ windowMs: 10 * 60_000, limit: 6, standardHeaders: true, legacyHeaders: false, keyGenerator: req => (req as AuthRequest).user?.username ?? 'anonymous', message: { error: 'Too many requests, try again in a few minutes' } })

pitchOneShotRouter.use(requireAuth, requireAdmin)
pitchOneShotRouter.use((_req, res, next) => (storeConfigured() ? next() : void res.status(503).json({ error: 'pitch storage is not configured' })))

const sendPage = (res: Response, page: Buffer): void => {
  res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': 'sandbox allow-scripts', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }).send(page)
}

interface LeadRow { id: string; business_name: string; city: string | null; category: string | null; subcategory: string | null; phone: string | null; address: string | null; rating: string | null; review_count: number | null; website_url: string | null }

// Start (or update) the page for a lead. refresh: true reads the site's facts again instead of reusing the last ones.
pitchOneShotRouter.post('/lead/:leadId/run', limiter, async (req: AuthRequest, res) => {
  const leadId = String(req.params.leadId)
  const body = leadRunSchema.safeParse(req.body ?? {})
  if (!isId(leadId) || !body.success) { res.status(400).json({ error: 'a lead id is required' }); return }
  let lead: LeadRow | undefined
  try { lead = (await pool.query('SELECT id, business_name, city, category, subcategory, phone, address, rating, review_count, website_url FROM leads WHERE id = $1', [leadId])).rows[0] as LeadRow | undefined } catch { res.status(500).json({ error: 'Database error' }); return }
  if (!lead) { res.status(404).json({ error: 'Lead not found' }); return }
  let url: URL
  try { url = new URL(lead.website_url ?? '') } catch { res.status(400).json({ error: 'this lead has no website to read' }); return }
  if (!/^https?:$/.test(url.protocol)) { res.status(400).json({ error: 'this lead has no website to read' }); return }
  const rating = Number(lead.rating)
  // The lead's latest SEO report, when it came from one: its Google profile, on-page fixes and what already works.
  let google: GoogleProfile = { phone: lead.phone, address: lead.address, rating: Number.isFinite(rating) && rating > 0 ? rating : null, reviews: lead.review_count }
  let report: ReportNotes | null = null
  try {
    const row = (await pool.query('SELECT report, report_json, report_version, business_type FROM seo_reports WHERE lead_id = $1 AND status IN (\'complete\', \'partial\') ORDER BY created_at DESC LIMIT 1', [leadId])).rows[0] as ReportRow | undefined
    const found = factsOf(row)
    if (found) {
      const nap = found.facts.nap
      if (nap) google = { phone: nap.phone || google.phone, address: nap.address || google.address, rating: nap.rating ?? google.rating, reviews: nap.reviews ?? google.reviews }
      report = { fixes: found.facts.ledger.filter(l => l.scope === 'On-page').map(l => ({ finding: l.finding, fix: l.fix })), keep: found.facts.protect }
    }
  } catch { /* no usable report: the lead's own fields are enough */ }
  const r = await startRun({
    host: url.hostname.toLowerCase().replace(/^www\./, ''), by: req.user?.username ?? 'admin', refresh: body.data.refresh,
    lead: { id: lead.id, name: lead.business_name, trade: lead.category || lead.subcategory || 'local business', city: lead.city ?? '', url: url.toString(), google, report },
  })
  if (!r.ok) { res.status(r.code).json({ error: r.error }); return }
  res.status(202).json({ runId: r.id })
})

pitchOneShotRouter.get('/lead/:leadId', async (req, res) => {
  const leadId = String(req.params.leadId)
  if (!isId(leadId)) { res.status(400).json({ error: 'bad lead id' }); return }
  res.json(await leadState(leadId))
})

pitchOneShotRouter.get('/:runId', async (req, res) => {
  const id = String(req.params.runId)
  if (!isId(id)) { res.status(400).json({ error: 'bad run id' }); return }
  const rec = await getRun(id)
  if (!rec) { res.status(404).json({ error: 'run not found (drafts are removed after the retention period)' }); return }
  res.json({ ...rec, pageUrl: rec.status === 'done' ? `/api/pitch-one-shot/${id}/page` : null })
})

// The permanent copy of the finished page (admin only; it is never swept).
pitchOneShotRouter.get('/:runId/page', async (req, res) => {
  const id = String(req.params.runId)
  const page = isId(id) ? await finalPage(id) : null
  if (!page) { res.status(404).json({ error: 'page not found' }); return }
  sendPage(res, page)
})

// Share links: created on demand with the expiry the admin picks; listed with their expiry; revoked at any time.
pitchOneShotRouter.get('/:runId/links', async (req, res) => {
  const id = String(req.params.runId)
  if (!isId(id)) { res.status(400).json({ error: 'bad run id' }); return }
  res.json({ links: (await listLinks(id)).map(l => ({ ...l, url: `/api/pitch-preview/${l.id}` })) })
})

pitchOneShotRouter.post('/:runId/links', async (req: AuthRequest, res) => {
  const id = String(req.params.runId)
  const body = linkSchema.safeParse(req.body ?? {})
  if (!body.success || !isId(id) || !(await finalPage(id))) { res.status(400).json({ error: 'a finished run and an expiry of 1 minute to 1 year are required' }); return }
  const l = await createLink(id, body.data.minutes, req.user?.username ?? 'admin')
  res.status(201).json({ ...l, url: `/api/pitch-preview/${l.id}` })
})

pitchOneShotRouter.delete('/:runId/links/:linkId', async (req, res) => {
  const id = String(req.params.runId)
  if (!isId(id) || !(await revokeLink(id, String(req.params.linkId)))) { res.status(404).json({ error: 'link not found' }); return }
  res.json({ ok: true })
})

// Public: the page behind a share link, only while the link is valid.
pitchPreviewRouter.get('/:linkId', async (req, res) => {
  const runId = storeConfigured() ? await resolveLink(String(req.params.linkId)) : null
  const page = runId ? await finalPage(runId) : null
  if (!page) { res.status(404).send('This link has expired or does not exist.'); return }
  sendPage(res, page)
})
