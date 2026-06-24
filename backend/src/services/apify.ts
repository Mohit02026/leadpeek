import pool from '../db/client'
import { CATEGORY_TO_TEMPLATE } from '../lib/templates'

interface ApifyPlace {
  title: string
  phone?: string
  address?: string
  city?: string
  state?: string
  postalCode?: string
  website?: string
  url?: string
  totalScore?: number
  reviewsCount?: number
}

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

async function insertLead(campaignId: string, item: ApifyPlace, category: string): Promise<boolean> {
  const hasWebsite = !!item.website
  const templateSlug = hasWebsite ? null : (CATEGORY_TO_TEMPLATE[category] ?? null)
  const businessSlug = slugify(`${item.title}-${item.city ?? ''}-${item.state ?? ''}`)
  const previewUrl = templateSlug ? `/generated/${businessSlug}` : null

  const { rows } = await pool.query(
    `INSERT INTO leads (campaign_id,business_name,phone,address,city,state,zip,category,rating,review_count,google_maps_url,has_website,website_url,template_slug,preview_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     ON CONFLICT (campaign_id,business_name) DO NOTHING RETURNING id`,
    [campaignId, item.title, item.phone ?? null, item.address ?? null, item.city ?? null, item.state ?? null, item.postalCode ?? null, category, item.totalScore ?? null, item.reviewsCount ?? null, item.url ?? null, hasWebsite, item.website ?? null, templateSlug, previewUrl]
  )

  if (!hasWebsite && rows[0]) {
    await pool.query(
      `INSERT INTO lead_status (lead_id, status) VALUES ($1, 'new') ON CONFLICT DO NOTHING`,
      [rows[0].id]
    )
    return true
  }
  return false
}

async function saveResults(datasetId: string, token: string, campaignId: string, category: string) {
  const res = await fetch(`https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}&limit=200`)
  if (!res.ok) throw new Error('Failed to fetch Apify dataset')
  const items = await res.json() as ApifyPlace[]

  let noWebsiteCount = 0
  for (const item of items) {
    if (await insertLead(campaignId, item, category)) noWebsiteCount++
  }

  await pool.query(
    `UPDATE campaigns SET status='done', total_found=$1, no_website_count=$2 WHERE id=$3`,
    [items.length, noWebsiteCount, campaignId]
  )
}

async function pollRun(runId: string, token: string, campaignId: string, category: string) {
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 10_000))
    const res = await fetch(`https://api.apify.com/v2/actor-runs/${runId}?token=${token}`)
    const data = await res.json() as { data: { status: string; defaultDatasetId: string } }
    if (data.data.status === 'SUCCEEDED') {
      await saveResults(data.data.defaultDatasetId, token, campaignId, category)
      return
    }
    if (['FAILED', 'ABORTED', 'TIMED-OUT'].includes(data.data.status)) {
      throw new Error(`Apify run ${data.data.status}`)
    }
  }
  throw new Error('Polling timeout')
}

export async function triggerScrape(campaignId: string, location: string, category: string) {
  const token = process.env.APIFY_API_TOKEN
  if (!token) throw new Error('APIFY_API_TOKEN not set')

  const res = await fetch(
    `https://api.apify.com/v2/acts/lukaskrivka~google-maps-scraper/runs?token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchString: `${category} in ${location}`, maxCrawledPlaces: 100, language: 'en' }),
    }
  )
  if (!res.ok) throw new Error('Failed to start Apify run')
  const runData = await res.json() as { data: { id: string } }
  await pollRun(runData.data.id, token, campaignId, category)
}
