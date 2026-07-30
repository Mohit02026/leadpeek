// Outscraper enrichment — fills missing phone/email on a lead by name + address
// Free tier: 500 records/month. Skips gracefully if key not set.

interface OutscraperResult {
  name?: string
  phone?: string
  full_address?: string
  site?: string
  emails?: string
  [key: string]: unknown
}

export async function enrichWithOutscraper(
  businessName: string,
  location: string
): Promise<{ phone: string | null; email: string | null }> {
  const apiKey = process.env.OUTSCRAPER_API_KEY
  if (!apiKey) {
    console.warn('[outscraper] OUTSCRAPER_API_KEY not set — skipping enrichment')
    return { phone: null, email: null }
  }

  try {
    const query = encodeURIComponent(`${businessName}, ${location}`)
    const url = `https://api.app.outscraper.com/maps/search-v3?query=${query}&limit=1&async=false`

    const res = await fetch(url, {
      headers: { 'X-API-KEY': apiKey },
    })

    if (!res.ok) {
      console.warn(`[outscraper] HTTP ${res.status}`)
      return { phone: null, email: null }
    }

    const data = await res.json() as { data?: OutscraperResult[][] }
    const result = data.data?.[0]?.[0]

    if (!result) return { phone: null, email: null }

    const phone = result.phone || null
    const email = result.emails?.split(',')[0]?.trim() || null

    return { phone, email }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.warn(`[outscraper] failed: ${msg}`)
    return { phone: null, email: null }
  }
}
