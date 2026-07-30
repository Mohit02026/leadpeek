import { Router } from 'express'
import pool from '../db/client'
import { requireAuth, requireAdmin, AuthRequest } from '../middleware/auth'
import { runSocialEnrichment } from '../services/social-enricher'

const router = Router()
router.use(requireAuth)

// GET /api/enrich/status — how many entries are pending
router.get('/status', async (_req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT COUNT(*) as pending FROM facebook_queue
       WHERE status = 'pending' AND (facebook_url IS NOT NULL OR instagram_url IS NOT NULL)`
    )
    res.json({ pending: Number(rows[0].pending) })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

// POST /api/enrich — trigger a batch enrichment run (admin only)
router.post('/', requireAdmin, async (_req: AuthRequest, res) => {
  try {
    // Kick off in background — respond immediately
    res.json({ message: 'Enrichment started' })
    runSocialEnrichment().then(result => {
      console.log(`[enrich] batch done:`, result)
    }).catch(err => {
      console.error('[enrich] batch failed:', err instanceof Error ? err.message : err)
    })
  } catch (err) {
    console.error('[enrich] error:', err)
    res.status(500).json({ error: 'Failed to start enrichment' })
  }
})

export default router
