import { createHash } from 'node:crypto'
import { z } from 'zod'
import pool from '../db/client'
import { NOT_A_SITE_MESSAGE, normalizeUrl, notBusinessSite } from '../lib/publicUrl'
import { placeOf, stateName } from '../lib/usStates'
import { parseRunConfig } from '../report/run/config'
import type { LocationConfig, RunConfig } from '../report/run/config'
import { cidFromLink, nameFromLink } from '../report/collect/locations'
import { planRun } from '../report/run/estimate'
import type { CallPlan } from '../report/run/estimate'
import { stableStringify } from '../report/run/runStore'
import { readCities } from './seoCities'
import { ensureInputColumns } from './seoRunStore'
import type { CityReading } from './seoCities'
import { googleCityOf } from '../lib/googleSuggest'

const NOT_IN_LIST = "That place is not in Google's list: pick the city from the suggestions"

// Turns what the admin typed (and, optionally, a lead) into a RunConfig, and decides the
// call cap. The cap is chosen on the server: a client may ask for a lower one, never above
// serverMaxCalls, and the one shown in the estimate is the one the run gets.

export const HARD_MAX_CALLS = 150
const DEFAULT_SERVER_MAX = 90
const MIN_CAP = 30

export class RequestError extends Error {
  // extra: machine-readable fields the form acts on (a code, and which locations it is about); never secrets.
  constructor(message: string, readonly status: 400 | 404 | 409 | 410 = 400, readonly extra: { code: string; locations: number[] } | null = null) { super(message) }
}

// A pasted link that names no Google profile (a search page, a short link, plain text) can never find one. The estimate stops on it
// and says so; the form offers to try without it, which sends the location with no link.
export function unreadableProfileLinks(locations: ReadonlyArray<{ profileUrl?: string }> | undefined): number[] {
  const readable = (link: string): boolean => /^https?:\/\//i.test(link) && z.string().url().safeParse(link).success && !!(cidFromLink(link) || nameFromLink(link))
  return (locations ?? []).flatMap((l, i) => (l.profileUrl && !readable(l.profileUrl) ? [i] : []))
}

function refuseUnreadableLinks(locations: EstimateRequest['locations']): void {
  const bad = unreadableProfileLinks(locations)
  if (!bad.length) return
  const where = (locations?.length ?? 0) > 1 ? ` for ${bad.map(i => `location ${i + 1}`).join(' and ')}` : ''
  throw new RequestError(`The Google link entered${where} is not a Google Business Profile link, so the profile cannot be found from it. Paste the long link from the address bar of the business's Google Maps page, or try without it.`, 400, { code: 'bad-profile-link', locations: bad })
}

export function serverMaxCalls(): number {
  const fromEnv = Number.parseInt(process.env.SEO_REPORT_MAX_CALLS ?? '', 10)
  return Math.min(HARD_MAX_CALLS, Number.isInteger(fromEnv) && fromEnv >= 10 ? fromEnv : DEFAULT_SERVER_MAX)
}

export const defaultCap = (planned: number): number => Math.min(serverMaxCalls(), Math.max(MIN_CAP, Math.ceil(planned * 1.5)))

// Forms send '' for a blank field.
const opt = <T extends z.ZodTypeAny>(s: T) => z.preprocess(v => (typeof v === 'string' && v.trim() === '' ? undefined : v), s.optional())

const LocationInput = z.object({
  address: opt(z.string().trim().max(200)),
  phone: opt(z.string().trim().min(7).max(30)),
  city: opt(z.string().trim().max(80)),
  region: opt(z.string().trim().min(2).max(40)),
  // Not checked as a URL here: text that is not a link is an unreadable link, and the estimate says so instead of a generic error.
  profileUrl: opt(z.string().trim().max(500)),
  // The pick from the city box's suggestions; checked against Google's list in fromInput, never trusted as sent.
  google: opt(z.object({ name: z.string().trim().min(1).max(200), code: z.number().int().positive() }).strict()),
}).strict()

export const EstimateRequest = z.object({
  leadId: opt(z.string().uuid()),
  url: opt(z.string().trim().min(3).max(2048)),
  businessName: opt(z.string().trim().max(120)),
  businessType: opt(z.string().trim().min(2).max(80)),
  city: opt(z.string().trim().max(80)),
  locations: z.array(LocationInput).max(4).optional(),
  services: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  maxCalls: z.number().int().min(10).max(HARD_MAX_CALLS).optional(),
  fresh: z.boolean().optional(),
}).strict()
export type EstimateRequest = z.infer<typeof EstimateRequest>

export const StartRequest = z.object({ estimateId: z.string().uuid(), planHash: z.string().regex(/^[0-9a-f]{64}$/) }).strict()

interface LeadRow {
  id: string; business_name: string; website_url: string | null; address: string | null; city: string | null
  state: string | null; zip: string | null; phone: string | null; category: string | null; google_maps_url: string | null
}

async function loadLead(id: string): Promise<LeadRow> {
  const { rows } = await pool.query<LeadRow>(
    'SELECT id, business_name, website_url, address, city, state, zip, phone, category, google_maps_url FROM leads WHERE id=$1', [id])
  if (!rows[0]) throw new RequestError('Lead not found', 404)
  return rows[0]
}

const asUrl = (s: string | null): string | undefined => (s && z.string().url().safeParse(s).success ? s : undefined)

const clean = (o: LocationConfig): LocationConfig => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as LocationConfig

