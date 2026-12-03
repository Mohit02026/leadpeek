import type { ResolvedLocation, ToolSession } from '../report/collect/context'
import { buildQuestions } from '../report/collect/aiCheck'
import { pickCity, resolveLocations } from '../report/collect/locations'
import { collectTreatments } from '../report/collect/treatments'
import { buildConfig, EstimateRequest } from '../services/seoRunConfig'
import { placeOf } from '../lib/usStates'

// Usage: npx tsx src/scripts/checkHardening7City.ts   (run from backend/)
// Offline. "City, ST" typed into the form: it is split into a city and a state on every path (the single city box and the
// locations list), no search phrase or AI question carries the comma-state form, a profile with no street address resolves
// its Google location name from the typed city, and a location with no Google name sends no city search.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }
async function safe<T>(what: string, fn: () => Promise<T> | T): Promise<T | null> {
  try { return await fn() } catch (e) { check(false, `${what} did not throw`, e instanceof Error ? e.message : String(e)); return null }
}

const NOW = '2026-12-01T00:00:00.000Z'
const URL = 'https://bbhoneybeeremoval.com'

async function parsing(): Promise<void> {
  out('\nA: "City, ST" is split on the locations path too')
  const cfg = async (locations: Array<Record<string, string>>): Promise<unknown> => {
    const r = await buildConfig(EstimateRequest.parse({ url: URL, businessName: 'Bee Busters', locations }))
    return r.config.locations
  }
  const at = async (city: string, region?: string): Promise<string> => JSON.stringify(await safe(`locations [${city}]`, () => cfg([{ city, ...(region ? { region } : {}) }])))
  check(await at('Knoxville, tn') === '[{"city":"Knoxville","region":"Tennessee"}]', 'Knoxville, tn -> city Knoxville, region Tennessee', await at('Knoxville, tn'))
  check(await at('  knoxville ,  TN  ') === '[{"city":"knoxville","region":"Tennessee"}]', 'spaces and case around the comma and state', await at('  knoxville ,  TN  '))
  check(await at('Pontiac, Michigan') === '[{"city":"Pontiac","region":"Michigan"}]', 'a full state name', await at('Pontiac, Michigan'))
  check(await at('Pontiac, michigan') === '[{"city":"Pontiac","region":"Michigan"}]', 'a lowercase full state name gets its proper case', await at('Pontiac, michigan'))
  check(await at('Houston, TX, USA') === '[{"city":"Houston","region":"Texas"}]', 'a trailing country is dropped', await at('Houston, TX, USA'))
  check(await at('Knoxville') === '[{"city":"Knoxville"}]', 'a bare city stays a bare city', await at('Knoxville'))
  check(await at('Knoxville, tn', 'Tennessee') === '[{"city":"Knoxville","region":"Tennessee"}]', 'a region that was given wins and the city loses its tail', await at('Knoxville, tn', 'Tennessee'))
  check(await at('Knoxville', 'tn') === '[{"city":"Knoxville","region":"Tennessee"}]', 'a given abbreviation is spelled out', await at('Knoxville', 'tn'))
  const top = await safe('top-level city', async () => (await buildConfig(EstimateRequest.parse({ url: URL, city: 'Knoxville, tn' }))).config.locations)
  check(JSON.stringify(top) === '[{"city":"Knoxville","region":"Tennessee"}]', 'the single city box path is unchanged', JSON.stringify(top))
  const parts = await safe('placeOf', () => placeOf('Knoxville, tn'))
  check(parts?.city === 'Knoxville' && parts?.region === 'Tennessee', 'placeOf is the shared splitter', JSON.stringify(parts))
}

