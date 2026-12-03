import type { ToolSession } from '../report/collect/context'
import { resolveLocations } from '../report/collect/locations'
import { parseRunConfig } from '../report/run/config'
import { googleCityOf, suggestGooglePlaces } from '../lib/googleSuggest'
import type { GoogleSuggestion } from '../lib/googleSuggest'
import { RequestError, buildConfig, EstimateRequest } from '../services/seoRunConfig'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkGoogleSuggest.ts   (run from backend/)
// Offline. City suggestions come from Google's own list (City and Municipality rows); a picked place is checked against that list on
// the server and searched as is, with no location lookup. The fake session counts every call.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const WARMINSTER = { name: 'Warminster Township,Pennsylvania,United States', code: 1025374 }
const SHELBY = { name: 'Shelby Township,Macomb County,Michigan,United States', code: 9052832 }
const sug = (q: string, n = 8): GoogleSuggestion[] => suggestGooglePlaces(q, n)
const labels = (list: GoogleSuggestion[]): string[] => list.map(s => s.label)

function suggestions(): void {
  out('\nA: suggestions come from Google\'s list')
  check(labels(sug('warm', 10)).includes('Warminster Township, Pennsylvania'), '"warm" suggests Warminster Township, Pennsylvania', labels(sug('warm', 10)).join(' | '))
  const byName = sug('warminster pa')
  const byWords = sug('warminster, pennsylvania')
  const byCode = sug('warminster, pa')
  check(byName[0]?.label === 'Warminster Township, Pennsylvania' && byWords[0]?.googleCode === byName[0]?.googleCode && byCode[0]?.googleCode === byName[0]?.googleCode,
    '"warminster pa", "warminster, pennsylvania" and "warminster, pa" share the top hit', `${byName[0]?.label} / ${byWords[0]?.label} / ${byCode[0]?.label}`)
  const top = byName[0]
  check(top?.city === 'Warminster Township' && top.region === 'Pennsylvania' && top.county === null && top.googleName === WARMINSTER.name && top.googleCode === WARMINSTER.code && top.type === 'City',
    'the top hit carries Google\'s own name, code and type', JSON.stringify(top))
  const shelby = sug('shelby township', 10)
  check(shelby.some(s => s.label === 'Shelby Township, Macomb County, Michigan' && s.county === 'Macomb County'), 'Shelby Township shows its county in the label', labels(shelby).join(' | '))
  check(new Set(shelby.map(s => s.googleCode)).size === shelby.length && shelby.length >= 4, 'Shelby Township returns 4 or more rows with distinct codes', `${shelby.length} rows`)
  check(sug('hollywood', 20).every(s => s.label !== 'Hollywood, California'), 'a Neighborhood-only place (Hollywood, California) is not suggested', labels(sug('hollywood', 20)).join(' | '))
  check(sug('brooklyn', 20).every(s => s.label !== 'Brooklyn, New York' && s.type !== 'Borough'), 'Brooklyn, New York (a Borough) is not suggested')
  check(sug('hollywood', 20).every(s => s.type === 'City' || s.type === 'Municipality') && sug('shelby township', 20).every(s => s.type === 'City' || s.type === 'Municipality'),
    'only City and Municipality rows are offered')
  check(sug('warm', 2).length === 2 && sug('warm', 0).length === 0, 'the limit is respected')
  check(sug('shelby township', 10).every(s => googleCityOf({ name: s.googleName, code: s.googleCode }) !== null), 'every suggestion round-trips to a valid pick')
}

interface Fake { session: ToolSession; calls: string[] }
// A profile in Warminster, PA; search_serp_locations answers with nothing so any call that reaches it is visible in the count.
function fakeSession(): Fake {
  const calls: string[] = []
  const session: ToolSession = {
    async callStructured(name) {
      calls.push(name)
      if (name === 'search_serp_locations') return { text: '', structured: { locations: [] } }
      if (name === 'get_business_profile') {
        return { text: '', structured: { profile: { title: "Bee Buster's Honey Bee Removal", cid: '135599', address: '1 Main St, Warminster, PA 18974, USA', address_info: { city: 'Warminster', region: 'PA', country_code: 'US' }, phone: null, domain: 'bbhoneybeeremoval.com', category: 'Pest control service', latitude: 40.19, longitude: -75.07 } } }
      }
      throw new Error(`unexpected call ${name}`)
    },
  }
  return { session, calls }
}

