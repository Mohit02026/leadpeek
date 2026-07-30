import pool from '../db/client'
import { normalizeEmail, normalizePhone, hasRealWebsite } from './normalizer'

const APIFY_IG_ACTOR = process.env.APIFY_IG_ACTOR ?? 'apify/instagram-scraper'
const APIFY_FB_ACTOR = process.env.APIFY_FB_ACTOR ?? 'apify/facebook-pages-scraper'
const IG_BATCH_MAX = 100
const FB_BATCH_MAX = 50

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/

function extractEmail(text: string | null | undefined): string | null {
  if (!text) return null
  const m = text.match(EMAIL_RE)
  return m ? m[0].toLowerCase() : null
}

interface IgItem {
  username?: string
  inputUrl?: string
  biography?: string
  publicEmail?: string
  businessEmail?: string
  businessPhoneNumber?: string
  externalUrl?: string
}

interface FbItem {
  url?: string
  email?: string
  phone?: string
  website?: string
  about?: string
}

interface QueueEntry {
  id: string
  lead_id: string
  facebook_url: string | null
  instagram_url: string | null
}

async function pollApifyRun(runId: string, token: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 10_000))
    const res = await fetch(`https://api.apify.com/v2/actor-runs/${runId}?token=${token}`)
    if (!res.ok) throw new Error('Failed to poll Apify run')
    const data = await res.json() as { data: { status: string; defaultDatasetId: string } }
    const { status, defaultDatasetId } = data.data
    if (status === 'SUCCEEDED') return defaultDatasetId
    if (['FAILED', 'ABORTED', 'TIMED-OUT'].includes(status)) throw new Error(`Apify run ${status}`)
  }
  throw new Error('Polling timeout')
}

async function fetchDataset<T>(datasetId: string, token: string): Promise<T[]> {
  const res = await fetch(`https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}&limit=500`)
  if (!res.ok) throw new Error('Failed to fetch dataset')
  return res.json() as Promise<T[]>
}

async function runActor(actorId: string, input: unknown, token: string): Promise<string> {
  const actorSlug = actorId.replace('/', '~')
  const res = await fetch(
    `https://api.apify.com/v2/acts/${actorSlug}/runs?token=${token}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    }
  )
  if (!res.ok) throw new Error(`Failed to start actor ${actorId}: ${await res.text()}`)
  const data = await res.json() as { data: { id: string } }
  return data.data.id
}

async function applyEnrichment(
  leadId: string,
  email: string | null,
  phone: string | null,
  websiteUrl: string | null
): Promise<void> {
  if (websiteUrl && hasRealWebsite(websiteUrl)) {
    // Found a real website via social — mark lead as having a website
    await pool.query(
      `UPDATE leads SET has_website = true, website_url = $1, website_status = 'found_via_social' WHERE id = $2`,
      [websiteUrl, leadId]
    )
    return
  }

  const updates: string[] = []
  const values: (string | null)[] = []
  let i = 1

  if (email) {
    updates.push(`email = COALESCE(email, $${i++})`)
    values.push(normalizeEmail(email))
  }
  if (phone) {
    updates.push(`phone = COALESCE(phone, $${i++})`)
    updates.push(`phone_normalized = COALESCE(phone_normalized, $${i++})`)
    values.push(phone)
    values.push(normalizePhone(phone))
  }
  if (updates.length === 0) return

  // Recompute contact_tier inline
  updates.push(`contact_tier = CASE
    WHEN COALESCE(email, $${i}) IS NOT NULL AND COALESCE(phone, $${i + 1}) IS NOT NULL THEN 1
    WHEN COALESCE(email, $${i}) IS NOT NULL THEN 2
    WHEN COALESCE(phone, $${i + 1}) IS NOT NULL THEN 3
    ELSE 4
  END`)
  values.push(email, phone)
  i += 2

  values.push(leadId)
  await pool.query(
    `UPDATE leads SET ${updates.join(', ')} WHERE id = $${i}`,
    values
  )
}

async function enrichFromInstagram(entries: QueueEntry[], token: string): Promise<Map<string, { email: string | null; phone: string | null; website: string | null }>> {
  const results = new Map<string, { email: string | null; phone: string | null; website: string | null }>()
  const urls = entries.map(e => e.instagram_url).filter(Boolean) as string[]
  if (urls.length === 0) return results

  // Multiple queue entries (duplicate leads from separate scrapes) can point
  // at the same profile — the actor rejects the whole batch if its input
  // list has duplicates, so it must be deduped before being sent.
  const batch = [...new Set(urls)].slice(0, IG_BATCH_MAX)
  console.log(`[social-enricher] running IG actor on ${batch.length} profiles`)

  const runId = await runActor(APIFY_IG_ACTOR, {
    directUrls: batch,
    resultsType: 'details',
    resultsLimit: 1,
    addParentData: false,
  }, token)

  const datasetId = await pollApifyRun(runId, token)
  const items = await fetchDataset<IgItem>(datasetId, token)

  for (const item of items) {
    const url = item.inputUrl ?? (item.username ? `https://www.instagram.com/${item.username}/` : null)
    if (!url) continue
    const email = item.publicEmail ?? item.businessEmail ?? extractEmail(item.biography)
    const phone = item.businessPhoneNumber ?? null
    const website = item.externalUrl ?? null
    results.set(url.toLowerCase().replace(/\/$/, ''), { email: email ?? null, phone, website })
  }

  return results
}