// A session that answers the three tools the location step reads. `names` is what search_serp_locations returns.
function session(names: Array<{ locationName: string; locationType?: string; locationCode?: number }>): { session: ToolSession; calls: Array<{ name: string; args: Record<string, unknown> }> } {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = []
  const s: ToolSession = {
    async callStructured(name, args) {
      calls.push({ name, args })
      if (name === 'search_serp_locations') return { text: '', structured: { locations: names.map((n, i) => ({ locationType: 'City', locationCode: 1000 + i, ...n })) } }
      if (name === 'get_business_profile') {
        return { text: '', structured: { profile: { title: "Bee Buster's Honey Bee Removal", cid: '135599', address: null, address_info: { city: null, region: null, country_code: null }, phone: '+18652294667', domain: 'bbhoneybeeremoval.com', category: 'Pest control service', additional_categories: ['Service establishment'], latitude: 35.79, longitude: -83.76 } } }
      }
      throw new Error(`unexpected call ${name}`)
    },
  }
  return { session: s, calls }
}
const KNOX = [{ locationName: 'Knoxville,Tennessee,United States', locationCode: 1026036 }]

async function noAddress(): Promise<void> {
  out('\nB: a service-area profile (no street address) gets its Google location name from the typed city')
  const typed = session(KNOX)
  const r = await safe('resolve typed city', () => resolveLocations({ session: typed.session, now: () => NOW, googleCities: [] }, { company: { name: 'Bee Busters', url: URL }, locations: [{ cid: '135599', city: 'Knoxville', region: 'Tennessee' }] }))
  check(r?.resolved[0]?.serpLocationName === 'Knoxville,Tennessee,United States', 'the name returned by search_serp_locations is used', r?.resolved[0]?.serpLocationName ?? 'none')
  check(typed.calls.find(c => c.name === 'search_serp_locations')?.args.query === 'Knoxville, Tennessee', 'the query spells the state out', String(typed.calls.find(c => c.name === 'search_serp_locations')?.args.query))

  const dirty = session(KNOX)
  const d = await safe('resolve city, tn', () => resolveLocations({ session: dirty.session, now: () => NOW, googleCities: [] }, { company: { name: 'Bee Busters', url: URL }, locations: [{ cid: '135599', city: 'Knoxville, tn' }] }))
  check(d?.resolved[0]?.serpLocationName === 'Knoxville,Tennessee,United States', 'a "City, tn" that reaches the resolver is split there as well', d?.resolved[0]?.serpLocationName ?? 'none')
  check(d?.resolved[0]?.city === 'Knoxville' && d?.resolved[0]?.region === 'Tennessee', 'the location keeps a bare city and a spelled-out state', `${d?.resolved[0]?.city} / ${d?.resolved[0]?.region}`)
  check(dirty.calls.find(c => c.name === 'search_serp_locations')?.args.query === 'Knoxville, Tennessee', 'the query never carries "tn"')

  // Knoxville is a place in several states, so a bare "Knoxville" is not guessed: the profile's map point names the place (Townsend, TN).
  const lone = session([{ locationName: 'Townsend,Tennessee,United States' }])
  const l = await safe('resolve bare city, one result', () => resolveLocations({ session: lone.session, now: () => NOW, googleCities: [] }, { company: { name: 'Bee Busters', url: URL }, locations: [{ cid: '135599', city: 'Knoxville' }] }))
  check(l?.resolved[0]?.serpLocationName === 'Townsend,Tennessee,United States', 'a bare city shared by several states takes the place nearest the profile map point', l?.resolved[0]?.serpLocationName ?? 'none')

  const many = session([{ locationName: 'Knoxville,Tennessee,United States' }, { locationName: 'Knoxville,Iowa,United States' }])
  const m = await safe('resolve bare city, two results', () => resolveLocations({ session: many.session, now: () => NOW, googleCities: [] }, { company: { name: 'Bee Busters', url: URL }, locations: [{ cid: '135599', city: 'Knoxville' }] }))
  check(m?.resolved[0]?.serpLocationName === '' && !!m?.warnings.some(w => w.includes('no Google location name')), 'two cities and no state: not guessed, and the warning says so', m?.warnings.join(' | '))

  const one = pickCity([{ locationName: 'Knoxville,Tennessee,United States', locationCode: 1, locationType: 'City' }, { locationName: 'Tennessee,United States', locationCode: 2, locationType: 'State' }], 'Knoxville', null)
  check(one?.name === 'Knoxville,Tennessee,United States', 'pickCity ignores non-City rows')
  const wrong = pickCity([{ locationName: 'Knoxville,Iowa,United States', locationCode: 1, locationType: 'City' }], 'Knoxville', 'Tennessee')
  check(wrong === null, 'a lone city in another state is still refused when a state was given')
  // Production 2 Dec: Google named Warminster, PA "Warminster Township", so no city search ran for two Newtown Pest Control reports.
  const twp = pickCity([{ locationName: 'Warminster Township,Pennsylvania,United States', locationCode: 1025374, locationType: 'City' }], 'Warminster', 'Pennsylvania')
  check(twp?.code === 1025374, 'a "<City> Township" Google name is accepted for the bare city name')
  const both = pickCity([
    { locationName: 'Warminster Township,Pennsylvania,United States', locationCode: 1, locationType: 'City' },
    { locationName: 'Warminster,Pennsylvania,United States', locationCode: 2, locationType: 'City' },
  ], 'Warminster', 'Pennsylvania')
  check(both?.code === 2, 'an exact city name wins over the township form')
  const otherState = pickCity([{ locationName: 'Warminster Township,Ohio,United States', locationCode: 3, locationType: 'City' }], 'Warminster', 'Pennsylvania')
  check(otherState === null, 'the township form of another state is refused when a state was given')
  const unrelated = pickCity([{ locationName: 'Warminster Heights,Pennsylvania,United States', locationCode: 4, locationType: 'City' }], 'Warminster', 'Pennsylvania')
  check(unrelated === null, 'a different place that only starts with the city name is refused')
  // Replies recorded from search_serp_locations on 2 Dec 2026.
  const merion = pickCity([{ locationName: 'Lower Merion Township,Pennsylvania,United States', locationCode: 9223541, locationType: 'Municipality' }], 'Lower Merion', 'Pennsylvania')
  check(merion?.code === 9223541, 'a place Google lists only as a Municipality township is accepted')
  const newtown = pickCity([
    { locationName: 'Newtown,Pennsylvania,United States', locationCode: 1025149, locationType: 'City' },
    { locationName: 'Newtown Township,Bucks County,Pennsylvania,United States', locationCode: 9194356, locationType: 'Municipality' },
    { locationName: 'Newtown Township,Delaware County,Pennsylvania,United States', locationCode: 9189949, locationType: 'Municipality' },
  ], 'Newtown', 'Pennsylvania')
  check(newtown?.code === 1025149, 'the exact City wins over two township Municipality rows')
  const shelby = pickCity([
    { locationName: 'Shelby Township,Macomb County,Michigan,United States', locationCode: 9052832, locationType: 'City' },
    { locationName: 'Shelby Township,Oceana County,Michigan,United States', locationCode: 9228580, locationType: 'Municipality' },
  ], 'Shelby', 'Michigan')
  check(shelby?.code === 9052832, 'one township of the City type beats a same-name Municipality in another county')
  const twoCounties = pickCity([
    { locationName: 'Lafayette Township,Sussex County,New Jersey,United States', locationCode: 5, locationType: 'Municipality' },
    { locationName: 'Lafayette Township,Somerset County,New Jersey,United States', locationCode: 6, locationType: 'Municipality' },
  ], 'Lafayette', 'New Jersey')
  check(twoCounties === null, 'two same-rung candidates in one state are not guessed between')
  const hempstead = pickCity([
    { locationName: 'Hempstead,Hempstead,New York,United States', locationCode: 1022987, locationType: 'City' },
    { locationName: 'Hempstead,New York,United States', locationCode: 9198814, locationType: 'Municipality' },
    { locationName: 'West Hempstead,New York,United States', locationCode: 1023479, locationType: 'City' },
  ], 'Hempstead', 'New York')
  check(hempstead?.code === 1022987, 'a City with a town segment in its name still matches, and West Hempstead does not')
  const borough = pickCity([{ locationName: 'New York,New York,United States', locationCode: 1023191, locationType: 'City' }], 'Brooklyn', 'New York')
  check(borough?.code === 1023191, 'a New York City borough is searched as New York')
  const brooklynOh = pickCity([{ locationName: 'Brooklyn,Ohio,United States', locationCode: 9051651, locationType: 'City' }], 'Brooklyn', 'New York')
  check(brooklynOh === null, 'Brooklyn, Ohio is not taken for Brooklyn, New York')
}

