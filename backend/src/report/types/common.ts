import { z } from 'zod'

// Shared building blocks for the 13-page report contract (ReportData).
// Provenance rule: every measured datum is read by one tool call, so the
// object that holds it carries `source` (see `measured`). A bare measured
// scalar uses `sourced`, the same idea as Sourced<T> in pitch/types.ts.

export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/, 'ISO date or datetime')

export const Provenance = z.object({
  tool: z.string().min(1),
  query: z.string().min(1).optional(),
  at: IsoDate,
}).strict()
export type Provenance = z.infer<typeof Provenance>

export interface Sourced<T> { value: T; source: Provenance }

export const sourced = <S extends z.ZodTypeAny>(value: S) =>
  z.object({ value, source: Provenance }).strict()

// An object whose fields were all read by one tool call.
export const measured = <S extends z.ZodRawShape>(shape: S) =>
  z.object({ ...shape, source: Provenance }).strict()

// A section that can fail. The renderer prints `reason` as one honest line and never a number.
export const Unavailable = z.object({ status: z.literal('unavailable'), reason: z.string().min(1) }).strict()
export type Unavailable = z.infer<typeof Unavailable>

export const section = <S extends z.ZodRawShape>(shape: S) =>
  z.discriminatedUnion('status', [z.object({ status: z.literal('ok'), ...shape }).strict(), Unavailable])

export type Ok<T extends { status: string }> = Extract<T, { status: 'ok' }>
export const isOk = <T extends { status: string }>(s: T): s is Ok<T> => s.status === 'ok'

export const Slug = z.string().regex(/^[a-z0-9-]+$/)
export const LocationId = Slug
export const Count = z.number().int().nonnegative()
// A rank on a results page or grid point. null always means "not in the results returned".
export const Position = z.number().int().min(1).max(200)
export const Rating = z.number().min(0).max(5)

// A narrative text slot. The max is part of the schema so code can read and enforce it.
export const text = (max: number) => z.string().min(1).max(max)
