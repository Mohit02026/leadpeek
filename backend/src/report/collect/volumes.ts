import { z } from 'zod'
import { stamp, type CollectContext } from './context'
import { Unavailable, Volumes, type Provenance } from '../types'
import { plainReason } from './reason'

// Page 7 (monthly searches per keyword) and the page 2/3 share-of-searches line.
// One get_keyword_metrics call for every location x treatment keyword. The tool returns
// no row for a phrase it has no estimate for; that keyword stays in the list with a null
// volume and is left out of the share, never filled with a guess.

type VolumesSection = z.infer<typeof Volumes>
const unavailable = (reason: string): Unavailable => ({ status: 'unavailable', reason })
const MAX_KEYWORD_CHARS = 80
const MAX_ROWS = 40
// A data limit, not a fault: the provider lists no monthly searches for phrases this small, which is common for a small city.
const NO_ROWS = 'no search volume data exists for these phrases in this market, which is common for a small city'

const MetricsReply = z.object({
  keywords: z.array(z.object({
    keyword: z.string().min(1),
    search_volume: z.number().int().nonnegative().nullable().optional(),
  })),
})

export interface VolumeQuery { locationId: string; query: string }

export interface VolumeOptions {
  // DataForSEO location code; the report is US-wide unless the caller says otherwise.
  locationCode?: number
  languageCode?: string
  // The exact (location, phrase) rows to list. The treatments plan hands over its pairs plus its
  // dropped phrases here. Default: every perCity treatment keyword in every location.
  queries?: VolumeQuery[]
  // Location the share line is about. Default: the location with the most measured searches.
  focusLocationId?: string | null
  // Volumes the treatments plan already measured (a null is a phrase the tool had no estimate for). Phrases listed
  // here are not asked again, so a second call that fails cannot take away numbers already in hand.
  known?: Array<{ query: string; volume: number | null }>
  // The treatments stage asked the tool and it had no row for any phrase. The same tool would answer a subset the same way, so nothing is bought again.
  answeredEmpty?: boolean
}

const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, ' ')

export function volumeQueries(ctx: CollectContext, given?: VolumeQuery[]): VolumeQuery[] {
  const wanted = given ?? ctx.locations.flatMap(l => ctx.treatments.filter(t => t.perCity).map(t => ({ locationId: l.id, query: `${t.keyword} ${l.city}` })))
  const seen = new Set<string>()
  // Two clinics in one city would otherwise count the same searches twice.
  const fresh = wanted.map(q => ({ locationId: q.locationId, query: norm(q.query) })).filter(q => q.query && !seen.has(q.query) && seen.add(q.query))
  return fresh.slice(0, MAX_ROWS)
}

// keyword (normalised) -> monthly searches. Zero rows back is a failed read, not "no demand".
export function parseKeywordMetrics(structured: unknown): Map<string, number | null> | Unavailable {
  const parsed = MetricsReply.safeParse(structured)
  if (!parsed.success) return unavailable('the keyword metrics came back in a shape we could not read')
  if (!parsed.data.keywords.length) return unavailable(NO_ROWS)
  return new Map(parsed.data.keywords.map(k => [norm(k.keyword), k.search_volume ?? null]))
}

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

export function pickFocus(rows: Array<{ locationId: string; volume: number | null }>, order: string[]): string | null {
  const totals = order.map(id => sum(rows.filter(r => r.locationId === id).map(r => r.volume ?? 0)))
  const best = Math.max(0, ...totals)
  return best > 0 ? (order[totals.indexOf(best)] ?? null) : null
}

export function buildVolumes(queries: VolumeQuery[], metrics: Map<string, number | null>, ctx: CollectContext, focusId?: string | null): VolumesSection | Unavailable {
  const tool = 'get_keyword_metrics'
  const rows = queries.map(q => ({
    locationId: q.locationId, query: q.query, volume: metrics.get(q.query) ?? null, source: stamp(ctx, tool, q.query) as Provenance,
  }))
  const focus = focusId ?? pickFocus(rows, ctx.locations.map(l => l.id))
  const total = sum(rows.map(r => r.volume ?? 0))
  const focusVolume = sum(rows.filter(r => r.locationId === focus).map(r => r.volume ?? 0))
  const share = focus && total > 0
    ? { focusLocationId: focus, focusVolume, measuredTotal: total, focusPct: Math.round((focusVolume / total) * 100) }
    : null
  const checked = Volumes.safeParse({ status: 'ok', rows, share })
  return checked.success ? checked.data : unavailable(`the volumes result failed the report schema: ${checked.error.issues[0]?.message ?? 'unknown'}`)
}

export async function collectVolumes(ctx: CollectContext, opts: VolumeOptions = {}): Promise<VolumesSection | Unavailable> {
  const queries = volumeQueries(ctx, opts.queries)
  if (!queries.length) return unavailable('no city treatment keywords to look up')
  if (opts.answeredEmpty) return unavailable(NO_ROWS)
  const known = new Map((opts.known ?? []).map(k => [norm(k.query), k.volume] as const))
  const missing = queries.map(q => q.query).filter(q => !known.has(q))
  const askable = missing.filter(k => k.length <= MAX_KEYWORD_CHARS)
  if (!missing.length) return buildVolumes(queries, known, ctx, opts.focusLocationId)
  if (!askable.length) return unavailable('every keyword is longer than the tool accepts')
  try {
    const res = await ctx.session.callStructured('get_keyword_metrics', {
      keywords: askable, locationCode: opts.locationCode ?? 2840, languageCode: opts.languageCode ?? 'en', includeMonthlyTrends: false,
    })
    const metrics = parseKeywordMetrics(res.structured)
    return 'status' in metrics ? metrics : buildVolumes(queries, new Map([...known, ...metrics]), ctx, opts.focusLocationId)
  } catch (e) {
    return unavailable(`the keyword metrics call failed: ${plainReason(e)}`)
  }
}
