import { RawBusiness } from './normalizer'

// Try multiple instances — main is often rate-limited; kumi is a reliable mirror
const OVERPASS_URLS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
]
const TIMEOUT_MS = 20_000

// OSM tags that indicate a business/place
const PLACE_TAGS = ['shop', 'amenity', 'craft', 'office', 'tourism', 'leisure']

interface OverpassElement {
  type: string
  id: number
  tags?: Record<string, string>
}

interface OverpassResponse {
  elements: OverpassElement[]
}

function buildQuery(category: string, location: string): string {
  const tag = inferOsmTag(category)
  // Strip state abbreviation (e.g. "Austin, TX" → "Austin") for OSM area lookup
  const city = location.split(',')[0].trim()
  // Use place=city or place=town to disambiguate without regex (regex causes 406 on some Overpass instances)
  return `[out:json][timeout:25];
(
  area["name"="${city}"]["place"="city"];
  area["name"="${city}"]["place"="town"];
)->.searchArea;
(
  nwr[${tag}][!"website"][!"contact:website"](area.searchArea);
);
out tags center 100;`
}

// Map our categories to OSM primary tags
function inferOsmTag(category: string): string {
  const c = category.toLowerCase()
  if (/plumb|electric|hvac|heat|cool|roof|contractor/.test(c)) return 'craft'
  if (/salon|barber|nail|beauty|spa/.test(c)) return 'shop~"hairdresser|beauty"'
  if (/restaurant|cafe|coffee|pizza|food/.test(c)) return 'amenity~"restaurant|cafe|fast_food"'
  if (/lawyer|attorney|accountant|consultant/.test(c)) return 'office'
  return 'shop'
}

function parseElement(el: OverpassElement, category: string): RawBusiness | null {
  const t = el.tags
  if (!t) return null

  const name = t.name
  if (!name) return null

  const phone = t.phone || t['contact:phone'] || null
  const email = t.email || t['contact:email'] || null
  const city = t['addr:city'] || null
  const state = t['addr:state'] || null
  const zip = t['addr:postcode'] || null
  const address = t['addr:street']
    ? `${t['addr:housenumber'] || ''} ${t['addr:street']}`.trim()
    : null

  return {
    name,
    phone,
    email,
    address,
    city,
    state,
    zip,
    category,
    website_url: null, // filtered out by query — these have no website tag
    source: 'osm',
  }
}

export async function searchOverpass(category: string, location: string): Promise<RawBusiness[]> {
  const query = buildQuery(category, location)

  for (const url of OVERPASS_URLS) {
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      })
      clearTimeout(timer)

      if (!res.ok) {
        console.warn(`[overpass] ${url} returned HTTP ${res.status} — trying next`)
        continue
      }

      const data = await res.json() as OverpassResponse
      const results = data.elements
        .map(el => parseElement(el, category))
        .filter((x): x is RawBusiness => x !== null)

      console.log(`[overpass] ${results.length} no-website businesses for "${category} in ${location}" via ${new URL(url).hostname}`)
      return results
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      console.warn(`[overpass] ${url} failed: ${msg} — trying next`)
    }
  }

  console.warn('[overpass] all instances failed — skipping')
  return []
}
