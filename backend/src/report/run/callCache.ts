import type { OpenSeoResult } from '../../services/openseo'

// A store of OpenSEO responses kept between runs, so a repeat call for the same data is not bought again.
// The run session asks it before a live call and writes to it after a successful one. A store never throws:
// a failure inside it is a miss (get) or a no-op (put), so the cache can never fail a report.

export interface CachedCall { result: OpenSeoResult; cachedAt: string }

export interface CallCache {
  get(key: string): Promise<CachedCall | null>
  put(key: string, tool: string, result: OpenSeoResult): Promise<void>
}

// Tools whose answer is data about the outside world and is safe to reuse for a few days. Status polls, project
// and audit lists and every paid or state-changing tool are left out: they must see the live state. The free reads
// (location names, audit pages and issues) are left out too: they cost nothing and the audit stage traces them to real calls.
export const CACHEABLE_TOOLS: ReadonlySet<string> = new Set([
  'get_business_profile', 'get_keyword_metrics', 'get_local_serp_results', 'get_local_rank_grid', 'explore_prompt', 'get_serp_results', 'get_backlinks_overview',
])

export const DEFAULT_TTL_HOURS = 72

// CALL_CACHE=off switches the cache off (every call is live); CALL_CACHE_TTL_HOURS changes how old a stored answer may be.
export function cacheEnabled(): boolean { return process.env.CALL_CACHE !== 'off' }

export function cacheTtlHours(): number {
  const n = Number(process.env.CALL_CACHE_TTL_HOURS)
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_TTL_HOURS
}
