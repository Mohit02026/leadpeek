import type { RunConfig } from './config'
import { needsWebsiteLookup } from './mapsLookup'

// The call plan and credit estimate of a run, computed from the config alone, before any
// spend. Unit prices are the ones stated in the tool descriptions (raw/_tools.json):
// web SERP about 5 credits per keyword at depth 20 and about 2.5 more per extra 10 of
// depth; backlinks overview about 50. Every other priced tool states only "charges
// credits", so its price is 'not stated' and left out of the total. The figures are an
// estimate: OpenSEO reports no usage, so the real spend cannot be read back.

export const SERP_PER_KEYWORD_D20 = 5
export const SERP_EXTRA_PER_10 = 2.5
export const BACKLINKS_OVERVIEW = 50
const MAX_PAIRS = 8
const READS: Array<{ label: string; depth: number }> = [{ label: 'desktop, top 20', depth: 20 }, { label: 'mobile, top 20', depth: 20 }, { label: 'desktop, top 30', depth: 30 }]

export interface PlanStep {
  stage: string
  tool: string
  // Planned number of calls (retries not included).
  calls: number
  // Credits for the whole step when the tool states a price, else null ('not stated').
  credits: number | null
  note: string
}

export interface CallPlan {
  steps: PlanStep[]
  locations: number
  doorPairs: number
  totalCalls: number
  creditsStated: number
  notStated: string[]
  maxCalls: number | null
  warnings: string[]
}

const serpCredits = (keywords: number, depth: number): number => keywords * (SERP_PER_KEYWORD_D20 + SERP_EXTRA_PER_10 * Math.max(0, (depth - 20) / 10))
const chunks = (n: number): number => Math.ceil(n / 10)

function pairCount(c: RunConfig, locations: number): number {
  if (c.treatmentsOverride?.length) return Math.min(MAX_PAIRS * locations, c.treatmentsOverride.length * locations)
  return MAX_PAIRS
}

const step = (stage: string, tool: string, calls: number, credits: number | null, note: string): PlanStep => ({ stage, tool, calls, credits, note })

function citySteps(pairs: number): PlanStep[] {
  return READS.map(r => step('standing', 'get_serp_results', chunks(pairs), serpCredits(pairs, r.depth), `city searches, ${r.label}, ${pairs} keywords`))
}

function otherNameSteps(locations: number): PlanStep[] {
  // One phone, one suite and one brand-name search per location.
  const queries = locations * 3
  return [
    step('otherNames', 'get_serp_results', chunks(queries), serpCredits(queries, 20), `phone, address and brand-name searches, ${queries} keywords`),
    step('otherNames', 'get_business_profile', 2, null, 'at most 2 lookups of a similar-looking name'),
  ]
}

// What a live run would do about the OpenSEO site audit. A dry run makes no call, so it cannot know:
// 'unknown' lists both the free reads and the paid run_site_audit. A caller that has called the free
// list_site_audits can pass 'reuse' (a recent usable audit exists) or 'run' (none does).
export type AuditForecast = 'reuse' | 'run' | 'unknown'
const POLLS_TYPICAL = 6

function auditSteps(config: RunConfig, forecast: AuditForecast): PlanStep[] {
  const days = config.reuseAuditDays
  const free = (tool: string, calls: number, note: string): PlanStep => step('siteAudit', tool, calls, 0, note)
  const list = free('list_site_audits', 1, `finds a completed audit of the site with 5 or more pages from the last ${days} days to reuse`)
  const reads = (n: number): PlanStep[] => [free('get_audit_status', n, 'free; reads the audit (and polls a new one)'), free('get_audit_pages', 1, 'free; pages and their HTTP status'), free('get_audit_issues', 1, 'free; issue counts')]
  if (forecast === 'reuse') return [list, ...reads(1), free('run_site_audit', 0, `not called: a usable audit from the last ${days} days exists`)]
  if (config.allowNewAudit === false) return [list, ...reads(1), free('run_site_audit', 0, 'not allowed by the config (allowNewAudit false): without a reusable audit the audit is reported as not available')]
  const when = forecast === 'run' ? 'no usable audit from the last' : 'only if no usable audit from the last'
  const paid = step('siteAudit', 'run_site_audit', 1, null, `PAID, ${when} ${days} days exists${forecast === 'unknown' ? ' (unknown until live: list_site_audits decides)' : ''}; 50 pages, no JavaScript, no Lighthouse`)
  return [list, ...reads(POLLS_TYPICAL), paid]
}