const loc = (serpLocationName: string): ResolvedLocation => ({
  id: 'knoxville', label: 'Knoxville', city: 'Knoxville', region: 'Tennessee', address: null, phone: null, profileUrl: null,
  latitude: 35.79, longitude: -83.76, cid: '135599', profileTitle: 'Bee Buster', serpLocationName,
})

async function phrases(): Promise<void> {
  out('\nC: no search phrase or question carries the comma-state form')
  const sent: string[][] = []
  const s: ToolSession = { async callStructured(_n, args) { sent.push(args.keywords as string[]); return { text: '', structured: { keywords: (args.keywords as string[]).map(k => ({ keyword: k, search_volume: 1600 })) } } } }
  const dirtyLoc = { ...loc('Knoxville,Tennessee,United States'), city: 'Knoxville, tn', region: null }
  const plan = await safe('plan with a dirty city', () => collectTreatments({ locations: [dirtyLoc], session: s, now: () => NOW }, { services: [], categories: ['Pest control service'] }))
  check(sent.flat().every(k => !k.includes(',')) && sent.flat().includes('pest control knoxville'), 'the volume keyword is "pest control knoxville"', sent.flat().join(' | '))
  check(!!plan && plan.pairs.every(p => !p.cityQuery.includes(',')), 'the pair query has no comma', plan?.pairs.map(p => p.cityQuery).join(' | '))
  const ctx = { company: { name: 'Bee Busters', domain: 'bbhoneybeeremoval.com', url: URL }, locations: [{ ...loc('x'), city: 'Knoxville', region: 'tn' }], treatments: [{ key: 'pest-control', keyword: 'pest control', perDoor: true, perCity: true }], session: s, now: () => NOW }
  const q = buildQuestions(ctx, 'knoxville').map(x => x.text)
  check(q.every(t => !/\btn\b/.test(t) && t.includes('Knoxville, Tennessee')), 'an AI question names "Knoxville, Tennessee", not "Knoxville, tn"', q.join(' | '))
  const q2 = buildQuestions({ ...ctx, locations: [{ ...ctx.locations[0], city: 'Knoxville, tn', region: null }] }, 'knoxville').map(x => x.text)
  check(q2.every(t => !/\btn\b/.test(t) && t.includes('Knoxville, Tennessee')), 'a dirty city in a question is split too', q2.join(' | '))
}

