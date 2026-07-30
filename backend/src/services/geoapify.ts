import { RawBusiness } from './normalizer'

const BASE_URL = 'https://api.geoapify.com/v2/places'

interface GeoapifyFeature {
  properties: {
    name?: string
    formatted?: string
    address_line1?: string
    city?: string
    state?: string
    postcode?: string
    country_code?: string
    phone?: string
    website?: string
    email?: string
    categories?: string[]
    lat?: number
    lon?: number
  }
}

interface GeoapifyResponse {
  features: GeoapifyFeature[]
}

// Map our category strings to Geoapify category filters.
// Returns null for categories with no meaningful match — caller skips API for those.
function inferGeoapifyCategory(category: string): string | null {
  const c = category.toLowerCase()
  if (/salon|barber|hair/.test(c)) return 'service.beauty.hairdresser'
  if (/nail|beauty|spa|massage|tanning/.test(c)) return 'service.beauty'
  if (/restaurant|food/.test(c)) return 'catering.restaurant'
  if (/cafe|coffee/.test(c)) return 'catering.cafe'
  if (/electric/.test(c)) return 'service.electrician'
  if (/clean|laundry/.test(c)) return 'service.cleaning'
  if (/auto|car.repair|vehicle/.test(c)) return 'service.vehicle.repair.car'
  if (/locksmith/.test(c)) return 'service.locksmith'
  if (/carpenter|woodwork/.test(c)) return 'service.carpenter'
  if (/pet|dog.groom/.test(c)) return 'commercial.pet'
  // No good Geoapify category for plumber, HVAC, roofer, contractor, lawyer — skip
  return null
}

export async function searchGeoapify(category: string, location: string, limit = 100): Promise<RawBusiness[]> {
  const apiKey = process.env.GEOAPIFY_API_KEY
  if (!apiKey) {
    console.warn('[geoapify] GEOAPIFY_API_KEY not set — skipping')
    return []
  }

  try {
    const cat = inferGeoapifyCategory(category)
    if (!cat) {
      console.log(`[geoapify] no category mapping for "${category}" — skipping`)
      return []
    }
    // Geocode the location string to a bias point first, then search
    const geocodeUrl = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(location)}&apiKey=${apiKey}`
    const geocodeRes = await fetch(geocodeUrl)
    if (!geocodeRes.ok) { console.warn('[geoapify] geocode failed'); return [] }
    const geocodeData = await geocodeRes.json() as { features: { properties: { lat: number; lon: number } }[] }
    const loc = geocodeData.features[0]?.properties
    if (!loc) { console.warn('[geoapify] location not found'); return [] }

    const url = new URL(BASE_URL)
    url.searchParams.set('categories', cat)
    url.searchParams.set('filter', `circle:${loc.lon},${loc.lat},10000`)
    url.searchParams.set('limit', String(Math.min(limit, 500)))
    url.searchParams.set('apiKey', apiKey)

    const res = await fetch(url.toString())
    if (!res.ok) {
      const body = await res.text()
      console.warn(`[geoapify] HTTP ${res.status}: ${body.substring(0, 200)}`)
      return []
    }

    const data = await res.json() as GeoapifyResponse
    const results: RawBusiness[] = []

    for (const f of data.features) {
      const p = f.properties
      if (!p.name) continue
      // filter: keep only those without a real website
      if (p.website) continue

      results.push({
        name: p.name,
        phone: p.phone || null,
        email: p.email || null,
        address: p.address_line1 || null,
        city: p.city || null,
        state: p.state || null,
        zip: p.postcode || null,
        category,
        website_url: null,
        source: 'geoapify',
      })
    }

    console.log(`[geoapify] ${results.length} no-website results for "${category} in ${location}"`)
    return results
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    console.warn(`[geoapify] failed: ${msg}`)
    return []
  }
}
