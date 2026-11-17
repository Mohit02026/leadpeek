import { z } from 'zod'
import { Count, IsoDate, LocationId, text } from './common'

// Page 13 footer and the per-page Source line come from here; page 1 counters too.

export const Location = z.object({
  id: LocationId,
  label: z.string().min(1),
  city: z.string().min(1),
  region: z.string().min(1).nullable(),
  address: z.string().min(1).nullable(),
  phone: z.string().min(1).nullable(),
  profileUrl: z.string().url().nullable(),
}).strict()
export type Location = z.infer<typeof Location>

// Only caveats that depend on this run (an off-view column, a keyword with no
// volume, an unconfirmed owner). Fixed wording such as "A snapshot; positions
// move daily" belongs to the renderer.
export const Caveat = z.object({ page: z.number().int().min(1).max(13), text: text(320) }).strict()

export const RunMeta = z.object({
  company: z.object({ name: z.string().min(1), domain: z.string().min(1), url: z.string().url() }).strict(),
  runDate: IsoDate,
  locations: z.array(Location).min(1).max(4),
  tools: z.array(z.string().min(1)).min(1),
  caveats: z.array(Caveat).max(30),
}).strict()
export type RunMeta = z.infer<typeof RunMeta>

// Page 1 counters. Derived by code from what the run did; checks.ts re-counts them.
export const Cover = z.object({
  searchesChecked: Count,
  mapGrids: Count,
  aiAssistants: Count,
  pagesChecked: Count,
}).strict()
export type Cover = z.infer<typeof Cover>

// Page 2 picks. The stat cards read tallies held in standing, aiCheck and volumes.
export const Summary = z.object({
  focusLocationId: LocationId,
  fixTodayFindingId: z.number().int().positive().nullable(),
}).strict()
export type Summary = z.infer<typeof Summary>
