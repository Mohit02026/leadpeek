import { Router } from 'express'
import jwt from 'jsonwebtoken'
import { z } from 'zod'

const router = Router()

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
})

router.post('/login', (req, res) => {
  const result = loginSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: 'Invalid input' })
    return
  }
  const { username, password } = result.data
  const users = [
    { username: process.env.ADMIN_USERNAME, password: process.env.ADMIN_PASSWORD, role: 'admin' as const },
    { username: process.env.CALLER_USERNAME, password: process.env.CALLER_PASSWORD, role: 'caller' as const },
  ]
  const user = users.find(u => u.username === username && u.password === password)
  if (!user) {
    res.status(401).json({ error: 'Invalid credentials' })
    return
  }
  const token = jwt.sign(
    { username: user.username, role: user.role },
    process.env.JWT_SECRET!,
    { expiresIn: '7d' }
  )
  res.json({ token, role: user.role, username: user.username })
})

export default router
