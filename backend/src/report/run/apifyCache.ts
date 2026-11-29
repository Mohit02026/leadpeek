import { isKeepable } from '../collect/website/apify'
import type { ActorRunner } from '../collect/website/apify'
import { stableStringify } from './runStore'
import type { CallCache } from './callCache'
import type { MapsRunner } from './mapsLookup'
import type { RunSession } from './session'

// The paid Apify reads (a website crawl, a Google Maps search) go through the same call cache as the OpenSEO calls,
// so a repeat read of the same page or search is not bought again. Only a complete, wall-free run is kept. A kept run reports
// no cost: nothing was spent on it this time.

export type KeptHook = (tool: string, args: Record<string, unknown>, cachedAt: string) => void
export const keptHook = (s: RunSession): KeptHook => (tool, args, at) => s.recordKept(tool, args, at)

const SITE = 'apify_site_read'
const MAPS = 'apify_maps_search'

interface Stored { items: unknown[]; usd: number }
const isStored = (v: unknown): v is Stored => !!v && typeof v === 'object' && Array.isArray((v as Stored).items)

export function cachedActorRunner(run: ActorRunner, cache: CallCache | undefined, onKept?: KeptHook): ActorRunner {
  if (!cache) return run
  return async input => {
    const key = `${SITE}|${stableStringify(input)}`
    const hit = await cache.get(key).catch(() => null)
    // A bot wall stored by an earlier version is not served: it would repeat the wall for days.
    if (hit && isStored(hit.result.structured) && isKeepable({ ok: true, items: hit.result.structured.items, usd: 0 })) {
      onKept?.(SITE, { startUrls: input.startUrls }, hit.cachedAt)
      return { ok: true, items: hit.result.structured.items, usd: 0 }
    }
    const r = await run(input)
    // Only a read that ran to the end and found real pages is kept: a wall, a 429 or a cut-short run is bought again next time.
    if (isKeepable(r) && r.ok) cache.put(key, SITE, { text: '', structured: { items: r.items, usd: r.usd } }).catch(() => undefined)
    return r
  }
}

export function cachedMapsRunner(run: MapsRunner, cache: CallCache | undefined, onKept?: KeptHook): MapsRunner {
  if (!cache) return run
  return async query => {
    const key = `${MAPS}|${query}`
    const hit = await cache.get(key).catch(() => null)
    if (hit && isStored(hit.result.structured)) {
      onKept?.(MAPS, { query }, hit.cachedAt)
      return { ok: true, items: hit.result.structured.items }
    }
    const r = await run(query)
    if (r.ok && r.items.length > 0) cache.put(key, MAPS, { text: '', structured: { items: r.items, usd: 0 } }).catch(() => undefined)
    return r
  }
}