const COMPANY = { name: 'Bee Busters', url: 'https://bbhoneybeeremoval.com' }
const REQ = { url: 'https://bbhoneybeeremoval.com', businessName: 'Bee Busters' }

async function picks(): Promise<void> {
  out('\nB: a picked place is accepted and searched with no location lookup')
  const parsed = EstimateRequest.parse({ ...REQ, locations: [{ city: 'Warminster Township', region: 'Pennsylvania', google: WARMINSTER }] })
  const { config } = await buildConfig(parsed)
  const loc = config.locations[0]
  check(loc.google?.name === WARMINSTER.name && loc.google?.code === WARMINSTER.code && loc.city === 'Warminster Township' && loc.region === 'Pennsylvania',
    'the pair is accepted; city and region come from its row', JSON.stringify(loc))
  const fake = fakeSession()
  const r = await resolveLocations({ session: fake.session, now: () => '2026-12-03T00:00:00.000Z' }, {
    company: COMPANY, locations: [{ cid: '135599', city: 'Warminster Township', region: 'Pennsylvania', google: WARMINSTER }],
  })
  const searches = fake.calls.filter(c => c === 'search_serp_locations').length
  check(searches === 0 && r.resolved[0]?.serpLocationName === WARMINSTER.name, 'the pick is the search location: zero search_serp_locations calls', `${searches} searches, name ${r.resolved[0]?.serpLocationName}`)
  check(fake.calls.length === 1, 'only the profile itself is read (one get_business_profile call)', fake.calls.join(','))
  const withLink = await buildConfig(EstimateRequest.parse({ ...REQ, locations: [{ google: SHELBY }] }))
  check(withLink.config.locations[0].city === 'Shelby Township' && withLink.config.locations[0].region === 'Michigan', 'a pick with a county reads city and state from its row')
}

async function forged(): Promise<void> {
  out('\nC: a forged pair is refused with a generic message')
  const cases: Array<[string, { name: string; code: number }]> = [
    ['right name, wrong code', { name: WARMINSTER.name, code: 1025375 }],
    ['right code, wrong name', { name: 'Warminster,Pennsylvania,United States', code: WARMINSTER.code }],
    ['made-up place', { name: 'Nowhere,Atlantis,United States', code: 999999 }],
  ]
  for (const [what, google] of cases) {
    const err = await buildConfig(EstimateRequest.parse({ ...REQ, locations: [{ city: 'Warminster', google }] })).then(() => null, (e: unknown) => e)
    const msg = err instanceof Error ? err.message : ''
    check(err instanceof RequestError && err.status === 400 && !/Nowhere|Atlantis|1025375|999999|Warminster,/.test(msg), `refused: ${what}`, msg)
  }
  const strict = EstimateRequest.safeParse({ ...REQ, locations: [{ google: { name: WARMINSTER.name, code: WARMINSTER.code, extra: 1 } }] })
  check(!strict.success, 'an unknown key inside the pick is rejected by the schema')
}

async function oldConfigs(): Promise<void> {
  out('\nD: saved configs without a pick read exactly as before')
  const old = parseRunConfig({ company: COMPANY, locations: [{ city: 'Knoxville', region: 'Tennessee' }] })
  check(old.locations[0].google === undefined && !('google' in old.locations[0]) && old.locations[0].city === 'Knoxville', 'an old location parses with no google key', JSON.stringify(old.locations[0]))
  const fake = fakeSession()
  const r = await resolveLocations({ session: fake.session, now: () => '2026-12-03T00:00:00.000Z' }, { company: COMPANY, locations: old.locations })
  const searches = fake.calls.filter(c => c === 'search_serp_locations').length
  const item = r.items[0]
  const name = item.state === 'resolved' ? item.location.serpLocationName : item.state === 'no-profile' ? item.serpLocationName : null
  check(searches === 0 && name === 'Knoxville,Tennessee,United States', 'an old city-only location still matches the bundled list with no search call', `${searches} searches, name ${name}`)
  const typed = await buildConfig(EstimateRequest.parse({ ...REQ, city: 'Knoxville, TN' }))
  check(typed.config.locations[0].city === 'Knoxville' && typed.config.locations[0].region === 'Tennessee' && typed.config.locations[0].google === undefined, 'a typed city with no pick is split as before')
  check(!parseRunConfig({ company: COMPANY, locations: [{ city: 'Knoxville' }] }).locations[0].google, 'a config from a run form with no pick keeps no google key')
}

async function main(): Promise<number> {
  suggestions()
  await picks()
  await forged()
  await oldConfigs()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
