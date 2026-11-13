import { Router } from 'express'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, requireAdmin } from '../middleware/auth'

// Admin: the list that feeds the template picker. Ids carry an "html-" prefix so
// the page renderer can tell them from the compiled templates.
export const htmlTemplatesRouter = Router()
htmlTemplatesRouter.use(requireAuth, requireAdmin)

htmlTemplatesRouter.get('/', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, name, description, swatches, tags FROM html_templates ORDER BY created_at DESC')
    res.json(rows.map(r => ({ ...r, id: `html-${r.id}` })))
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

// Public: a deployed page needs its template's HTML. Reachable only by the
// template's unguessable id, and it holds design markup with tokens, no client data.
export const htmlTemplateFilesRouter = Router()

htmlTemplateFilesRouter.get('/:id', async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.id)
  if (!id.success) { res.status(404).json({ error: 'Template not found' }); return }
  try {
    const { rows } = await pool.query('SELECT html FROM html_templates WHERE id=$1', [id.data])
    if (!rows[0]) { res.status(404).json({ error: 'Template not found' }); return }
    res.json({ html: rows[0].html })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})
