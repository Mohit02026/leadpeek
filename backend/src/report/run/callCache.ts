import type { OpenSeoResult } from '../../services/openseo'
import { overviewWorthKeeping } from '../collect/backlinks'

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

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null)
const rows = (v: unknown): Obj[] | null => (Array.isArray(v) ? v.map(x => obj(x) ?? {}) : null)

// A kept answer is served again for days, so only a complete, usable one is kept: an empty, unfinished or partly failed answer
// is bought again on the next run, because asking again may give a better one (a retry that returned the same empty answer for
// three days would be no retry). A grid with an errored point, an answer with no text and an overview the report cannot read are
// partly failed answers too. Unknown shapes are not kept.
export function worthKeeping(tool: string, result: OpenSeoResult): boolean {
  const s = obj(result.structured)
  if (!s) return false
  switch (tool) {
    case 'get_business_profile': return obj(s.profile) !== null
    case 'get_keyword_metrics': return (rows(s.keywords)?.length ?? 0) > 0
    case 'get_serp_results': { const r = rows(s.results); return !!r && r.length > 0 && r.every(x => x.ok !== false) }
    case 'get_local_rank_grid': return s.status !== 'processing' && Array.isArray(s.grid) && s.grid.length === 25 && s.grid.every(p => obj(p)?.error !== true)
    case 'explore_prompt': { const r = rows(s.results); return !!r && r.length > 0 && r.every(x => x.status === 'success' && typeof x.text === 'string' && x.text.trim() !== '') }
    case 'get_local_serp_results': return s.error === undefined && s.ok !== false && Object.keys(s).length > 0
    case 'get_backlinks_overview': return overviewWorthKeeping(s)
    default: return false
  }
}

export const CACHE_WAIT_MS = 4000

// A cache is a convenience, never a dependency. A read or write that fails or takes longer than CACHE_WAIT_MS counts as a miss, and
// the first such failure switches the cache off for the rest of the run (a stuck database would otherwise cost the wait on every call).
// Applied per run, around whatever store the run was given.
export function guarded(cache: CallCache, waitMs: number = CACHE_WAIT_MS): CallCache {
  let down = false
  const limit = <T>(work: Promise<T>, onFail: T): Promise<T> => {
    let timer: NodeJS.Timeout | undefined
    const late = new Promise<T>(resolve => { timer = setTimeout(() => { down = true; resolve(onFail) }, waitMs) })
    return Promise.race([work.catch((): T => { down = true; return onFail }), late]).finally(() => clearTimeout(timer))
  }
  return {
    get: key => (down ? Promise.resolve(null) : limit(cache.get(key), null)),
    put: (key, tool, result) => (down ? Promise.resolve() : limit(cache.put(key, tool, result), undefined)),
  }
}

// A kept answer is used only if it still passes the rules it was kept under and carries a real date.
export const usable = (tool: string, hit: CachedCall): boolean => worthKeeping(tool, hit.result) && !Number.isNaN(Date.parse(hit.cachedAt))

export const DEFAULT_TTL_HOURS = 72

// CALL_CACHE=off switches the cache off (every call is live); CALL_CACHE_TTL_HOURS changes how old a stored answer may be.
export function cacheEnabled(): boolean { return process.env.CALL_CACHE !== 'off' }

export function cacheTtlHours(): number {
  const n = Number(process.env.CALL_CACHE_TTL_HOURS)
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_TTL_HOURS
}
