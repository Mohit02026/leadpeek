import { Router } from 'express'
import pool from '../db/client'
import { requireAuth, AuthRequest } from '../middleware/auth'

const router = Router()
router.use(requireAuth)

router.get('/', async (_req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 100')
    res.json(rows)
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

router.get('/:id', async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM campaigns WHERE id = $1', [req.params.id])
    if (!rows[0]) { res.status(404).json({ error: 'Not found' }); return }
    res.json(rows[0])
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

export default router