async function unresolved(): Promise<void> {
  out('\nD: a location with no Google name sends no city search')
  const sent: string[][] = []
  const s: ToolSession = { async callStructured(_n, args) { sent.push(args.keywords as string[]); return { text: '', structured: { keywords: (args.keywords as string[]).map(k => ({ keyword: k, search_volume: 100 })) } } } }
  const plan = await safe('plan with no Google name', () => collectTreatments({ locations: [loc('')], session: s, now: () => NOW }, { services: [], categories: ['Pest control service'] }))
  check(!!plan && plan.treatments.length > 0 && plan.treatments.every(t => t.perDoor && !t.perCity), 'door searches stay, city searches are switched off', JSON.stringify(plan?.treatments))
  check(!!plan?.warnings.some(w => /city searches?/i.test(w) && /Google location name/i.test(w) && w.includes('Knoxville')), 'the plan says why', plan?.warnings.join(' | '))
  const named = await safe('plan with a name', () => collectTreatments({ locations: [loc('Knoxville,Tennessee,United States')], session: s, now: () => NOW }, { services: [], categories: ['Pest control service'] }))
  check(!!named && named.treatments.every(t => t.perCity) && named.warnings.length === 0, 'a resolved location keeps its city searches')
  const mixed = await safe('plan with one of two unresolved', () => collectTreatments({ locations: [loc('Knoxville,Tennessee,United States'), { ...loc(''), id: 'pontiac', city: 'Pontiac' }], session: s, now: () => NOW }, { services: [], categories: ['Pest control service'] }))
  check(!!mixed && mixed.treatments.every(t => !t.perCity) && !!mixed.warnings.some(w => w.includes('Pontiac')), 'one unnamed location among several: no call that would carry an empty name', mixed?.warnings.join(' | '))
}

async function main(): Promise<number> {
  await parsing()
  await noAddress()
  await phrases()
  await unresolved()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
