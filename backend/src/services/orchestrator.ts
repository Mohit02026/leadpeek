import pool from '../db/client'
import { RawBusiness, upsertBusiness, hasRealWebsite } from './normalizer'
import { searchApify } from './apify'
import { searchOverpass } from './overpass'
import { searchGeoapify } from './geoapify'
import { enrichWithOutscraper } from './outscraper'
import { runSocialEnrichment } from './social-enricher'
import { CATEGORY_TO_TEMPLATE } from '../lib/templates'

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

function computeContactTier(email: string | null, phone: string | null): number {
  if (email && phone) return 1
  if (email) return 2
  if (phone) return 3
  return 4
}

async function enrichIfNeeded(stagingId: string, businessName: string, location: string): Promise<void> {
  const { rows } = await pool.query(
    `SELECT phone, email FROM staging_businesses WHERE id = $1`,
    [stagingId]
  )
  const record = rows[0]
  if (!record) return

  // Already have both — skip
  if (record.phone && record.email) return

  // Outscraper enrichment (free tier — 500/month)
  const { phone, email } = await enrichWithOutscraper(businessName, location)

  if (phone || email) {
    await pool.query(
      `UPDATE staging_businesses SET
         phone = COALESCE(phone, $1),
         phone_normalized = COALESCE(phone_normalized, regexp_replace($1, '[^0-9]', '', 'g')),
         email = COALESCE(email, $2),
         updated_at = NOW()
       WHERE id = $3`,
      [phone, email, stagingId]
    )
  }

  // Mark for facebook queue if still missing email after enrichment
  const { rows: updated } = await pool.query(
    `SELECT phone, email, facebook_url, instagram_url FROM staging_businesses WHERE id = $1`,
    [stagingId]
  )
  const u = updated[0]
  if (!u?.email && (u?.facebook_url || u?.instagram_url)) {
    await pool.query(
      `UPDATE staging_businesses SET needs_facebook_check = true WHERE id = $1`,
      [stagingId]
    )
  }
}

async function promoteToLead(stagingId: string, campaignId: string, category: string): Promise<void> {
  const { rows } = await pool.query(
    `SELECT * FROM staging_businesses WHERE id = $1`,
    [stagingId]
  )
  const s = rows[0]
  if (!s) return

  const templateSlug = CATEGORY_TO_TEMPLATE[category] ?? null
  const businessSlug = slugify(`${s.name}-${s.city ?? ''}-${s.state ?? ''}`)
  const previewUrl = templateSlug ? `/generated/${businessSlug}` : null
  const contactTier = computeContactTier(s.email, s.phone)

  const { rows: leadRows } = await pool.query(
    `INSERT INTO leads
       (campaign_id, business_name, phone, email, address, city, state, zip,
        category, rating, review_count, google_maps_url, has_website, website_url,
        facebook_url, instagram_url, template_slug, preview_url,
        sources, contact_tier, website_status,
        name_normalized, phone_normalized, needs_facebook_check)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24)
     ON CONFLICT (campaign_id, business_name) DO UPDATE SET
       phone          = COALESCE(leads.phone, EXCLUDED.phone),
       email          = COALESCE(leads.email, EXCLUDED.email),
       sources        = array(SELECT DISTINCT unnest(leads.sources || EXCLUDED.sources)),
       contact_tier   = EXCLUDED.contact_tier
     RETURNING id`,
    [
      campaignId, s.name, s.phone, s.email,
      s.address, s.city, s.state, s.zip,
      category, s.rating, s.review_count, s.google_maps_url,
      false, s.website_url,
      s.facebook_url, s.instagram_url,
      templateSlug, previewUrl,
      s.sources, contactTier, 'none',
      s.name_normalized, s.phone_normalized, s.needs_facebook_check,
    ]
  )

  const leadId = leadRows[0]?.id
  if (!leadId) return

  // Queue for facebook/instagram enrichment — must happen after the lead
  // row above exists, since this references it by id.
  if (s.needs_facebook_check) {
    await pool.query(
      `INSERT INTO facebook_queue (lead_id, facebook_url, instagram_url)
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [leadId, s.facebook_url, s.instagram_url]
    )
  }

  await pool.query(
    `INSERT INTO lead_status (lead_id, status) VALUES ($1, 'new') ON CONFLICT DO NOTHING`,
    [leadId]
  )
}

export async function runOrchestrator(campaignId: string, location: string, category: string, limit = 100): Promise<void> {
  console.log(`[orchestrator] starting — campaign ${campaignId}, "${category} in ${location}"`)

  // Run all discovery sources in parallel
  const [apifyResults, overpassResults, geoapifyResults] = await Promise.all([
    searchApify(category, location, limit),
    searchOverpass(category, location),
    searchGeoapify(category, location),
  ])

  const allRaw: RawBusiness[] = [...apifyResults, ...overpassResults, ...geoapifyResults]
  console.log(`[orchestrator] ${allRaw.length} total raw records across all sources`)

  // Filter to no-website only
  const noWebsite = allRaw.filter(r => !hasRealWebsite(r.website_url))
  console.log(`[orchestrator] ${noWebsite.length} no-website businesses after filter`)

  // Upsert all into staging (normalize + dedup)
  const stagingIds: string[] = []
  for (const raw of noWebsite) {
    const id = await upsertBusiness(raw)
    stagingIds.push(id)
  }

  // Deduplicate staging ids (same business found by multiple sources)
  const uniqueIds = [...new Set(stagingIds)]
  console.log(`[orchestrator] ${uniqueIds.length} unique businesses after dedup`)

  // Enrichment waterfall + promote to leads
  let noWebsiteCount = 0
  for (const stagingId of uniqueIds) {
    try {
      const { rows: nameRows } = await pool.query(
        `SELECT name FROM staging_businesses WHERE id = $1`,
        [stagingId]
      )
      const businessName = nameRows[0]?.name ?? ''
      await enrichIfNeeded(stagingId, businessName, location)
      await promoteToLead(stagingId, campaignId, category)
      noWebsiteCount++
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      console.error(`[orchestrator] failed to promote staging ${stagingId}: ${msg}`)
    }
  }

  await pool.query(
    `UPDATE campaigns SET status='done', total_found=$1, no_website_count=$2 WHERE id=$3`,
    [allRaw.length, noWebsiteCount, campaignId]
  )

  console.log(`[orchestrator] done — ${noWebsiteCount} leads saved`)

  // Auto-trigger social enrichment if any leads have FB/IG URLs queued
  if (process.env.APIFY_API_TOKEN) {
    const { rows } = await pool.query(
      `SELECT COUNT(*) as count FROM facebook_queue
       WHERE status = 'pending' AND (facebook_url IS NOT NULL OR instagram_url IS NOT NULL)`
    )
    const pending = Number(rows[0].count)
    if (pending > 0) {
      console.log(`[orchestrator] ${pending} leads queued for social enrichment — running in background`)
      runSocialEnrichment().catch((err: unknown) => {
        console.error('[orchestrator] social enrichment error:', err instanceof Error ? err.message : err)
      })
    }
  }
}
