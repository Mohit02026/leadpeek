import type { OpenSeoResult } from '../../services/openseo'
import { isFailure, overviewWorthKeeping, parseBacklinks } from '../collect/backlinks'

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
    case 'get_backlinks_overview': return overviewWorthKeeping(s) || isAllZeroOverview(s)
    default: return false
  }
}

// A brand-new site really has no backlinks, and the provider answers with a readable overview of zeros and an empty list. Only that exact
// shape counts: a rank that cannot be read, zeros that come with a list of domains, or domains counted without a list are failures.
function isAllZeroOverview(structured: unknown): boolean {
  const p = parseBacklinks(structured)
  return !isFailure(p) && p.domainsRead && p.domains.length === 0 && p.droppedRows === 0 && p.referringDomains === 0 && p.totalLinks === 0 && p.authorityScore === 0
}

// An all-zero overview is kept for one hour only: the site may get its first links, and a blank from the provider should not stand for days.
export const SHORT_TTL_HOURS = 1
const shortLived = (tool: string, result: OpenSeoResult): boolean => tool === 'get_backlinks_overview' && isAllZeroOverview(obj(result.structured))

export const CACHE_WAIT_MS = 4000

// A cache is a convenience, never a dependency. A read or write that fails or takes longer than CACHE_WAIT_MS counts as a miss, and
// the first such failure switches the cache off for the rest of the run (a stuck database would otherwise cost the wait on every call).
// Applied per run, around whatever store the run was given.
// `onFailure` hears about each failed or timed-out call once (the run session counts the failed writes).
export function guarded(cache: CallCache, waitMs: number = CACHE_WAIT_MS, onFailure?: (op: 'get' | 'put') => void): CallCache {
  let down = false
  const limit = <T>(work: Promise<T>, onFail: T, op: 'get' | 'put'): Promise<T> => {
    let timer: NodeJS.Timeout | undefined
    let told = false
    const fail = (): void => { down = true; if (!told) { told = true; onFailure?.(op) } }
    const late = new Promise<T>(resolve => { timer = setTimeout(() => { fail(); resolve(onFail) }, waitMs) })
    return Promise.race([work.catch((): T => { fail(); return onFail }), late]).finally(() => clearTimeout(timer))
  }
  return {
    get: key => (down ? Promise.resolve(null) : limit(cache.get(key), null, 'get')),
    put: (key, tool, result) => (down ? Promise.resolve() : limit(cache.put(key, tool, result), undefined, 'put')),
  }
}

function isCachedCall(hit: unknown): hit is CachedCall {
  const h = obj(hit)
  return h !== null && obj(h.result) !== null && typeof h.cachedAt === 'string'
}

// A kept answer is used only if it still passes the rules it was kept under, carries a real date, and is not older than its own life.
// The store enforces the one global life (CALL_CACHE_TTL_HOURS); a short-lived answer is cut off here, so no store needs a per-entry TTL.
// The store may hand back null or a row that is not a call; that is a miss, so the gate checks the shape before it reads any field.
export function usable(tool: string, hit: unknown): boolean {
  if (!isCachedCall(hit)) return false
  const at = Date.parse(hit.cachedAt)
  if (Number.isNaN(at) || !worthKeeping(tool, hit.result)) return false
  return !shortLived(tool, hit.result) || Date.now() - at < SHORT_TTL_HOURS * 3_600_000
}

// "Fetch fresh": while `on` is set the store is not read, so every call is bought again; the new answers are still written and replace
// the old ones. The flag is shared and can be switched on mid-run (the review panel), which is why it is an object and not a boolean.
export interface Freshness { on: boolean }

export function freshable(cache: CallCache, fresh: Freshness): CallCache {
  return { get: key => (fresh.on ? Promise.resolve(null) : cache.get(key)), put: (key, tool, result) => cache.put(key, tool, result) }
}

export const DEFAULT_TTL_HOURS = 72

// CALL_CACHE=off switches the cache off (every call is live); CALL_CACHE_TTL_HOURS changes how old a stored answer may be.
export function cacheEnabled(): boolean { return process.env.CALL_CACHE !== 'off' }

export function cacheTtlHours(): number {
  const n = Number(process.env.CALL_CACHE_TTL_HOURS)
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_TTL_HOURS
}
