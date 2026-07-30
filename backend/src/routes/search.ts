import { Router } from 'express'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, requireAdmin, AuthRequest } from '../middleware/auth'
import { runOrchestrator } from '../services/orchestrator'

const router = Router()
router.use(requireAuth)

const searchSchema = z.object({
  location: z.string().min(1),
  category: z.string().min(1),
  limit: z.number().int().min(25).max(500).default(100),
})

router.post('/', requireAdmin, async (req: AuthRequest, res) => {
  const result = searchSchema.safeParse(req.body)
  if (!result.success) { res.status(400).json({ error: 'Invalid input' }); return }
  const { location, category, limit } = result.data

  try {
    const { rows } = await pool.query(
      `INSERT INTO campaigns (location, category, status) VALUES ($1, $2, 'running') RETURNING *`,
      [location, category.toLowerCase()]
    )
    const campaign = rows[0] as { id: string }

    runOrchestrator(campaign.id, location, category.toLowerCase(), limit).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[orchestrator] top-level error: ${msg}`)
      pool.query(`UPDATE campaigns SET status='failed' WHERE id=$1`, [campaign.id])
    })

    res.json({ campaignId: campaign.id, message: 'Scrape started' })
  } catch (err) {
    console.error('[search] error:', err)
    res.status(500).json({ error: 'Database error' })
  }
})

export default router
