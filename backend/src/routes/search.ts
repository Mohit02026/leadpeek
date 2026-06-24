import { Router } from 'express'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, AuthRequest } from '../middleware/auth'
import { triggerScrape } from '../services/apify'

const router = Router()
router.use(requireAuth)

const searchSchema = z.object({
  location: z.string().min(1),
  category: z.string().min(1),
})

router.post('/', async (req: AuthRequest, res) => {
  const result = searchSchema.safeParse(req.body)
  if (!result.success) { res.status(400).json({ error: 'Invalid input' }); return }
  const { location, category } = result.data

  try {
    const { rows } = await pool.query(
      `INSERT INTO campaigns (location, category, status) VALUES ($1, $2, 'running') RETURNING *`,
      [location, category.toLowerCase()]
    )
    const campaign = rows[0] as { id: string }

    triggerScrape(campaign.id, location, category.toLowerCase()).catch(() => {
      pool.query(`UPDATE campaigns SET status='failed' WHERE id=$1`, [campaign.id])
    })

    res.json({ campaignId: campaign.id, message: 'Scrape started' })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

export default router