async function enrichFromFacebook(entries: QueueEntry[], token: string): Promise<Map<string, { email: string | null; phone: string | null; website: string | null }>> {
  const results = new Map<string, { email: string | null; phone: string | null; website: string | null }>()
  const urls = entries.map(e => e.facebook_url).filter(Boolean) as string[]
  if (urls.length === 0) return results

  // Same dedup reasoning as the IG batch above.
  const batch = [...new Set(urls)].slice(0, FB_BATCH_MAX)
  console.log(`[social-enricher] running FB actor on ${batch.length} pages`)

  const runId = await runActor(APIFY_FB_ACTOR, {
    startUrls: batch.map(url => ({ url })),
    maxPosts: 0,
  }, token)

  const datasetId = await pollApifyRun(runId, token)
  const items = await fetchDataset<FbItem>(datasetId, token)

  for (const item of items) {
    if (!item.url) continue
    const email = item.email ?? extractEmail(item.about)
    const phone = item.phone ?? null
    const website = item.website ?? null
    results.set(item.url.toLowerCase().replace(/\/$/, ''), { email: email ?? null, phone, website })
  }

  return results
}

export async function runSocialEnrichment(): Promise<{ processed: number; enriched: number; disqualified: number }> {
  const token = process.env.APIFY_API_TOKEN
  if (!token) throw new Error('APIFY_API_TOKEN not set')

  // Fetch pending queue entries that have at least one social URL
  const { rows: entries } = await pool.query<QueueEntry>(
    `SELECT id, lead_id, facebook_url, instagram_url
     FROM facebook_queue
     WHERE status = 'pending'
       AND (facebook_url IS NOT NULL OR instagram_url IS NOT NULL)
     ORDER BY created_at ASC
     LIMIT $1`,
    [Math.max(IG_BATCH_MAX, FB_BATCH_MAX)]
  )

  if (entries.length === 0) {
    console.log('[social-enricher] no pending entries')
    return { processed: 0, enriched: 0, disqualified: 0 }
  }

  console.log(`[social-enricher] processing ${entries.length} queue entries`)

  const igEntries = entries.filter(e => e.instagram_url)
  const fbEntries = entries.filter(e => e.facebook_url)

  let igFailed = false
  let fbFailed = false

  const [igResults, fbResults] = await Promise.all([
    enrichFromInstagram(igEntries, token).catch(err => {
      igFailed = true
      console.error('[social-enricher] IG actor failed:', err instanceof Error ? err.message : err)
      return new Map<string, { email: string | null; phone: string | null; website: string | null }>()
    }),
    enrichFromFacebook(fbEntries, token).catch(err => {
      fbFailed = true
      console.error('[social-enricher] FB actor failed:', err instanceof Error ? err.message : err)
      return new Map<string, { email: string | null; phone: string | null; website: string | null }>()
    }),
  ])

  let enriched = 0
  let disqualified = 0
  let retrying = 0

  for (const entry of entries) {
    const igKey = entry.instagram_url?.toLowerCase().replace(/\/$/, '') ?? ''
    const fbKey = entry.facebook_url?.toLowerCase().replace(/\/$/, '') ?? ''
    const ig = igResults.get(igKey)
    const fb = fbResults.get(fbKey)

    // Prefer IG data, fall back to FB, merge where both present
    const email = ig?.email ?? fb?.email ?? null
    const phone = ig?.phone ?? fb?.phone ?? null
    const website = ig?.website ?? fb?.website ?? null

    if (email || phone || website) {
      await applyEnrichment(entry.lead_id, email, phone, website)
      if (website && hasRealWebsite(website)) disqualified++
      else enriched++
      await pool.query(
        `UPDATE facebook_queue SET status = 'done', processed_at = NOW() WHERE id = $1`,
        [entry.id]
      )
      continue
    }

    // Nothing found — but if the actor(s) this entry actually depended on
    // never ran (transient Apify failure), leave it pending instead of
    // recording a false "checked, no email" that would never retry.
    const dependsOnFailedActor = (entry.instagram_url && igFailed) || (entry.facebook_url && fbFailed)
    if (dependsOnFailedActor) {
      retrying++
      continue
    }

    await pool.query(
      `UPDATE facebook_queue SET status = 'done', processed_at = NOW() WHERE id = $1`,
      [entry.id]
    )
  }

  console.log(`[social-enricher] done — ${enriched} enriched, ${disqualified} disqualified (found website), ${retrying} left pending for retry`)
  return { processed: entries.length, enriched, disqualified }
}
