import { Router } from 'express'
import pool from '../db/client'

const router = Router()

// Public — no auth. Serves page content to the Sites/Vercel frontend.
router.get('/:slug', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT page_content FROM leads WHERE page_slug = $1 AND published = true',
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
