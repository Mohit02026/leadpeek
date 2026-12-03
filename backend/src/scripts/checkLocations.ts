import { readFileSync } from 'fs'
import { join, resolve } from 'path'
import { Location } from '../report/types'
import type { ToolSession } from '../report/collect/context'
import { resolveLocations } from '../report/collect/locations'
import type { LocationInput, Resolution, ResolveInput } from '../report/collect/locations'
import { allocate, collectTreatments, normalizeService } from '../report/collect/treatments'
import type { TreatmentPlan } from '../report/collect/treatments'

// Usage: npx ts-node --transpile-only src/scripts/checkLocations.ts
// Card R1.1. Replays the saved Glow responses (no network) through resolveLocations
// and collectTreatments, validates the output shapes, and prints it against
// expected.json. Shape or schema failures exit 1; value differences are info only.

export const RAW = resolve(__dirname, '../../../research/seo-report/golden/glow/raw')
export const NOW = '2026-11-16T00:00:00.000Z'
export const out = (s: string): void => { process.stdout.write(`${s}\n`) }

interface Saved { content: Array<{ text?: string }>; structuredContent?: unknown }
const load = (f: string): Saved => (JSON.parse(readFileSync(join(RAW, `${f}.json`), 'utf8')) as { reply: { result: Saved } }).reply.result
const words = (s: string): string[] => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean)
type Prof = { profile: { title: string; cid: string; latitude: number; longitude: number } | null }

const CITY_FILES: Record<string, string> = { houston: 'serp_locations_houston_structured', colleyville: 'serp_locations_colleyville_structured', mckinney: 'serp_locations_mckinney' }
const DOOR_FILES: Record<string, string> = {
  'med spa|29.8': 'door_serp_houston_med_spa_v2', 'med spa|32.9': 'door_serp_colleyville_med_spa', 'med spa|33.1': 'door_serp_mckinney_med_spa',
  'laser hair removal|32.9': 'door_serp_colleyville_lhr', 'laser hair removal|33.1': 'door_serp_mckinney_lhr',
}

// A session that answers from the saved files. The name search is modelled the way
// the probe saw it: all words of the query found in a saved profile title. Unknown
// names get the saved "No Google Business Profile matched" reply.
type Reply = { text: string; structured: unknown }
const reply = (r: Saved): Reply => ({ text: r.content[0]?.text ?? '', structured: r.structuredContent })

function profileReply(args: Record<string, unknown>): Reply {
  const profiles = ['profile_houston_structured', 'profile_colleyville_structured', 'profile_mckinney_structured'].map(load)
  const found = profiles.find(p => {
    const t = (p.structuredContent as Prof).profile
    if (!t) return false
    if (typeof args.cid === 'string') return t.cid === args.cid
    const want = words(String(args.businessName ?? ''))
    return want.length > 0 && want.every(w => words(t.title).includes(w))
  })
  return reply(found ?? load('profile_no_profile_probe'))
}

function metricsReply(args: Record<string, unknown>): Reply {
  const asked = new Set((args.keywords as string[]).map(k => k.toLowerCase()))
  const all = load('keyword_metrics_treatments').structuredContent as { keywords: Array<{ keyword: string }> }
  return { text: '', structured: { keywords: all.keywords.filter(k => asked.has(k.keyword)) } }
}

function doorReply(args: Record<string, unknown>): Reply {
  const near = args.near as { latitude: number }
  const file = DOOR_FILES[`${String(args.keyword)}|${near.latitude.toFixed(1)}`]
  if (!file) throw new Error(`no saved door search for ${String(args.keyword)} at ${near.latitude}`)
  return reply(load(file))
}

function cityReply(args: Record<string, unknown>): Reply {
  const hit = CITY_FILES[String(args.query).split(',')[0].trim().toLowerCase()]
  return hit ? reply(load(hit)) : { text: '', structured: { locations: [] } }
}

