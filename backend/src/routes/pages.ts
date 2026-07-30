import { Router } from 'express'
import pool from '../db/client'

const router = Router()

// Public — no auth. Looks up page_versions (not leads.page_slug directly) so
// every past deploy stays independently servable at its own link forever —
// leads.page_slug only ever holds the latest slug, it can't answer this.
// Still gated on the lead's own published flag so unpublishing takes every
// version of that lead's pages down together, not just the current one.
router.get('/:slug', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT pv.page_content FROM page_versions pv
       JOIN leads l ON l.id = pv.lead_id
       WHERE pv.slug = $1 AND l.published = true`,
      [req.params.slug]
    )
    if (!rows[0]?.page_content) {
      res.status(404).json({ error: 'Page not found' })
      return
    }
    res.json(rows[0].page_content)
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

export default router
