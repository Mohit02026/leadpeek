import { z } from 'zod'
import type { CollectContext, ResolvedLocation } from './context'
import { stamp } from './context'
import type { BusinessProfile } from './locations'
import { attempt, parseBusinessProfile } from './locations'
import type { DoorRow } from './rankings'
import { parseDoorRows } from './rankings'
import { Profile as ProfileShape, Profiles } from '../types'
import type { Provenance } from '../types'

// R1.4: the `profiles` section (page 6). Per location: review count, rating,
// one-star count, claimed, categories, phone, from get_business_profile (by cid).
// Rival per door: the largest profile (most reviews) among the rows of that
// location's door search that is not the client's, read from get_local_serp_results.
// The door search used is the first treatment in ctx.treatments (the head term,
// "med spa" for the Glow case, as the Spec's "largest profile in each clinic's
// med spa door search"), or opts.rivalKeyword.

export type ProfilesSection = z.infer<typeof Profiles>
// The contract exports the schema only, not the row type.
export type Profile = z.infer<typeof ProfileShape>

export interface DoorRows { locationId: string; keyword: string; rows: DoorRow[]; source: Provenance }

export interface ProfilesOptions {
  // Profiles already read by resolveLocations (by cid); skips the second call.
  profiles?: Map<string, BusinessProfile>
  // Door-search rows already read by the rankings collector (R1.2); skips the call here.
  doorRows?: DoorRows[]
  rivalKeyword?: string
  // Called once per location or rival that had to be left out, with the reason.
  warn?: (message: string) => void
}

const host = (s: string): string => s.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0]

const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

// Largest by reviews; ties go to the higher rating, then the better rank. A row with no cid, or a duplicate listing, that carries the
// client's own name is the client and never its rival.
export function pickRival(rows: DoorRow[], own: { cids: Set<string>; host: string; names?: string[] }): DoorRow | null {
  const mine = new Set((own.names ?? []).map(compact).filter(Boolean))
  const rivals = rows.filter(r => (r.cid === null || !own.cids.has(r.cid)) && !(r.domain && host(r.domain) === own.host) && !mine.has(compact(r.title))
    && (r.reviews ?? 0) > 0 && r.rating !== null)
  rivals.sort((a, b) => (b.reviews ?? 0) - (a.reviews ?? 0) || (b.rating ?? 0) - (a.rating ?? 0) || a.rank - b.rank)
  return rivals[0] ?? null
}

// "3100 Timmons Ln Suite 420, Houston, TX 77027" -> "Houston". R1.2's row parser keeps the address
// text, not address_info; a row whose address has fewer than 3 parts gets area null.
export function cityOf(address: string | null): string | null {
  const parts = (address ?? '').split(',')
  return parts.length >= 3 ? parts[parts.length - 2].trim() || null : null
}