// A session that answers from the saved files. The name search is modelled the way
// the probe saw it: all words of the query found in a saved profile title. Unknown
// names get the saved "No Google Business Profile matched" reply.
export function makeStub(failTools: string[] = []): { session: ToolSession; calls: string[] } {
  const calls: string[] = []
  const handlers: Record<string, (a: Record<string, unknown>) => Reply> = {
    get_business_profile: profileReply, search_serp_locations: cityReply, get_keyword_metrics: metricsReply, get_local_serp_results: doorReply,
  }
  const session: ToolSession = {
    async callStructured(name, args) {
      calls.push(name)
      if (failTools.includes(name)) throw new Error(`stubbed ${name} failure`)
      const handler = handlers[name]
      if (!handler) throw new Error(`no saved response for ${name}`)
      return handler(args)
    },
  }
  return { session, calls }
}

export const GLOW_COMPANY = { name: 'Glow MedSpa', url: 'https://glowmedspa.com' }
export const GLOW_LOCATIONS: LocationInput[] = [
  { name: 'Glow Medspa Houston', phone: '(713) 783-2000' },
  { name: 'Glow Medspa - Colleyville', address: '7153 Colleyville Blvd, Ste 102', city: 'Colleyville', region: 'Texas' },
  { profileUrl: 'https://www.google.com/maps?cid=13255917399222464861' },
]
export const GLOW_SERVICES = ['Laser Hair Removal', 'Microneedling', 'Laser Tattoo Removal', 'Laser Nail Fungus Removal']

export function expectedJson(): { meta: { locations: Array<Record<string, unknown>> }; standing: { doorSearches: Array<{ locationId: string; treatment: string }>; citySearches: Array<{ locationId: string; treatment: string }> } } {
  const raw = JSON.parse(readFileSync(join(RAW, '../expected.json'), 'utf8')) as Record<string, unknown>
  delete raw._notes
  return raw as ReturnType<typeof expectedJson>
}

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
const run = (company: ResolveInput['company'], locations: LocationInput[], fail: string[] = []): Promise<Resolution> =>
  resolveLocations({ session: makeStub(fail).session, now: () => NOW, googleCities: [] }, { company, locations })

async function glowResolution(): Promise<Resolution> {
  const r = await run(GLOW_COMPANY, GLOW_LOCATIONS)
  out('\nScenario A: Glow, three locations (name+phone, name+address, profile link)')
  check(r.resolved.length === 3, `3 resolved (got ${r.items.map(i => i.state).join(',')})`)
  const exp = expectedJson().meta.locations
  r.resolved.forEach((l, i) => {
    const { latitude, longitude, cid, profileTitle, serpLocationName, categories, ...loc } = l
    check(Location.safeParse(loc).success, `${l.id}: Location parses`)
    out(`     ${l.id} | ${profileTitle} | ${latitude},${longitude} | cid ${cid} | "${serpLocationName}" | ${loc.phone} | ${loc.address}`)
    const e = exp[i]
    const diff = (['id', 'label', 'city', 'region'] as const).filter(k => e[k] !== loc[k])
    check(diff.length === 0, `${l.id}: id, label, city, region equal expected.json${diff.length ? ` (differ: ${diff.join(',')})` : ''}`)
    const info = (['address', 'phone', 'profileUrl'] as const).filter(k => e[k] !== loc[k]).map(k => `${k}: spec ${String(e[k])} -> ${String(loc[k])}`)
    if (info.length) out(`     info ${info.join('; ')}`)
  })
  check(r.resolved.map(l => l.serpLocationName).join('|') === 'Houston,Texas,United States|Colleyville,Texas,United States|McKinney,Collin County,Texas,United States', 'serpLocationName from search_serp_locations')
  check(r.resolved[0].latitude === 29.751365399999997 && r.resolved[2].cid === '13255917399222464861', 'coordinates and cid come from the profile')
  check(r.profiles.size === 3, 'profiles map holds 3 parsed profiles')
  return r
}

