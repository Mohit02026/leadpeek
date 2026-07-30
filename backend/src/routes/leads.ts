import { Router } from 'express'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, AuthRequest } from '../middleware/auth'

const router = Router()
router.use(requireAuth)

function buildWhere(filters: { status?: string; category?: string; campaign_id?: string; name?: string }) {
  const conditions = ['l.has_website = false']
  const params: (string | number)[] = []
  let i = 1
  if (filters.status) { conditions.push(`COALESCE(ls.status, 'new') = $${i++}`); params.push(filters.status) }
  if (filters.category) { conditions.push(`l.category = $${i++}`); params.push(filters.category) }
  if (filters.campaign_id) { conditions.push(`l.campaign_id = $${i++}`); params.push(filters.campaign_id) }
  if (filters.name) { conditions.push(`l.business_name ILIKE $${i++}`); params.push(`%${filters.name}%`) }
  return { where: 'WHERE ' + conditions.join(' AND '), params, next: i }
}

router.get('/', async (req: AuthRequest, res) => {
  try {
    const { status, category, campaign_id, name, page = '1', limit = '50' } = req.query as Record<string, string>
    const { where, params, next } = buildWhere({ status, category, campaign_id, name })
    const offset = (Number(page) - 1) * Number(limit)

    const [leadsResult, countResult, statsResult] = await Promise.all([
      pool.query(
        `SELECT l.*, COALESCE(ls.status, 'new') as status, ls.notes, ls.called_at, ls.updated_at as status_updated_at,
           (NOT l.needs_facebook_check OR EXISTS (
             SELECT 1 FROM facebook_queue fq WHERE fq.lead_id = l.id AND fq.status = 'done'
           )) as email_search_done
         FROM leads l LEFT JOIN lead_status ls ON l.id = ls.lead_id
         ${where} ORDER BY l.contact_tier ASC NULLS LAST, l.created_at DESC LIMIT $${next} OFFSET $${next + 1}`,
        [...params, Number(limit), offset]
      ),
      pool.query(
        `SELECT COUNT(*) FROM leads l LEFT JOIN lead_status ls ON l.id = ls.lead_id ${where}`,
        params
      ),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE l.has_website = false) as total,
           COUNT(*) FILTER (WHERE COALESCE(ls.status,'new') = 'new' AND l.has_website = false) as new_count,
           COUNT(*) FILTER (WHERE ls.status = 'called') as called_count,
           COUNT(*) FILTER (WHERE ls.status = 'converted') as converted_count
         FROM leads l LEFT JOIN lead_status ls ON l.id = ls.lead_id`
      ),
    ])

    const s = statsResult.rows[0]
    res.json({
      leads: leadsResult.rows,
      total: Number(countResult.rows[0].count),
      stats: {
        total: Number(s.total),
        new: Number(s.new_count),
        called: Number(s.called_count),
        converted: Number(s.converted_count),
      },
    })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

const statusSchema = z.object({
  status: z.enum(['new', 'called', 'tried', 'callback', 'interested', 'not_interested', 'converted', 'do_not_call']),
  notes: z.string().optional(),
})

router.get('/:id', async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT l.*, COALESCE(ls.status, 'new') as status, ls.notes, ls.called_at, ls.updated_at as status_updated_at,
         (NOT l.needs_facebook_check OR EXISTS (
           SELECT 1 FROM facebook_queue fq WHERE fq.lead_id = l.id AND fq.status = 'done'
         )) as email_search_done
       FROM leads l LEFT JOIN lead_status ls ON l.id = ls.lead_id
       WHERE l.id = $1`,
      [req.params.id]
    )
    if (!rows[0]) { res.status(404).json({ error: 'Not found' }); return }
    res.json(rows[0])
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

router.patch('/:id/status', async (req: AuthRequest, res) => {
  const result = statusSchema.safeParse(req.body)
  if (!result.success) { res.status(400).json({ error: 'Invalid status' }); return }
  try {
    const { rows } = await pool.query(
      `INSERT INTO lead_status (lead_id, status, notes, called_at, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (lead_id) DO UPDATE SET
         status = EXCLUDED.status,
         notes = COALESCE(EXCLUDED.notes, lead_status.notes),
         called_at = CASE WHEN EXCLUDED.status = 'called' THEN now() ELSE lead_status.called_at END,
         updated_at = now()
       RETURNING *`,
      [req.params.id, result.data.status, result.data.notes ?? null, null]
    )
    res.json(rows[0])
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

router.patch('/:id/publish', async (req: AuthRequest, res) => {
  const { published } = req.body as { published: boolean }
  if (typeof published !== 'boolean') { res.status(400).json({ error: 'published must be boolean' }); return }
  try {
    const { rows } = await pool.query(
      'UPDATE leads SET published = $1 WHERE id = $2 RETURNING *',
      [published, req.params.id]
    )
    res.json(rows[0])
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

export default router
