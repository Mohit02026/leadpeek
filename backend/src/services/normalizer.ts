import pool from '../db/client'

export interface RawBusiness {
  name: string
  phone?: string | null
  email?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
  category?: string | null
  website_url?: string | null
  rating?: number | null
  review_count?: number | null
  google_maps_url?: string | null
  facebook_url?: string | null
  instagram_url?: string | null
  source: string
}

export interface NormalizedBusiness {
  name: string
  name_normalized: string
  phone: string | null
  phone_normalized: string | null
  email: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  category: string | null
  website_url: string | null
  rating: number | null
  review_count: number | null
  google_maps_url: string | null
  facebook_url: string | null
  instagram_url: string | null
  sources: string[]
}

const SOCIAL_DOMAINS = ['facebook.com', 'fb.com', 'instagram.com', 'm.facebook.com']
const SKIP_DOMAINS = ['twitter.com', 'x.com', 'youtube.com', 'yelp.com', 'tripadvisor.com', 'google.com']
const STRIP_SUFFIXES = /\b(llc|inc|corp|co|ltd|the|and|&)\b/g

export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(STRIP_SUFFIXES, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  // strip leading country code 1
  return digits.length === 11 && digits[0] === '1' ? digits.slice(1) : digits.slice(-10)
}

export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim()
}

export function getDomain(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}

export function isSocialUrl(url: string | null | undefined): boolean {
  if (!url) return false
  return SOCIAL_DOMAINS.some(d => getDomain(url).includes(d))
}

export function isSkipUrl(url: string | null | undefined): boolean {
  if (!url) return false
  return SKIP_DOMAINS.some(d => getDomain(url).includes(d))
}

export function hasRealWebsite(url: string | null | undefined): boolean {
  if (!url) return false
  if (isSocialUrl(url)) return false
  if (isSkipUrl(url)) return false
  return true
}

export function normalize(raw: RawBusiness): NormalizedBusiness {
  return {
    name: raw.name.trim(),
    name_normalized: normalizeName(raw.name),
    phone: raw.phone || null,
    phone_normalized: raw.phone ? normalizePhone(raw.phone) : null,
    email: raw.email ? normalizeEmail(raw.email) : null,
    address: raw.address || null,
    city: raw.city || null,
    state: raw.state || null,
    zip: raw.zip || null,
    category: raw.category || null,
    website_url: raw.website_url || null,
    rating: raw.rating ?? null,
    review_count: raw.review_count ?? null,
    google_maps_url: raw.google_maps_url || null,
    facebook_url: raw.facebook_url || (isSocialUrl(raw.website_url) && getDomain(raw.website_url!).includes('facebook') ? (raw.website_url ?? null) : null),
    instagram_url: raw.instagram_url || (isSocialUrl(raw.website_url) && getDomain(raw.website_url!).includes('instagram') ? (raw.website_url ?? null) : null),
    sources: [raw.source],
  }
}

// Returns existing staging record id if duplicate found, null if new
export async function findDuplicate(b: NormalizedBusiness): Promise<{ id: string; confidence: number } | null> {
  // 1. exact phone match
  if (b.phone_normalized) {
    const { rows } = await pool.query(
      `SELECT id FROM staging_businesses WHERE phone_normalized = $1 LIMIT 1`,
      [b.phone_normalized]
    )
    if (rows[0]) return { id: rows[0].id, confidence: 1.0 }
  }

  // 2. exact email match
  if (b.email) {
    const { rows } = await pool.query(
      `SELECT id FROM staging_businesses WHERE email = $1 LIMIT 1`,
      [b.email]
    )
    if (rows[0]) return { id: rows[0].id, confidence: 1.0 }
  }

  // 3. fuzzy name + zip (requires pg_trgm)
  if (b.zip) {
    const { rows } = await pool.query(
      `SELECT id, similarity(name_normalized, $1) as score
       FROM staging_businesses
       WHERE zip = $2 AND similarity(name_normalized, $1) > 0.6
       ORDER BY score DESC LIMIT 1`,
      [b.name_normalized, b.zip]
    )
    if (rows[0]) {
      const score = parseFloat(rows[0].score)
      if (score >= 0.85) return { id: rows[0].id, confidence: score }
      if (score >= 0.65) return { id: rows[0].id, confidence: score } // low confidence → review queue
    }
  }

  return null
}

// Merge incoming data into existing staging record (never overwrite, only fill nulls)
export async function mergeIntoStaging(existingId: string, b: NormalizedBusiness): Promise<void> {
  await pool.query(
    `UPDATE staging_businesses SET
       phone          = COALESCE(phone, $1),
       phone_normalized = COALESCE(phone_normalized, $2),
       email          = COALESCE(email, $3),
       address        = COALESCE(address, $4),
       city           = COALESCE(city, $5),
       state          = COALESCE(state, $6),
       zip            = COALESCE(zip, $7),
       rating         = COALESCE(rating, $8),
       review_count   = COALESCE(review_count, $9),
       google_maps_url = COALESCE(google_maps_url, $10),
       facebook_url   = COALESCE(facebook_url, $11),
       instagram_url  = COALESCE(instagram_url, $12),
       sources        = array(SELECT DISTINCT unnest(sources || $13::text[])),
       updated_at     = NOW()
     WHERE id = $14`,
    [
      b.phone, b.phone_normalized, b.email,
      b.address, b.city, b.state, b.zip,
      b.rating, b.review_count,
      b.google_maps_url, b.facebook_url, b.instagram_url,
      b.sources, existingId,
    ]
  )
}

// Insert new staging record, return id
export async function insertStaging(b: NormalizedBusiness): Promise<string> {
  const { rows } = await pool.query(
    `INSERT INTO staging_businesses
       (name, name_normalized, phone, phone_normalized, email,
        address, city, state, zip, category,
        website_url, rating, review_count,
        google_maps_url, facebook_url, instagram_url, sources)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
     RETURNING id`,
    [
      b.name, b.name_normalized, b.phone, b.phone_normalized, b.email,
      b.address, b.city, b.state, b.zip, b.category,
      b.website_url, b.rating, b.review_count,
      b.google_maps_url, b.facebook_url, b.instagram_url, b.sources,
    ]
  )
  return rows[0].id
}

// Add to review queue for manual check
export async function flagForReview(stagingId: string, reason: string, suggestedAction: string): Promise<void> {
  await pool.query(
    `INSERT INTO review_queue (staging_id, reason, suggested_action) VALUES ($1, $2, $3)`,
    [stagingId, reason, suggestedAction]
  )
}

// Upsert: normalize → dedup → merge or insert → return staging id
export async function upsertBusiness(raw: RawBusiness): Promise<string> {
  const b = normalize(raw)
  const dup = await findDuplicate(b)

  if (dup) {
    if (dup.confidence >= 0.85) {
      await mergeIntoStaging(dup.id, b)
      return dup.id
    }
    // low confidence fuzzy match — insert new but flag both for review
    const newId = await insertStaging(b)
    await flagForReview(newId, 'fuzzy_match', 'merge_or_keep')
    return newId
  }

  return insertStaging(b)
}
