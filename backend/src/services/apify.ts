import { RawBusiness } from './normalizer'

interface ScraperlinkPlace {
  title?: string
  phone?: string
  city?: string
  state?: string
  postalCode?: string
  website?: string
  googleMapsUrl?: string
  socialProfiles?: { url?: string; platform?: string }[]
  rating?: number
  reviewsCount?: number
}

function extractSocialUrl(profiles: ScraperlinkPlace['socialProfiles'], platform: string): string | null {
  return profiles?.find(p => p.platform?.toLowerCase().includes(platform))?.url ?? null
}

async function fetchDataset(datasetId: string, token: string): Promise<ScraperlinkPlace[]> {
  const res = await fetch(
    `https://api.apify.com/v2/datasets/${datasetId}/items?token=${token}&limit=200`
  )
  if (!res.ok) throw new Error('Failed to fetch Apify dataset')
  return res.json() as Promise<ScraperlinkPlace[]>
}

async function pollRun(runId: string, token: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 10_000))
    const res = await fetch(`https://api.apify.com/v2/actor-runs/${runId}?token=${token}`)
    if (!res.ok) throw new Error('Failed to poll Apify run')
    const data = await res.json() as { data: { status: string; defaultDatasetId: string } }
    const { status, defaultDatasetId } = data.data
    if (status === 'SUCCEEDED') return defaultDatasetId
    if (['FAILED', 'ABORTED', 'TIMED-OUT'].includes(status)) throw new Error(`Apify run ${status}`)
  }
  throw new Error('Polling timeout — run took over 5 minutes')
}

export async function searchApify(category: string, location: string, limit = 100): Promise<RawBusiness[]> {
  const token = process.env.APIFY_API_TOKEN
  if (!token) {
    console.warn('[apify] APIFY_API_TOKEN not set — skipping')
    return []
  }

  try {
    const res = await fetch(
      `https://api.apify.com/v2/acts/scraperlink~google-maps-scraper/runs?token=${token}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: [`${category} in ${location}`], num: limit }),
      }
    )
    if (!res.ok) throw new Error(`Failed to start Apify run: ${await res.text()}`)
    const runData = await res.json() as { data: { id: string } }
    const datasetId = await pollRun(runData.data.id, token)
    const items = await fetchDataset(datasetId, token)

    const results: RawBusiness[] = items
      .filter(item => item.title)
      .map(item => ({
        name: item.title!,
        phone: item.phone || null,
        city: item.city || null,
        state: item.state || null,
        zip: item.postalCode || null,
        website_url: item.website || null,
        google_maps_url: item.googleMapsUrl || null,
        facebook_url: extractSocialUrl(item.socialProfiles, 'facebook'),
        instagram_url: extractSocialUrl(item.socialProfiles, 'instagram'),
        rating: item.rating ?? null,
        review_count: item.reviewsCount ?? null,
        category,
        source: 'google_maps',
      }))

    console.log(`[apify] ${results.length} results for "${category} in ${location}"`)
    return results
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.warn(`[apify] failed: ${msg}`)
    return []
  }
}
