import { Router } from 'express'
import { z } from 'zod'
import pool from '../db/client'
import { requireAuth, requireAdmin, AuthRequest } from '../middleware/auth'
import { generatePageContent } from '../lib/content'
import { sendPreviewEmail } from '../services/email'
import { CATEGORY_TO_TEMPLATE } from '../lib/templates'
import { getPublicOrigin } from '../lib/publicOrigin'
import { distinctPhotos, isStock, pickHero } from '../lib/siteImages'
import type { ImageAsset } from '../lib/siteImages'

const router = Router()
router.use(requireAuth)

const deploySchema = z.object({
  templateVariant: z.enum(['A', 'B', 'C']),
  templateId: z.string().optional(),
  category: z.string().optional(),
  emailTo: z.string().email().optional(),
  contentOverrides: z.object({
    tagline: z.string().optional(),
    hero: z.object({
      headline: z.string().optional(),
      subheadline: z.string().optional(),
      cta: z.string().optional(),
    }).optional(),
    services: z.array(z.string()).optional(),
  }).optional(),
})

function makeSlug(name: string, city: string, state: string): string {
  return `${name}-${city}-${state}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

type LeadRow = {
  id: string; business_name: string; phone: string; email: string | null
  city: string; state: string; category: string
  template_slug: string | null; preview_url: string | null; page_slug: string | null
  page_slug_base: string | null; deploy_count: number | null
  address: string | null; rating: string | number | null; review_count: number | null
}

// Facts a template may show when the lead has them (AI-written HTML templates
// fill {{address}}, {{rating}}, {{review_count}} from here; missing ones are
// simply left out of the page).
async function leadExtras(lead: LeadRow): Promise<Record<string, string>> {
  const extras: Record<string, string> = {}
  if (lead.address) extras.address = lead.address
  if (lead.rating !== null && Number.isFinite(Number(lead.rating))) extras.rating = Number(lead.rating).toFixed(1)
  if (lead.review_count) extras.review_count = String(lead.review_count)
  Object.assign(extras, await photoExtras(lead.id))
  return extras
}

// The client's own photos, found on their site by the SEO report that made this
// lead: the best landscape one is the hero, the next two are supporting images.
async function photoExtras(leadId: string): Promise<Record<string, string>> {
  const { rows } = await pool.query(
    `SELECT report->'site'->'images' AS images FROM seo_reports WHERE lead_id=$1 AND report IS NOT NULL ORDER BY created_at DESC LIMIT 1`, [leadId])
  const images = (rows[0]?.images ?? []) as ImageAsset[]
  const own = distinctPhotos(images.filter(i => !isStock(i) && i.score > 0))
  const hero = pickHero(own)
  const rest = own.filter(i => i.url !== hero?.url).slice(0, 2)
  const out: Record<string, string> = {}
  if (hero) { out.hero_image = hero.url; out.hero_image_alt = hero.alt }
  rest.forEach((img, n) => { out[`image_${n + 2}`] = img.url; out[`image_${n + 2}_alt`] = img.alt })
  return out
}

// The editor lets a caller manually pick any of the 42 business types for a
// lead's page — that pick must drive the generated copy (headline, services,
// tagline), not just the visual template. Falls back to the lead's own
// scraped category when no override is given (e.g. old deploys, API calls
// that don't pass one).
function resolveCategory(lead: LeadRow, overrideCategory?: string): string {
  return overrideCategory?.trim() || lead.category
}

function resolveTemplateSlug(lead: LeadRow, overrideCategory?: string): string {
  const picked = overrideCategory?.trim()
  if (picked) return CATEGORY_TO_TEMPLATE[picked.toLowerCase()] ?? lead.template_slug ?? CATEGORY_TO_TEMPLATE[lead.category] ?? 'home-plumber'
  return lead.template_slug ?? CATEGORY_TO_TEMPLATE[lead.category] ?? 'home-plumber'
}

// GET /:leadId/preview?variant=B&category=Roofer — returns generated content for the editor
router.get('/:leadId/preview', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query('SELECT * FROM leads WHERE id = $1', [req.params.leadId])
    const lead = rows[0] as LeadRow | undefined
    if (!lead) { res.status(404).json({ error: 'Lead not found' }); return }

    const variant = (['A', 'B', 'C'].includes(req.query.variant as string)
      ? req.query.variant : 'B') as 'A' | 'B' | 'C'
    const overrideCategory = typeof req.query.category === 'string' ? req.query.category : undefined
    const templateSlug = resolveTemplateSlug(lead, overrideCategory)
    const category = resolveCategory(lead, overrideCategory)
    const content = generatePageContent(
      templateSlug, variant,
      lead.business_name, lead.phone ?? '', lead.city ?? '', lead.state ?? '', category
    )
    res.json({ ...content, extras: await leadExtras(lead) })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed' })
  }
})

router.post('/:leadId', requireAdmin, async (req: AuthRequest, res) => {
  const result = deploySchema.safeParse(req.body)
  if (!result.success) { res.status(400).json({ error: 'Invalid input' }); return }
  const { templateVariant, templateId, category: overrideCategory, emailTo, contentOverrides } = result.data

  try {
    const { rows } = await pool.query('SELECT * FROM leads WHERE id = $1', [req.params.leadId])
    const lead = rows[0] as LeadRow | undefined
    if (!lead) { res.status(404).json({ error: 'Lead not found' }); return }

    // First-ever deploy for this lead gets the plain slug. Every redeploy
    // after that (e.g. trying a different template) gets its own numbered
    // slug instead of overwriting the previously-live page — so switching
    // templates never breaks a link someone's already been given.
    const slugBase = lead.page_slug_base ?? makeSlug(lead.business_name, lead.city ?? '', lead.state ?? '')
    const deployCount = (lead.deploy_count ?? 0) + 1
    const slug = deployCount === 1 ? slugBase : `${slugBase}${deployCount - 1}`

    const templateSlug = resolveTemplateSlug(lead, overrideCategory)
    const category = resolveCategory(lead, overrideCategory)
    const base = generatePageContent(
      templateSlug, templateVariant,
      lead.business_name, lead.phone ?? '', lead.city ?? '', lead.state ?? '', category
    )

    const content = {
      ...base,
      ...(contentOverrides?.tagline ? { tagline: contentOverrides.tagline } : {}),
      ...(templateId ? { template_id: templateId } : {}),
      extras: await leadExtras(lead),
      hero: { ...base.hero, ...contentOverrides?.hero },
      services: contentOverrides?.services ?? base.services,
    }

    const previewPath = `/generated/${slug}`
    const previewUrl = `${getPublicOrigin()}${previewPath}`

    // The inserts below are what make the page live — routes/pages.ts serves
    // page_content straight out of Postgres, and it's the same app/origin
    // already running this request. No external publish step, no separate
    // host to wait on — the page is live the instant these queries commit.
    //
    // A row in page_versions is added (never overwritten) so this exact slug
    // stays servable forever, independent of any later redeploy — the leads
    // row below is only ever a "what's current" pointer, not the source of
    // truth for any individual version.
    await pool.query(
      `INSERT INTO page_versions (lead_id, slug, version, template_id, page_content) VALUES ($1, $2, $3, $4, $5)`,
      [lead.id, slug, deployCount, templateId ?? null, JSON.stringify(content)]
    )

    await pool.query(
      `UPDATE leads SET page_slug=$1, page_slug_base=$2, deploy_count=$3, page_content=$4, published=true, deployed_at=now(), preview_url=$5 WHERE id=$6`,
      [slug, slugBase, deployCount, JSON.stringify(content), previewPath, lead.id]
    )

    if (emailTo) {
      await sendPreviewEmail(emailTo, lead.business_name, previewUrl)
      await pool.query('UPDATE leads SET email_sent=true WHERE id=$1', [lead.id])
    }

    res.json({ previewUrl, slug, message: 'Page deployed' })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Deploy failed' })
  }
})

// GET /:leadId/status — the deploy tracking check. Deploys are now a single
// synchronous DB write (see POST above), so "is this lead deployed" is just
// deploy_count > 0 — no external host to poll, no build to wait on.
router.get('/:leadId/status', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT preview_url, deploy_count, deployed_at FROM leads WHERE id = $1',
      [req.params.leadId]
    )
    const lead = rows[0] as { preview_url: string | null; deploy_count: number | null; deployed_at: string | null } | undefined
    if (!lead?.preview_url || !lead.deploy_count) { res.json({ live: false }); return }

    res.json({
      live: true,
      previewUrl: `${getPublicOrigin()}${lead.preview_url}`,
      deployCount: lead.deploy_count,
      deployedAt: lead.deployed_at,
    })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Status check failed' })
  }
})

// GET /:leadId/versions — every deployed version for this lead, newest first.
// Powers the "deployed versions" list in the editor — previously impossible
// to show since only the latest version was ever persisted anywhere.
router.get('/:leadId/versions', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT slug, version, template_id, created_at FROM page_versions WHERE lead_id = $1 ORDER BY version DESC`,
      [req.params.leadId]
    )
    res.json({
      versions: rows.map(r => ({
        slug: r.slug as string,
        version: r.version as number,
        templateId: r.template_id as string | null,
        createdAt: r.created_at as string,
        previewUrl: `${getPublicOrigin()}/generated/${r.slug}`,
      })),
    })
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to list versions' })
  }
})

router.delete('/:leadId', requireAdmin, async (req: AuthRequest, res) => {
  try {
    await pool.query('UPDATE leads SET published=false WHERE id=$1', [req.params.leadId])
    res.json({ message: 'Page unpublished' })
  } catch {
    res.status(500).json({ error: 'Database error' })
  }
})

export default router