async function edgeScenarios(): Promise<void> {
  out('\nScenario B: single location, no location list (company name only)')
  const b = await run({ name: 'Glow Medspa Houston', url: 'https://glowmedspa.com' }, [])
  check(b.resolved.length === 1 && b.resolved[0].id === 'houston', 'one resolved location, id houston')
  out('\nScenario C: no Google profile, city given')
  const q = { name: 'Quillfeather Zyzzyva Studio', url: 'https://quillfeather.example' }
  const c = await run(q, [{ name: q.name, city: 'Wichita Falls', region: 'Texas', phone: '9405550100' }])
  const item = c.items[0]
  check(item.state === 'no-profile' && Location.safeParse(item.location).success, 'state no-profile with a valid Location from the input')
  if (item.state === 'no-profile') out(`     ${item.location.id} | phone ${item.location.phone} | serpLocationName ${String(item.serpLocationName)} | ${item.reason}`)
  check(c.resolved.length === 0 && c.warnings.length > 0, 'nothing resolved, warnings explain why')
  out('\nScenario D: profile found but address does not match the input')
  const d = await run(GLOW_COMPANY, [{ name: 'Glow Medspa Houston', address: '500 Main St, Houston, TX 77002' }])
  check(d.items[0].state === 'no-profile', `rejected: ${d.items[0].state === 'no-profile' ? d.items[0].reason : d.items[0].state}`)
  out('\nScenario E: no profile and no city')
  const e = await run(q, [{ name: 'Nameless Studio' }])
  check(e.items[0].state === 'unresolvable', `state unresolvable: ${e.items[0].state === 'unresolvable' ? e.items[0].reason : ''}`)
  out('\nScenario F: the same profile twice')
  const f = await run(GLOW_COMPANY, [{ name: 'Glow Medspa Houston' }, { profileUrl: 'https://www.google.com/maps?cid=38750801021819530' }])
  check(f.items[1].state === 'no-profile' && f.resolved.length === 1, 'second location flagged as duplicate')
  out('\nScenario G: profile lookup fails')
  const g = await run(GLOW_COMPANY, GLOW_LOCATIONS, ['get_business_profile'])
  check(g.resolved.length === 0 && g.items.every(i => i.state !== 'resolved' && i.reason.includes('failed')), 'nothing resolved, every reason names the failure (no city and no profile: unresolvable)')
  out('\nScenario G2: the profile lookup fails once with a provider error, then answers')
  const flaky = makeStub()
  let profileCalls = 0
  const session: ToolSession = { async callStructured(name, args) {
    if (name === 'get_business_profile' && ++profileCalls === 1) throw new Error('Internal SE Server Error. The data provider is temporarily unavailable')
    return flaky.session.callStructured(name, args)
  } }
  const g2 = await resolveLocations({ session, now: () => NOW, googleCities: [] }, { company: GLOW_COMPANY, locations: [GLOW_LOCATIONS[0]] })
  check(g2.resolved.length === 1 && profileCalls === 2, `one retry resolves the location (profile calls ${profileCalls})`)
  out('\nScenario H: search_serp_locations fails (no guessed Google location name)')
  const h = await run(GLOW_COMPANY, GLOW_LOCATIONS, ['search_serp_locations'])
  check(h.resolved.length === 3 && h.resolved.every(l => l.serpLocationName === ''), 'still resolved from the profile; serpLocationName is the empty sentinel')
  check(h.warnings.some(w => w.includes('no Google location name')), 'a warning says the location name is missing')
}

const key = (r: { locationId: string; treatment: string }): string => `${r.locationId}|${r.treatment}`

function showPlan(label: string, plan: TreatmentPlan): void {
  out(`     ${label}: treatments [${plan.treatments.map(t => t.keyword).join(', ')}]`)
  out(`     pairs ${plan.pairs.length}: ${plan.pairs.map(p => `${p.locationId}/${p.keyword}(${p.volume})`).join(', ')}`)
  out(`     dropped [${plan.dropped.map(d => d.query).join(', ')}] focus ${String(plan.focusLocationId)} volumeChecked ${plan.volumeChecked}`)
}

