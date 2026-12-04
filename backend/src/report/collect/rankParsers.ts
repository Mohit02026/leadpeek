import { z } from 'zod'
import { isMissingName } from './placeholderName'

// Readers of the two answer shapes the standing and profile collectors use (get_local_serp_results and get_serp_results).
// rankings.ts re-exports them. A row or entry of the wrong shape is skipped and counted: the run keeps a successful answer,
// so asking again would return the same bad row.

// ---------- door rows (reused by R1.1 and R1.4) ----------

const DoorRowRaw = z.object({
  rank_group: z.number().int().positive().nullish(),
  rank_absolute: z.number().int().positive().nullish(),
  title: z.string(),
  cid: z.string().nullish(),
  domain: z.string().nullish(),
  phone: z.string().nullish(),
  address: z.string().nullish(),
  category: z.string().nullish(),
  additional_categories: z.array(z.string()).nullish(),
  is_claimed: z.boolean().nullish(),
  latitude: z.number().nullish(),
  longitude: z.number().nullish(),
  rating: z.object({ value: z.number().nullish(), votes_count: z.number().nullish() }).nullish(),
  rating_distribution: z.record(z.number()).nullish(),
})
const DoorReply = z.object({ results: z.array(z.unknown()) })

export interface DoorRow {
  rank: number
  title: string
  cid: string | null
  rating: number | null
  reviews: number | null
  ratingDistribution: Record<string, number> | null
  phone: string | null
  address: string | null
  domain: string | null
  category: string | null
  additionalCategories: string[]
  isClaimed: boolean | null
  latitude: number | null
  longitude: number | null
}

type DoorRaw = z.infer<typeof DoorRowRaw>
const toDoorRow = (r: DoorRaw, i: number): DoorRow => ({
  rank: r.rank_group ?? r.rank_absolute ?? i + 1,
  title: r.title,
  cid: r.cid ?? null,
  rating: r.rating?.value ?? null,
  reviews: r.rating?.votes_count ?? null,
  ratingDistribution: r.rating_distribution ?? null,
  phone: r.phone ?? null,
  address: r.address ?? null,
  domain: r.domain ?? null,
  category: r.category ?? null,
  additionalCategories: r.additional_categories ?? [],
  isClaimed: r.is_claimed ?? null,
  latitude: r.latitude ?? null,
  longitude: r.longitude ?? null,
})

export interface DoorParse { rows: DoorRow[]; unreadable: number }

// structuredContent of get_local_serp_results to rows. A row of the wrong shape is skipped and counted, so one odd row does
// not cost the whole answer (the run keeps a successful answer, so asking again would return the same rows). Throws on a
// shape with no results list, or when no row at all could be read.
export function parseDoorReply(structured: unknown): DoorParse {
  const rows: DoorRow[] = []
  let unreadable = 0
  DoorReply.parse(structured).results.forEach((raw, i) => {
    const row = DoorRowRaw.safeParse(raw)
    if (row.success && !isMissingName(row.data.title)) rows.push(toDoorRow(row.data, i))
    else unreadable++
  })
  if (!rows.length && unreadable) throw new Error('no row of the answer had the expected shape')
  return { rows, unreadable }
}

export const parseDoorRows = (structured: unknown): DoorRow[] => parseDoorReply(structured).rows

// null = the clinic is not among the rows the search returned.
export const doorPosition = (rows: DoorRow[], cid: string): number | null =>
  rows.find(r => r.cid === cid)?.rank ?? null

const SerpItem = z.object({
  type: z.string().nullish(),
  organicRank: z.number().int().positive().nullish(),
  title: z.string().nullish(),
  domain: z.string().nullish(),
})
export type SerpItem = z.infer<typeof SerpItem>
const SerpEnvelope = z.object({ results: z.array(z.unknown()) })
const SerpHead = z.object({ keyword: z.string(), ok: z.boolean() }).passthrough()
const SerpOkBody = z.object({ items: z.array(z.unknown()) })
const SerpErrBody = z.object({ error: z.string() })

// dropped: results inside a read that had the wrong shape and were left out.
export interface SerpRead { keyword: string; items: SerpItem[] | null; error: string | null; dropped?: number }

const unreadableRead = (keyword: string): SerpRead => ({ keyword, items: null, error: 'this result could not be read' })

function readOf(raw: unknown): SerpRead {
  const head = SerpHead.safeParse(raw)
  if (!head.success) return unreadableRead('')
  const { keyword, ok } = head.data
  const body = ok ? SerpOkBody.safeParse(raw) : SerpErrBody.safeParse(raw)
  if (!body.success) return unreadableRead(keyword)
  if (!('items' in body.data)) return { keyword, items: null, error: body.data.error }
  const parsed = body.data.items.map(i => SerpItem.safeParse(i))
  const items = parsed.flatMap(p => (p.success ? [p.data] : []))
  return { keyword, items, error: null, ...(items.length < parsed.length ? { dropped: parsed.length - items.length } : {}) }
}

// One entry of the wrong shape is a failed read for that keyword only; the others in the batch are kept.
export function parseSerpReads(structured: unknown): SerpRead[] {
  return SerpEnvelope.parse(structured).results.map(readOf)
}
