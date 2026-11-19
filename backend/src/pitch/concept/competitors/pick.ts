import { z } from 'zod'

// Who the client competes with, taken from the SEO report's local search results (the businesses that rank around the
// client for the trade's main search). Booking platforms, directories and social pages are not competitors' sites.

export interface Rival { rank: number; name: string; domain: string; url: string; rating: number | null; reviews: number | null; category: string | null }

const NOT_A_SITE = /vagaro|glossgenius|\.as\.me|joinmoxie|myaestheticrecord|booksy|mindbody|square\.site|setmore|schedulicity|fresha|zenoti|acuity|facebook|instagram|yelp|google|linktr\.ee|tiktok|nextdoor|bbb\.org|yellowpages|mapquest/i

const Row = z.object({
  rank_group: z.number().optional(),
  rank_absolute: z.number().optional(),
  title: z.string().optional(),
  domain: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  category: z.string().nullable().optional(),
  rating: z.object({ value: z.number().nullable().optional(), votes_count: z.number().nullable().optional() }).nullable().optional(),
}).passthrough()

const Serp = z.object({ structured: z.object({ results: z.array(Row) }).passthrough() }).passthrough()

const bare = (d: string): string => d.toLowerCase().replace(/^www\./, '')

export function pickRivals(serp: unknown, clientDomain: string, n = 3): Rival[] {
  const parsed = Serp.safeParse(serp)
  if (!parsed.success) return []
  const seen = new Set<string>([bare(clientDomain)])
  const out: Rival[] = []
  for (const r of parsed.data.structured.results) {
    const url = r.url ?? ''
    const domain = bare(r.domain ?? (url ? new URL(url).hostname : ''))
    if (!url || !domain || seen.has(domain) || NOT_A_SITE.test(domain)) continue
    seen.add(domain)
    out.push({ rank: r.rank_group ?? r.rank_absolute ?? out.length + 1, name: r.title ?? domain, domain, url, rating: r.rating?.value ?? null, reviews: r.rating?.votes_count ?? null, category: r.category ?? null })
    if (out.length === n) break
  }
  return out
}
