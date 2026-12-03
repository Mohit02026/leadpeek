// Cities dense enough that a 1 km grid and a zoom-14 door search are needed to see the clinic's real neighbours.
// Whole-name match only, so a suburb such as "Miami Gardens" or "Cambridge" is not dense just for sharing a word.
const DENSE_CITIES = new Set([
  'los angeles', 'new york', 'new york city', 'nyc', 'manhattan', 'brooklyn', 'queens', 'bronx', 'the bronx', 'staten island',
  'chicago', 'san francisco', 'miami', 'boston',
])

const normalise = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export function isDenseCity(city: string | null | undefined): boolean {
  return !!city && DENSE_CITIES.has(normalise(city))
}
