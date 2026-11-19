import { Router } from 'express'
import type { Response } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { requireAdmin, requireAuth } from '../middleware/auth'
import type { AuthRequest } from '../middleware/auth'
import { storeConfigured } from '../lib/pitchStore'
import { finalPage, getRun, HOST_RE, previewToken, previewValid, saveInputs, startRun } from '../services/pitchOneShot'

// Admin-only one-shot page job. POST starts a run (returns at once; a run takes a few minutes), GET reports progress and,
// when done, a signed preview link. The preview is served in a sandbox so the generated page cannot touch this origin.

export const pitchOneShotRouter = Router()
export const pitchPreviewRouter = Router()

const startSchema = z.object({ host: z.string().min(3).max(120) }).strict()
const inputsSchema = z.object({ facts: z.unknown(), anchors: z.unknown() }).strict()
const limiter = rateLimit({ windowMs: 10 * 60_000, limit: 6, standardHeaders: true, legacyHeaders: false, keyGenerator: req => (req as AuthRequest).user?.username ?? 'anonymous', message: { error: 'Too many requests, try again in a few minutes' } })

pitchOneShotRouter.use(requireAuth, requireAdmin)
pitchOneShotRouter.use((_req, res, next) => (storeConfigured() ? next() : void res.status(503).json({ error: 'pitch storage is not configured' })))

pitchOneShotRouter.put('/inputs/:host', limiter, async (req: AuthRequest, res) => {
  const host = String(req.params.host).toLowerCase()
  const body = inputsSchema.safeParse(req.body)
  if (!HOST_RE.test(host) || !body.success) { res.status(400).json({ error: 'host and a body of { facts, anchors } are required' }); return }
  try { await saveInputs(host, body.data.facts, body.data.anchors); res.json({ ok: true, host }) } catch { res.status(400).json({ error: 'facts or anchors failed validation' }) }
})

pitchOneShotRouter.post('/', limiter, async (req: AuthRequest, res) => {
  const body = startSchema.safeParse(req.body)
  if (!body.success) { res.status(400).json({ error: 'host is required' }); return }
  const r = await startRun(body.data.host.toLowerCase(), req.user?.username ?? 'admin')
  if (!r.ok) { res.status(r.code).json({ error: r.error }); return }
  res.status(202).json({ runId: r.id })
})

pitchOneShotRouter.get('/:runId', async (req, res) => {
  const id = String(req.params.runId)
  if (!/^[0-9a-f-]{36}$/.test(id)) { res.status(400).json({ error: 'bad run id' }); return }
  const rec = await getRun(id)
  if (!rec) { res.status(404).json({ error: 'run not found (runs are removed after the retention period)' }); return }
  res.json({ ...rec, pageUrl: rec.status === 'done' ? `/api/pitch-one-shot/${id}/page` : null })
})

const sendPage = (res: Response, page: Buffer): void => {
  res.set({ 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': 'sandbox allow-scripts', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' }).send(page)
}

// The permanent copy of the finished page (admin only; it is never swept).
pitchOneShotRouter.get('/:runId/page', async (req, res) => {
  const id = String(req.params.runId)
  const page = /^[0-9a-f-]{36}$/.test(id) ? await finalPage(id) : null
  if (!page) { res.status(404).json({ error: 'page not found' }); return }
  sendPage(res, page)
})

// The share button: an expiring link to the page, for presenting it or handing it over. Each call makes a new link.
const shareSchema = z.object({ minutes: z.number().int().min(1).max(525_600) }).strict()
pitchOneShotRouter.post('/:runId/share', async (req, res) => {
  const id = String(req.params.runId)
  const body = shareSchema.safeParse(req.body ?? {})
  if (!body.success || !/^[0-9a-f-]{36}$/.test(id) || !(await finalPage(id))) { res.status(400).json({ error: 'a finished run and an expiry of 1 minute to 1 year are required' }); return }
  res.json({ url: `/api/pitch-preview/${id}?t=${previewToken(id, body.data.minutes)}`, expiresAt: new Date(Date.now() + body.data.minutes * 60_000).toISOString() })
})

pitchPreviewRouter.get('/:runId', async (req, res) => {
  const id = String(req.params.runId)
  if (!/^[0-9a-f-]{36}$/.test(id) || !storeConfigured() || !previewValid(id, String(req.query.t ?? ''))) { res.status(404).send('Not found'); return }
  const page = await finalPage(id)
  if (!page) { res.status(404).send('Not found'); return }
  sendPage(res, page)
})
