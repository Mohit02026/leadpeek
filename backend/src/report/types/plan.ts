import { z } from 'zod'
import { LocationId, Slug } from './common'

// Findings, the page 10 plan (order, timing, citations) and the page 11 table.

export const FindingKind = z.enum([
  'duplicate-profile', 'closed-listing', 'different-business-name', 'lookalike-domain-links',
  'city-map-pack-missing', 'ai-not-naming', 'grid-rival-leads', 'profile-category-gap',
  'authority-wrong-city', 'site-wrong-phone', 'site-duplicate-pages', 'site-thin-location-page',
  'site-no-schema', 'site-test-pages', 'site-broken-booking', 'site-audit-issues',
  'profile-site-mismatch', 'profile-hours-missing',
])
export type FindingKind = z.infer<typeof FindingKind>

// A pointer into ReportData, e.g. "otherNames.items[0]". checks.ts resolves every one.
export const EvidenceRef = z.object({ path: z.string().min(1) }).strict()

// What plan steps and the "fix this today" card cite. Ids are 1-based and unique.
export const Finding = z.object({
  id: z.number().int().positive(),
  kind: FindingKind,
  severity: z.enum(['critical', 'warning', 'info']),
  locationId: LocationId.nullable(),
  evidence: z.array(EvidenceRef).min(1).max(8),
}).strict()
export type Finding = z.infer<typeof Finding>

// The step library is code (R2.2). `key` names the library entry; `when` is its timing.
// Word order here is the plan order. Title and detail are narrative slots keyed by `key`.
export const PlanStep = z.object({
  key: Slug,
  when: z.string().min(1).max(30),
  cites: z.array(z.number().int().positive()).min(1).max(8),
}).strict()
export type PlanStep = z.infer<typeof PlanStep>

export const Plan = z.object({ steps: z.array(PlanStep).max(7) }).strict()

// Page 11 row: today comes from the data (todayFrom lists the paths), target from a rule.
export const Measurement = z.object({
  key: Slug,
  label: z.string().min(1),
  today: z.string().min(1),
  target: z.string().min(1),
  rule: Slug,
  todayFrom: z.array(z.string().min(1)).min(1).max(8),
}).strict()
export type Measurement = z.infer<typeof Measurement>

export const Measurements = z.array(Measurement).max(10)