// "NakedMD Med Spa Houston" in area Houston -> "NakedMD Med Spa"; the renderer adds "(Houston)".
export function rivalName(title: string, area: string | null): string {
  if (!area) return title
  const tail = new RegExp(`\\s*[-|,\\u00a6\\u2013]?\\s*${area.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i')
  return title.replace(tail, '').trim() || title
}

// First word of the company name ("Glow MedSpa" -> "Glow"); two words after "Dr"/"The".
export function companyShort(name: string): string {
  const w = name.trim().split(/\s+/)
  return w.length > 1 && /^(dr\.?|drs\.?|the)$/i.test(w[0]) ? `${w[0]} ${w[1]}` : w[0]
}

// The full company name, never its first word: "Aesthetic Surgery Institute" must not read as "Aesthetic".
// With several locations the place is added so the rows can be told apart, unless the name already says it.
export function profileLabel(companyName: string, locationLabel: string, locationCount: number): string {
  const name = companyName.trim()
  const place = locationLabel.trim()
  if (locationCount <= 1 || !place || name.toLowerCase().includes(place.toLowerCase())) return name
  return `${name} ${place}`
}

async function profileFor(ctx: CollectContext, loc: ResolvedLocation, opts: ProfilesOptions): Promise<BusinessProfile> {
  const known = opts.profiles?.get(loc.cid)
  if (known) return known
  const r = await ctx.session.callStructured('get_business_profile', { cid: loc.cid })
  if (r.structured === undefined) throw new Error('the tool returned no structuredContent')
  const p = parseBusinessProfile(r.structured, stamp(ctx, 'get_business_profile', loc.cid))
  if (!p) throw new Error('no Google Business Profile matched this cid')
  return p
}

async function doorRowsFor(ctx: CollectContext, loc: ResolvedLocation, keyword: string, opts: ProfilesOptions): Promise<DoorRows> {
  const known = opts.doorRows?.find(d => d.locationId === loc.id && d.keyword.toLowerCase() === keyword.toLowerCase())
  if (known) return known
  const r = await ctx.session.callStructured('get_local_serp_results', { keyword, near: { latitude: loc.latitude, longitude: loc.longitude }, depth: 20 })
  return { locationId: loc.id, keyword, rows: parseDoorRows(r.structured), source: stamp(ctx, 'get_local_serp_results', keyword) }
}

async function rivalFor(ctx: CollectContext, loc: ResolvedLocation, opts: ProfilesOptions): Promise<Profile['rival']> {
  const keyword = opts.rivalKeyword ?? ctx.treatments.find(t => t.perDoor)?.keyword
  if (!keyword) { opts.warn?.(`${loc.id}: no door search keyword, rival left out`); return null }
  const got = await attempt(() => doorRowsFor(ctx, loc, keyword, opts))
  if (!got.ok) { opts.warn?.(`${loc.id}: door search failed (${got.error}), rival left out`); return null }
  const own = { cids: new Set(ctx.locations.map(l => l.cid)), host: host(ctx.company.domain), names: [ctx.company.name, ...ctx.locations.map(l => l.profileTitle)] }
  const row = pickRival(got.value.rows, own)
  if (!row || row.reviews === null || row.rating === null) { opts.warn?.(`${loc.id}: no rival with reviews in "${keyword}" results`); return null }
  const area = cityOf(row.address)
  return { name: rivalName(row.title, area), area, reviews: row.reviews, rating: row.rating, source: got.value.source }
}

function rowFor(ctx: CollectContext, loc: ResolvedLocation, p: BusinessProfile, rival: Profile['rival']): Profile {
  if (p.rating === null && p.reviews > 0) throw new Error('the profile has reviews but no rating')
  return {
    locationId: loc.id, label: profileLabel(ctx.company.name, loc.label, ctx.locations.length), reviews: p.reviews,
    // No reviews means no rating; the contract has no null, so 0 stands for "none yet".
    rating: p.rating ?? 0, oneStar: p.oneStar, claimed: p.claimed, categories: p.categories, phone: p.phone, rival, source: p.source,
    hasHours: p.hasHours, websiteUrl: p.websiteUrl,
  }
}

// A row whose one-star count is unknown cannot be the one with the most; it is left out of that pick and still counts in the total.
export function summarize(rows: Profile[]): { totalReviews: number; mostOneStar: { locationId: string; pct: number } | null } {
  const known = rows.flatMap(r => (r.oneStar === null ? [] : [{ ...r, oneStar: r.oneStar }]))
  const worst = known.sort((a, b) => b.oneStar - a.oneStar)[0]
  const pct = worst && worst.reviews > 0 ? Math.round((worst.oneStar / worst.reviews) * 1000) / 10 : 0
  return {
    totalReviews: rows.reduce((a, r) => a + r.reviews, 0),
    mostOneStar: worst && worst.oneStar > 0 ? { locationId: worst.locationId, pct } : null,
  }
}

export async function collectProfiles(ctx: CollectContext, opts: ProfilesOptions = {}): Promise<ProfilesSection> {
  const rows: Profile[] = []
  let firstReason = ''
  for (const loc of ctx.locations) {
    const got = await attempt(async () => rowFor(ctx, loc, await profileFor(ctx, loc, opts), await rivalFor(ctx, loc, opts)))
    if (got.ok) rows.push(got.value)
    else { firstReason ||= got.error; opts.warn?.(`${loc.id}: profile left out (${got.error})`) }
  }
  if (!rows.length) return { status: 'unavailable', reason: ctx.locations.length ? `no Google Business Profile could be read for any location${firstReason ? ` (${firstReason})` : ''}` : 'no location has a Google Business Profile' }
  const parsed = Profiles.safeParse({ status: 'ok', rows, ...summarize(rows) })
  return parsed.success ? parsed.data : { status: 'unavailable', reason: `profile data failed validation: ${parsed.error.issues[0]?.message ?? 'unknown'}` }
}
