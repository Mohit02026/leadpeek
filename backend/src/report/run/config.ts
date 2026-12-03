import { z } from 'zod'
import { AUDIT_MAX_AGE_DAYS } from '../collect/siteAudit'
import { NOT_A_SITE_MESSAGE, notBusinessSite } from '../../lib/publicUrl'

// Input of one report run (card R3.2). Zod at the boundary: the CLI reads a JSON file, a
// later UI sends the same object. Unknown keys are rejected so a typo cannot silently
// change what a run spends.

const Phone = z.string().min(7).max(30)

export const LocationConfig = z.object({
  // Google profile name as shown on Maps. Without one, the company name (plus the city) is searched.
  name: z.string().min(1).optional(),
  profileUrl: z.string().url().optional(),
  address: z.string().min(1).optional(),
  phone: Phone.optional(),
  // Needed only when no profile can be found, so city searches still work.
  city: z.string().min(1).optional(),
  region: z.string().min(1).optional(),
  // A place picked from Google's own location list (its name and code as the list writes them): searched as is, with no lookup.
  // The estimate checks the pair against the list; a config without it reads exactly as before.
  google: z.object({ name: z.string().min(1).max(200), code: z.number().int().positive() }).strict().optional(),
}).strict()
export type LocationConfig = z.infer<typeof LocationConfig>

export const RunConfig = z.object({
  company: z.object({ name: z.string().min(1), url: z.string().url().refine(u => !notBusinessSite(new URL(u).hostname), { message: NOT_A_SITE_MESSAGE }) }).strict(),
  // 0 to 4. None means a single-location company resolved from the company name.
  locations: z.array(LocationConfig).max(4).default([]),
  // Service names to search. Default: Google profile categories plus service pages named in the site's sitemap (see services.ts).
  services: z.array(z.string().min(1).max(60)).max(30).optional(),
  // Replaces the derived list, with no search-volume check. Max 8.
  treatmentsOverride: z.array(z.string().min(1).max(60)).max(8).optional(),
  // Set by the review step (reviewStep.ts) from the user's answer. searchAs: the business type the searches start from in place of
  // Google's primary category (its extra categories are then not read as services). reviewed: the check was answered, so a run that
  // uses this config is not asked again.
  searchAs: z.string().trim().min(2).max(80).optional(),
  reviewed: z.boolean().optional(),
  // Skips the search-terms question (termsStep.ts) for a caller that has already had the terms confirmed; the run is not asked again.
  termsConfirmed: z.boolean().optional(),
  // true: stored answers from earlier runs are not used; every call is bought again and its answer replaces the stored one.
  fresh: z.boolean().optional(),
  // Name of the rival to show on page 6 instead of the largest in the door search. Reserved: not read yet.
  competitorOverride: z.string().min(1).optional(),
  // An OpenSEO site audit of this site (5 pages or more, completed) at most this many days old is read as is
  // instead of paying for a new one.
  reuseAuditDays: z.number().int().min(0).max(60).default(AUDIT_MAX_AGE_DAYS),
  // Whether a run may start a new (paid) audit when none can be reused. Default: yes in a live run; a dry run
  // (the plan, no calls) never starts anything. false: read an existing audit or report the audit as unavailable.
  allowNewAudit: z.boolean().optional(),
  // false (default): a run with no Google Business Profile for any location fails early. true: the report is made with city-only sections.
  allowNoProfile: z.boolean().default(false),
}).strict()
export type RunConfig = z.infer<typeof RunConfig>

export function parseRunConfig(raw: unknown): RunConfig {
  const parsed = RunConfig.safeParse(raw)
  if (!parsed.success) throw new Error(`run config is invalid: ${parsed.error.issues.map(i => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`)
  return parsed.data
}

// A run with a transport is live; one that only replays saved responses (or the dry-run plan) cannot start an audit.
export const allowsNewAudit = (config: RunConfig, live: boolean): boolean => live && (config.allowNewAudit ?? true)

export const companyHost = (url: string): string => new URL(url).hostname.toLowerCase().replace(/^www\./, '')

export const slugOf = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

// Folder name of a run: <company slug>-<date>.
export const runFolderName = (config: RunConfig, date: string): string => `${slugOf(config.company.name)}-${date}`
