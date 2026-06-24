import { Router } from 'express'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, AuthRequest } from '../middleware/auth'
import { generatePageContent } from '../lib/content'
import { sendPreviewEmail } from '../services/email'

const router = Router()
router.use(requireAuth)

const deploySchema = z.object({
  templateVariant: z.enum(['A', 'B', 'C']),
  emailTo: z.string().email().optional(),
})

router.post('/:leadId', async (req: AuthRequest, res) => {
  const result = deploySchema.safeParse(req.body)
  if (!result.success) { res.status(400).json({ error: 'Invalid input' }); return }
  const { templateVariant, emailTo } = result.data

  try {
    const { rows } = await pool.query('SELECT * FROM leads WHERE id = $1', [req.params.leadId])
    const lead = rows[0] as {
      id: string; business_name: string; phone: string; city: string; state: string;
      category: string; template_slug: string; preview_url: string
    } | undefined

    if (!lead) { res.status(404).json({ error: 'Lead not found' }); return }
    if (!lead.template_slug) { res.status(400).json({ error: 'No template assigned to this lead' }); return }

    const slug = lead.preview_url?.replace('/generated/', '') ?? lead.id
    const content = generatePageContent(
      lead.template_slug, templateVariant,
      lead.business_name, lead.phone ?? '', lead.city ?? '', lead.state ?? '', lead.category
    )

    await pool.query(
      `UPDATE leads SET page_slug=$1, page_content=$2, published=true, deployed_at=now() WHERE id=$3`,
      [slug, JSON.stringify(content), lead.id]
    )

    const previewUrl = `${process.env.SITES_URL ?? 'https://leadpeek.vercel.app'}/generated/${slug}`

    if (emailTo) {
      await sendPreviewEmail(emailTo, lead.business_name, previewUrl)
      await pool.query('UPDATE leads SET email_sent=true WHERE id=$1', [lead.id])
    }

    res.json({ previewUrl, slug, message: 'Page deployed' })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Deploy failed' })
  }
})

router.delete('/:leadId', async (req: AuthRequest, res) => {
  try {
    await pool.query('UPDATE leads SET published=false WHERE id=$1', [req.params.leadId])
    res.json({ message: 'Page unpublished' })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

export default router