export function planRun(config: RunConfig, maxCalls: number | null, audit: AuditForecast = 'unknown'): CallPlan {
  const locations = Math.max(1, config.locations.length)
  const pairs = pairCount(config, locations)
  const steps: PlanStep[] = [
    step('setup', 'list_projects', 1, 0, 'find the OpenSEO project id'),
    ...(needsWebsiteLookup(config) ? [step('locations', 'google maps lookup (Apify)', 0, 0, 'Apify, not OpenSEO: about 0.0002 USD per search, at most 2 searches; finds the profile from the website, no OpenSEO call')] : []),
    step('locations', 'get_business_profile', locations, null, 'one Google profile per location'),
    step('locations', 'search_serp_locations', locations, 0, 'Google city names for the SERP calls'),
    ...(config.treatmentsOverride?.length ? [] : [step('treatments', 'get_keyword_metrics', 1, null, 'search volume of every candidate treatment in every city')]),
    step('standing', 'get_local_serp_results', pairs, null, `front-door map searches, ${pairs} location-and-search pairs`),
    ...citySteps(pairs),
    step('grids', 'get_local_rank_grid', locations + 1, null, `${locations} grids of 25 points plus one 25-point off-view test`),
    step('aiCheck', 'explore_prompt', 4, null, '2 questions asked of 4 assistants in 2 calls each: three with web search in the US, then Gemini alone (one retry for a model that fails)'),
    ...otherNameSteps(locations),
    step('backlinks', 'get_backlinks_overview', 1, BACKLINKS_OVERVIEW, 'scope subdomains, spam filtered'),
    step('volumes', 'get_keyword_metrics', 1, null, `monthly searches for the ${pairs} city searches`),
    step('profiles', 'get_business_profile', 0, null, 'reuses the location lookups and the door searches: no extra call'),
    ...auditSteps(config, audit),
    step('website', 'sitemap crawl', 0, 0, 'our own polite crawl and a browser: no OpenSEO call'),
  ]
  return summarise(steps, locations, pairs, maxCalls)
}

function summarise(steps: PlanStep[], locations: number, doorPairs: number, maxCalls: number | null): CallPlan {
  const totalCalls = steps.reduce((a, s) => a + s.calls, 0)
  const creditsStated = steps.reduce((a, s) => a + (s.credits ?? 0), 0)
  const notStated = [...new Set(steps.filter(s => s.credits === null).map(s => s.tool))]
  const warnings: string[] = []
  if (maxCalls !== null && totalCalls > maxCalls) warnings.push(`the plan needs about ${totalCalls} calls and the cap is ${maxCalls}: later stages would come back unavailable`)
  if (maxCalls !== null && totalCalls > maxCalls * 0.8 && totalCalls <= maxCalls) warnings.push(`the plan uses ${totalCalls} of ${maxCalls} calls; one retry in several stages could reach the cap`)
  return { steps, locations, doorPairs, totalCalls, creditsStated, notStated, maxCalls, warnings }
}

export function formatPlan(p: CallPlan): string[] {
  const lines = [`Planned calls (estimate, retries not included): ${p.totalCalls}${p.maxCalls === null ? '' : ` of a cap of ${p.maxCalls}`}`]
  for (const s of p.steps) {
    const price = s.credits === null ? 'credits not stated' : `about ${s.credits} credits`
    lines.push(`  ${s.stage.padEnd(11)} ${s.tool.padEnd(24)} ${String(s.calls).padStart(3)} call(s)  ${price}  ${s.note}`)
  }
  lines.push(`Credits from stated prices: about ${p.creditsStated} (web SERP ~5 per keyword at depth 20, +2.5 per extra 10; backlinks overview ~50).`)
  lines.push(`Not stated, so not in that total: ${p.notStated.join(', ')}. The estimate is not a measurement: OpenSEO reports no usage.`)
  return [...lines, ...p.warnings.map(w => `WARNING: ${w}`)]
}

const FREE_TOOLS = new Set(['list_projects', 'search_serp_locations', 'whoami', 'list_site_audits', 'get_audit_status', 'get_audit_pages', 'get_audit_issues'])

interface SerpArgs { depth?: number; queries?: unknown[] }

// Credits implied by the calls actually made, from the stated prices only. Others are 'not stated'.
export function creditsFromCalls(calls: Array<{ tool: string; args: Record<string, unknown>; local?: true; ok: boolean }>): { stated: number; notStated: string[] } {
  let stated = 0
  const notStated = new Set<string>()
  for (const c of calls.filter(x => !x.local)) {
    if (c.tool === 'get_serp_results') {
      const a = c.args as SerpArgs
      stated += serpCredits(a.queries?.length ?? 0, a.depth ?? 20)
    } else if (c.tool === 'get_backlinks_overview') stated += BACKLINKS_OVERVIEW
    else if (!FREE_TOOLS.has(c.tool)) notStated.add(c.tool)
  }
  return { stated, notStated: [...notStated] }
}