function leadLocation(l: LeadRow): LocationConfig {
  const place = [l.city, [l.state, l.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const address = l.address && l.city && !l.address.toLowerCase().includes(l.city.toLowerCase()) ? `${l.address}, ${place}` : l.address
  return clean({ address: address ?? undefined, phone: l.phone ?? undefined, city: l.city ?? undefined, region: l.state ? stateName(l.state) : undefined, profileUrl: asUrl(l.google_maps_url) })
}

// "Houston, TX" typed into the single city box.
const cityLocation = (raw: string): LocationConfig => clean(placeOf(raw))

// The same split for the locations list the form sends: a state typed in its own field wins over the city's tail. A pick from the
// suggestions is read from Google's row for it, so a forged name or code cannot name a place the list does not have.
function fromInput(l: z.infer<typeof LocationInput>): LocationConfig {
  if (!l.google) return clean({ ...l, ...placeOf(l.city, l.region) })
  const row = googleCityOf(l.google)
  if (!row) throw new RequestError(NOT_IN_LIST)
  return clean({ ...l, city: row.name, region: row.state, google: l.google })
}

function siteUrl(raw: string | null | undefined): string {
  const url = raw ? normalizeUrl(raw) : null
  if (!url) throw new RequestError('Enter a valid public website URL')
  if (notBusinessSite(url.hostname)) throw new RequestError(NOT_A_SITE_MESSAGE)
  return url.origin + url.pathname.replace(/\/$/, '')
}

function locationsOf(req: EstimateRequest, lead: LeadRow | null): LocationConfig[] {
  if (req.locations?.length) return req.locations.map(fromInput)
  if (req.city) return [cityLocation(req.city)]
  return lead ? [leadLocation(lead)] : []
}

export async function buildConfig(req: EstimateRequest): Promise<{ config: RunConfig; businessType: string; leadId: string | null }> {
  const lead = req.leadId ? await loadLead(req.leadId) : null
  const url = siteUrl(req.url ?? lead?.website_url)
  const name = req.businessName ?? lead?.business_name ?? new URL(url).hostname.replace(/^www\./, '').split('.')[0]
  // Blank stays '' here: the profile category is only known once the run has finished (see seoRunStore.finishRun).
  const businessType = req.businessType ?? lead?.category?.trim() ?? ''
  const raw = { company: { name, url }, locations: locationsOf(req, lead), ...(req.services?.length ? { services: req.services } : {}), ...(req.fresh ? { fresh: true } : {}) }
  try {
    return { config: parseRunConfig(raw), businessType, leadId: lead?.id ?? null }
  } catch {
    throw new RequestError('Check the locations: each phone and link must be valid')
  }
}

export function resolveCap(req: EstimateRequest, plan: CallPlan): number {
  const max = serverMaxCalls()
  if (req.maxCalls !== undefined && req.maxCalls > max) throw new RequestError(`The call cap cannot be higher than ${max}`)
  return req.maxCalls ?? defaultCap(plan.totalCalls)
}

export interface EstimateView {
  estimateId: string
  planHash: string
  expiresAt: string
  config: RunConfig
  businessType: string
  maxCalls: number
  serverMaxCalls: number
  plan: CallPlan
  // Additive: what each location's city text is read as. Informational only, never part of the plan hash.
  cityReadings: CityReading[]
}

export const ESTIMATE_TTL_MIN = 30

// What was typed for each location, in config order; a lead's own city is read as "City, Region".
function typedCities(req: EstimateRequest, locs: LocationConfig[]): string[] {
  if (req.locations?.length) return req.locations.map(l => l.city ?? '')
  if (req.city) return [req.city]
  return locs.map(l => [l.city, l.region].filter(Boolean).join(', '))
}

// The same reading the run makes (resolvePlace on the split city and region), so the popup never promises a market the run will not use.
export const cityReadingsOf = (req: EstimateRequest, config: RunConfig): CityReading[] => readCities(typedCities(req, config.locations), config.locations)

export const hashOf = (config: RunConfig, businessType: string, maxCalls: number, plan: CallPlan): string =>
  createHash('sha256').update(stableStringify({ config, businessType, maxCalls, plan })).digest('hex')

// A dry run: no OpenSEO call. The estimate is stored so a start can only name one the server made.
export async function createEstimate(user: string, req: EstimateRequest): Promise<EstimateView> {
  refuseUnreadableLinks(req.locations)
  const { config, businessType, leadId } = await buildConfig(req)
  const maxCalls = resolveCap(req, planRun(config, null))
  const plan = planRun(config, maxCalls)
  const planHash = hashOf(config, businessType, maxCalls, plan)
  // The form as sent (already validated above), kept so the run's record shows what the admin asked for.
  await ensureInputColumns()
  const { rows } = await pool.query<{ id: string; expires: Date }>(
    `INSERT INTO seo_run_estimates (created_by, lead_id, business_type, config, max_calls, plan, plan_hash, request)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $9) RETURNING id, now() + make_interval(mins => $8) AS expires`,
    [user, leadId, businessType, JSON.stringify(config), maxCalls, JSON.stringify(plan), planHash, ESTIMATE_TTL_MIN, JSON.stringify(req)])
  return { estimateId: rows[0].id, planHash, expiresAt: rows[0].expires.toISOString(), config, businessType, maxCalls, serverMaxCalls: serverMaxCalls(), plan, cityReadings: cityReadingsOf(req, config) }
}
