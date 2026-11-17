import fs from 'node:fs'
import path from 'node:path'
import type { OpenSeoResult } from '../services/openseo'
import type { Transport } from '../report/run/session'
import type { Getter } from '../report/collect/website/http'
import { AUDIT_TOOLS } from './auditFixtures'

// A fake OpenSEO transport that answers from the responses saved in
// research/seo-report/golden/glow/raw/ (no network). Used by checkRun.ts to run the
// whole pipeline offline. Matching is by meaning (cid, keyword, coordinates, query
// words), the way the checkRankings and checkLocations stubs do it.

export const GOLDEN = path.resolve(__dirname, '../../../research/seo-report/golden/glow')
export const RAW = path.join(GOLDEN, 'raw')

interface Saved { arguments: Record<string, unknown>; tool: string; reply?: { result: { content: Array<{ text?: string }>; structuredContent?: unknown } } }
type Obj = Record<string, unknown>

const load = (name: string): Saved => JSON.parse(fs.readFileSync(path.join(RAW, `${name}.json`), 'utf8')) as Saved
const structured = (name: string): unknown => load(name).reply?.result.structuredContent
const reply = (s: unknown, text = ''): OpenSeoResult => ({ text, structured: s })
const words = (s: string): string[] => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
const near = (a: unknown, b: unknown): boolean => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 2e-4

function files(prefix: string): string[] { return fs.readdirSync(RAW).filter(f => f.startsWith(prefix) && f.endsWith('.json')).map(f => f.slice(0, -5)) }

function profile(a: Obj): OpenSeoResult {
  const pool = ['profile_houston_structured', 'profile_colleyville_structured', 'profile_mckinney_structured', 'profile_new_look_houston'].map(structured) as Array<{ profile: { title: string; cid: string } | null }>
  const hit = pool.find(p => {
    if (!p.profile) return false
    if (typeof a.cid === 'string') return p.profile.cid === a.cid
    const want = words(String(a.businessName ?? ''))
    return want.length > 0 && want.every(w => words(p.profile?.title ?? '').includes(w))
  })
  return reply(hit ?? structured('profile_no_profile_probe'))
}

function cities(a: Obj): OpenSeoResult {
  const city = String(a.query).split(',')[0].trim().toLowerCase()
  const file = { houston: 'serp_locations_houston_structured', colleyville: 'serp_locations_colleyville_structured', mckinney: 'serp_locations_mckinney' }[city]
  return reply(file ? structured(file) : { locations: [] })
}

function metrics(a: Obj): OpenSeoResult {
  const asked = new Set((a.keywords as string[]).map(k => k.toLowerCase()))
  const rows = ['keyword_metrics', 'keyword_metrics_treatments'].flatMap(f => ((structured(f) as { keywords: Array<{ keyword: string }> }).keywords))
  return reply({ keywords: rows.filter((r, i) => asked.has(r.keyword) && rows.findIndex(x => x.keyword === r.keyword) === i) })
}

function door(a: Obj): OpenSeoResult {
  const n = a.near as { latitude: number; longitude: number }
  const hit = files('door_serp_').map(load).find(w => w.arguments.keyword === a.keyword && near((w.arguments.near as Obj).latitude, n.latitude) && near((w.arguments.near as Obj).longitude, n.longitude))
  if (!hit?.reply) throw new Error(`no saved door search for ${String(a.keyword)}`)
  return reply(hit.reply.result.structuredContent)
}

interface SerpRow { keyword: string; ok?: boolean }
function serpPool(): Array<{ key: string; loose: string; row: SerpRow }> {
  const out: Array<{ key: string; loose: string; row: SerpRow }> = []
  for (const name of [...files('city_serp_'), ...files('brand_serp_'), ...files('phone_serp_'), ...files('closed_serp_'), ...files('nap_suite_')]) {
    const w = load(name)
    const results = (w.reply?.result.structuredContent as { results?: SerpRow[] } | undefined)?.results
    const queries = w.arguments.queries as Array<Obj> | undefined
    if (!results || !queries) continue
    queries.forEach((q, i) => out.push({ key: `${String(q.keyword)}|${String(q.locationName)}|${String(q.device)}|${String(w.arguments.depth)}`, loose: `${String(q.keyword)}|${String(q.locationName)}`, row: results[i] }))
  }
  return out
}

function serps(a: Obj): OpenSeoResult {
  const pool = serpPool()
  const results = (a.queries as Obj[]).map(q => {
    const key = `${String(q.keyword)}|${String(q.locationName)}|${String(q.device)}|${String(a.depth)}`
    const loose = `${String(q.keyword)}|${String(q.locationName)}`
    const best = (c: typeof pool): SerpRow | undefined => c.find(p => p.row?.ok)?.row ?? c[0]?.row
    return best(pool.filter(p => p.key === key)) ?? best(pool.filter(p => p.key.startsWith(`${loose}|${String(q.device)}|`))) ?? best(pool.filter(p => p.loose === loose))
      ?? { keyword: String(q.keyword), ok: false, error: 'no saved response in the fixtures', items: [] }
  })
  return reply({ results })
}

function grid(a: Obj): OpenSeoResult {
  const c = a.center as { latitude: number; longitude: number }
  const hit = files('grid_').map(load).find(w => w.arguments.keyword === a.keyword && (w.arguments.target as Obj).cid === (a.target as Obj).cid
    && near((w.arguments.center as Obj).latitude, c.latitude) && near((w.arguments.center as Obj).longitude, c.longitude))
  if (!hit?.reply) throw new Error('no saved grid for these arguments')
  return reply(hit.reply.result.structuredContent)
}

function explore(a: Obj): OpenSeoResult {
  const prompt = String(a.prompt)
  const names = prompt.includes('Houston') ? ['ai_prompt_houston', 'ai_prompt_houston_gemini'] : prompt.includes('McKinney') ? ['ai_prompt_mckinney'] : []
  if (!names.length) throw new Error('no saved AI answer for this prompt')
  const all = names.flatMap(n => ((structured(n) as { results: Array<{ model: string; status: string }> }).results))
  const want = new Set(a.models as string[])
  const byModel = new Map<string, { model: string; status: string }>()
  for (const r of all) if (want.has(r.model) && (r.status === 'success' || !byModel.has(r.model))) byModel.set(r.model, r)
  return reply({ results: [...byModel.values()] })
}

function backlinks(): OpenSeoResult { return reply(structured('backlinks_overview_subdomains')) }

const HANDLERS: Record<string, (a: Obj) => OpenSeoResult> = {
  get_business_profile: profile, search_serp_locations: cities, get_keyword_metrics: metrics, get_local_serp_results: door,
  get_serp_results: serps, get_local_rank_grid: grid, explore_prompt: explore, get_backlinks_overview: backlinks,
}

// `audit`: the fake OpenSEO site-audit tools (auditFixtures.ts); without it those tools have no fixture and fail.
export const fixtureTransport = (log: string[] = [], audit?: Transport): Transport => async (tool, args) => {
  log.push(tool)
  if (audit && AUDIT_TOOLS.has(tool)) return audit(tool, args)
  const h = HANDLERS[tool]
  if (!h) throw new Error(`no fixture for ${tool}`)
  return h(args)
}

// The Glow site was unreachable on the day of the probe (TLS reset); the fixture getter says so.
export const unreachableSite: Getter = async url => ({ url, finalUrl: url, httpStatus: null, contentType: '', bytes: Buffer.alloc(0), failure: 'the server reset the connection (ECONNRESET)' })
