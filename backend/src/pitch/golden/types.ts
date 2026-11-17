import { z } from 'zod'
import { Tier } from '../types'

// Shared shapes for the golden runner: the grade vocabulary of
// research/pitch-pipeline/sample-report.md and the normalised output every
// stage has to produce so one grader can score all of them.

export const FIELDS = ['name', 'phone', 'address', 'hours', 'services', 'reviews', 'areas', 'photos'] as const
export type Field = (typeof FIELDS)[number]

// C correct, P partial, W wrong, M missing in extraction (it is on the site),
// N not on the site and none produced.
export const Grade = z.enum(['C', 'P', 'W', 'M', 'N'])
export type Grade = z.infer<typeof Grade>

export const GradesSchema = z.object({
  name: Grade, phone: Grade, address: Grade, hours: Grade, services: Grade, reviews: Grade, areas: Grade, photos: Grade,
}).strict()
export type Grades = z.infer<typeof GradesSchema>

// Column titles as printed in the report table.
export const FIELD_LABEL: Record<Field, string> = {
  name: 'Name', phone: 'Phone', address: 'Address', hours: 'Hours', services: 'Services', reviews: 'Reviews', areas: 'Cities', photos: 'Photos',
}

export interface StageOutput {
  name: string | null
  phones: string[]
  address: string | null
  hours: string[]
  services: string[]
  reviews: Array<{ author: string; text: string }>
  areas: string[]
  photos: Array<{ url: string; width: number | null; height: number | null }>
}

// expected.json is hand-written, so only its envelope is strict. The truth
// block is read tolerantly by readTruth().
export const ExpectedSchema = z.object({
  tier: Tier,
  tierReason: z.string(),
  grades: GradesSchema,
  truth: z.record(z.unknown()),
}).passthrough()
export type Expected = z.infer<typeof ExpectedSchema>

export interface Truth {
  name: string | null
  phones: string[]
  address: string | null
  hours: string[]
  services: string[]
  reviews: Array<{ author: string; text: string }>
  reviewCount: number
  areas: string[]
  // null means the file only says "own photos exist" without listing them.
  photos: string[] | null
  hasPhotos: boolean
}

export interface Fixture {
  host: string
  label: string
  site: string
  pages: Array<{ url: string; file: string; status: number | null }>
  dir: string
  expected: Expected
}

// What one stage produced for one host, graded.
export const HostResult = z.object({
  label: z.string(),
  grades: GradesSchema,
  reportGrades: GradesSchema,
  values: z.record(z.unknown()),
}).strict()
export type HostResult = z.infer<typeof HostResult>

export const LastRun = z.object({
  ranAt: z.string(),
  stages: z.record(z.record(HostResult)),
}).strict()
export type LastRun = z.infer<typeof LastRun>

export const Baseline = z.object({
  stages: z.record(z.record(GradesSchema)),
}).strict()
export type Baseline = z.infer<typeof Baseline>