async function treatmentScenarios(r: Resolution): Promise<void> {
  out('\nTreatments: Glow services + primary categories, volumes from the saved get_keyword_metrics')
  const stub = makeStub()
  const ctx = { locations: r.resolved, session: stub.session, now: () => NOW }
  const cats = [...r.profiles.values()].map(p => p.categories[0])
  const plan = await collectTreatments(ctx, { services: GLOW_SERVICES, categories: cats })
  showPlan('derived', plan)
  const byLoc = (id: string): number => plan.pairs.filter(p => p.locationId === id).length
  check(plan.pairs.length === 8 && byLoc('houston') === 4 && byLoc('colleyville') === 2 && byLoc('mckinney') === 2, 'pairs are 8: Houston 4, Colleyville 2, McKinney 2 (as the Spec)')
  check(plan.treatments.length === 4 && plan.treatments[0].keyword === 'med spa', '4 distinct treatments, head term "med spa" first')
  check(plan.dropped.some(d => d.query === 'laser nail fungus removal houston'), 'dead phrase "laser nail fungus removal houston" dropped')
  check(plan.focusLocationId === 'houston' && stub.calls.filter(c => c === 'get_keyword_metrics').length === 1, 'focus location Houston, one metrics call')
  const exp = expectedJson().standing
  const mine = new Set(plan.pairs.map(p => `${p.locationId}|${p.keyword}`))
  const door = new Set(exp.doorSearches.map(key))
  const city = new Set(exp.citySearches.map(key))
  out(`     door pairs equal expected.json: ${door.size === mine.size && [...door].every(k => mine.has(k))}`)
  out(`     info city pairs in expected.json but not chosen: ${[...city].filter(k => !mine.has(k)).join(', ') || 'none'}; chosen but not in expected: ${[...mine].filter(k => !city.has(k)).join(', ') || 'none'}`)
  await treatmentEdges(ctx, cats)
}

type TCtx = { locations: Resolution['resolved']; session: ToolSession; now: () => string }

async function treatmentEdges(ctx: TCtx, cats: string[]): Promise<void> {
  const ov = await collectTreatments(ctx, { services: [], override: ['Botox', 'Med Spa', 'botox'] })
  check(ov.mode === 'override' && ov.treatments.length === 2 && ov.pairs.length === 6, 'override: 2 treatments, 6 pairs, no metrics call')
  const fail = await collectTreatments({ ...ctx, session: makeStub(['get_keyword_metrics']).session }, { services: GLOW_SERVICES, categories: cats })
  check(!fail.volumeChecked && fail.warnings.length === 1 && fail.pairs.length === 8, 'metrics failure: unchecked list with a warning, still 8 pairs')
  // The tool answers, but with no row for any phrase (a small town): the plan must not empty out.
  const base = makeStub().session
  const none = await collectTreatments({ ...ctx, session: { ...base, callStructured: async (name, args) => (name === 'get_keyword_metrics' ? ({ structured: { keywords: [] }, text: '' } as Awaited<ReturnType<ToolSession['callStructured']>>) : base.callStructured(name, args)) } }, { services: GLOW_SERVICES, categories: cats })
  check(!none.volumeChecked && none.pairs.length === 8 && none.focusLocationId === null && none.dropped.length === 0 && none.warnings.length === 1 && none.warnings[0].includes('no city phrase had a measured search volume'), 'metrics answered with no rows: unmeasured list, still 8 pairs, warning, nothing dropped')
  check(none.pairs.filter(p => p.locationId === 'houston')[0]?.keyword === 'med spa', 'unmeasured list keeps the head term "med spa" first')
  const empty = await collectTreatments(ctx, { services: ['Home', 'Contact Us', 'Book Now'] })
  check(empty.treatments.length === 0 && empty.warnings.length === 1, 'only navigation words: empty plan with a warning')
  const unit: Array<[string, string | null]> = [['Laser Hair Removal Treatments', 'laser hair removal'], ['Medical Spa', 'med spa'], ['Botox $9/unit', null], ['Contact Us', null], ['Our Services', null], ['Facial spa service', 'facial spa']]
  unit.forEach(([raw, want]) => check(normalizeService(raw) === want, `normalizeService("${raw}") = ${String(want)}`))
  const mk = (n: number) => Array.from({ length: n }, () => ({ c: { keyword: 'x', headRank: null }, volume: 1 }))
  check(allocate([mk(10)], [10]).join() === '8', 'one location with 10 live treatments gets 8')
  check(allocate([mk(10), mk(10)], [5, 9]).join() === '4,4', 'two locations get 4 and 4')
  check(allocate([mk(10), mk(10), mk(10), mk(10)], [1, 2, 3, 4]).join() === '2,2,2,2', 'four locations get 2 each')
}

async function main(): Promise<number> {
  const r = await glowResolution()
  await edgeScenarios()
  await treatmentScenarios(r)
  out(fails.length ? `\nFAIL ${fails.length} check(s): ${fails.join('; ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

if (require.main === module) main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
