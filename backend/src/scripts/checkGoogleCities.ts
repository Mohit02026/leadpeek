import type { ToolSession } from '../report/collect/context'
import { resolveLocations } from '../report/collect/locations'
import { pickCity } from '../report/collect/pickCity'
import { flattenBundle, loadGoogleCities, matchGoogleCity } from '../lib/googlePlaces'
import type { GoogleCity, GoogleMatch, GoogleRow } from '../lib/googlePlaces'
import { bundleText, buildStates, parseCsv } from './buildGoogleCities'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkGoogleCities.ts   (run from backend/)
// Offline, synthetic data only. The CSV builder keeps US City and Municipality rows and drops the listed types, non-US rows and
// unparsable names with a reason; the bundled list names a city before any search_serp_locations call, and falls back to the live
// call when it cannot settle the city.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const CSV = [
  'location_code,location_name,location_code_parent,country_iso_code,location_type,extra',
  '1001,"Warminster Township,Pennsylvania,United States",21,US,City,x',
  '1002,"Lower Merion Township,Pennsylvania,United States",21,US,Municipality,x',
  '1003,"Shelby Township,Macomb County,Michigan,United States",21,US,City,x',
  '1004,"Shelby Township,Oceana County,Michigan,United States",21,US,Municipality,x',
  '1005,"Newtown,Pennsylvania,United States",21,US,City,x',
  '1006,"Newtown Township,Bucks County,Pennsylvania,United States",21,US,Municipality,x',
  '1007,"Newtown Township,Delaware County,Pennsylvania,United States",21,US,Municipality,x',
  '1008,"Lafayette Township,Sussex County,New Jersey,United States",21,US,Municipality,x',
  '1009,"Lafayette Township,Somerset County,New Jersey,United States",21,US,Municipality,x',
  '1010,"Hempstead,Hempstead,New York,United States",21,US,City,x',
  '1011,"Saint Paul,Minnesota,United States",21,US,City,x',
  '1012,"55101,Minnesota,United States",21,US,Postal Code,x',
  '1013,"Pennsylvania,United States",21,US,State,x',
  '1014,"Haines Borough,Alaska,United States",21,US,Municipality,x',
  '1015,"Juneau,Alaska,United States",21,US,City,x',
  '1016,"Brooklyn,New York,United States",21,US,Neighborhood,x',
  '1017,"New York,New York,United States",21,US,City,x',
  '1018,"Warminster,Ontario,Canada",21,CA,City,x',
  '1019,"Nowhere,Atlantis,United States",21,US,City,x',
  '1020,"Valdez-Cordova Census Area,Alaska,United States",21,US,County,x',
  '1021,"Lewisburg,West Virginia,United States",21,US,City,x',
].join('\n')

function parsing(): GoogleCity[] {
  out('\nA: the CSV builder')
  check(JSON.stringify(parseCsv('a,"b ""c"", d",e\n')) === '[["a","b \\"c\\", d","e"]]', 'quoted fields keep commas and doubled quotes')
  check(parseCsv('x,y\r\n\r\n1,2\r\n').length === 2, 'CRLF line ends and blank lines are handled')
  const r = buildStates(CSV).report
  check(r.rowsRead === 21 && r.kept === 16, 'rows read 21, kept 16', `read ${r.rowsRead}, kept ${r.kept}`)
  check(r.droppedType === 3 && r.droppedNonUs === 1 && r.unparsed.length === 1, 'Postal Code, State and County dropped by type; Ontario dropped; Atlantis unparsed',
    `type ${r.droppedType}, non-US ${r.droppedNonUs}, unparsed ${r.unparsed.join(' | ')}`)
  check(r.townSegments === 1, 'the Hempstead town segment is counted, not kept', `towns ${r.townSegments}`)
  check(r.byType.City?.kept === 8 && r.byType.City?.dropped === 2, 'City histogram: 8 kept, 2 dropped', JSON.stringify(r.byType.City))
  check(r.byType.Neighborhood?.kept === 1, 'an unlisted type is kept and shown in the histogram')
  const built = buildStates(CSV).states
  check(!built['Pennsylvania'].some(row => row[0] === 'Pennsylvania'), 'the State row does not become a Pennsylvania place')
  check(built['Michigan'].some(row => row[0] === 'Shelby Township' && row[1] === 'Macomb County' && row[2] === 1003), 'a county part is kept as the county')
  check(built['New York'].some(row => row[0] === 'Hempstead' && row[1] === null), 'the town segment is dropped from the name')
  check(built['West Virginia'].length === 1 && !built['Virginia'], 'West Virginia is its own state')
  try { buildStates('location_code,location_name,country_iso_code,extra\n1,a,US,x'); check(false, 'a CSV with no location_type column is refused') } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    check(msg.includes('"location_type"') && msg.includes('headers found: location_code, location_name, country_iso_code, extra'), 'the refusal names the missing column and the headers found', msg)
  }
  return roundTrip(built, r.kept)
}

function roundTrip(states: Record<string, GoogleRow[]>, kept: number): GoogleCity[] {
  const text = bundleText(states, { built: '2026-12-03', source: 'fixture.csv', rows: kept })
  const flat = flattenBundle(JSON.parse(text))
  check(flat.length === kept, 'the bundle text round-trips through the loader shape', `${flat.length} rows`)
  let refused = false
  try { flattenBundle({ Pennsylvania: [] }) } catch { refused = true }
  check(refused, 'a bundle without _meta is refused, not read as empty')
  return flat
}

type Expect = Partial<{ status: string; name: string; code: number; via: string; type: string }>
const want = (label: string, got: GoogleMatch, expect: Expect): void => {
  const g = got.status === 'match' ? { status: 'match', name: got.loc.name, code: got.loc.code, via: got.via, type: got.type } : { status: got.status }
  const ok = Object.entries(expect).every(([k, v]) => (g as Record<string, unknown>)[k] === v)
  check(ok, label, JSON.stringify(g))
}

function matching(data: GoogleCity[]): void {
  out('\nB: matchGoogleCity, same ladder as the live lookup')
  want('Warminster, Pennsylvania -> the township City', matchGoogleCity('Warminster', 'Pennsylvania', data),
    { status: 'match', name: 'Warminster Township,Pennsylvania,United States', code: 1001, via: 'municipal', type: 'City' })
  want('PA abbreviation is read as Pennsylvania', matchGoogleCity('Warminster', 'PA', data), { status: 'match', code: 1001 })
  want('Lower Merion, only a Municipality row', matchGoogleCity('Lower Merion', 'Pennsylvania', data),
    { status: 'match', code: 1002, via: 'municipal', type: 'Municipality' })
  want('Shelby, two counties: the City row wins', matchGoogleCity('Shelby', 'Michigan', data),
    { status: 'match', name: 'Shelby Township,Macomb County,Michigan,United States', code: 1003, type: 'City' })
  want('Newtown, exact City beats two township rows', matchGoogleCity('Newtown', 'Pennsylvania', data),
    { status: 'match', name: 'Newtown,Pennsylvania,United States', code: 1005, via: 'exact', type: 'City' })
  want('Newtown with no state: the one exact City', matchGoogleCity('Newtown', null, data), { status: 'match', code: 1005 })
}

function matchingEdges(data: GoogleCity[]): void {
  const lafayette = matchGoogleCity('Lafayette', 'New Jersey', data)
  check(lafayette.status === 'ambiguous' && lafayette.names.length === 2, 'Lafayette, two Municipality townships in one state: ambiguous, not guessed', JSON.stringify(lafayette))
  want('Lafayette in Ohio: no candidate', matchGoogleCity('Lafayette', 'Ohio', data), { status: 'none' })
  want('Hempstead with its town segment', matchGoogleCity('Hempstead', 'New York', data),
    { status: 'match', name: 'Hempstead,New York,United States', code: 1010, via: 'exact' })
  want('St. Paul is Saint Paul', matchGoogleCity('St. Paul', 'Minnesota', data), { status: 'match', name: 'Saint Paul,Minnesota,United States', code: 1011, via: 'exact' })
  want('Haines, a Borough Municipality', matchGoogleCity('Haines', 'Alaska', data), { status: 'match', code: 1014, via: 'municipal', type: 'Municipality' })
  want('Juneau, Alaska', matchGoogleCity('Juneau', 'Alaska', data), { status: 'match', code: 1015, via: 'exact' })
  want('Brooklyn is searched as New York', matchGoogleCity('Brooklyn', 'New York', data), { status: 'match', name: 'New York,New York,United States', code: 1017 })
  want('a Postal Code is never a city', matchGoogleCity('55101', 'Minnesota', data), { status: 'none' })
  want('a State row is never a city', matchGoogleCity('Pennsylvania', null, data), { status: 'none' })
  want('Lewisburg is not taken for Virginia', matchGoogleCity('Lewisburg', 'Virginia', data), { status: 'none' })
  want('an empty list matches nothing', matchGoogleCity('Warminster', 'Pennsylvania', []), { status: 'none' })
  const live = [{ locationName: 'Lewisburg,West Virginia,United States', locationType: 'City', locationCode: 1 }]
  check(pickCity(live, 'Lewisburg', 'Virginia') === null, 'the live ladder reads the state as a whole part: West Virginia is not Virginia')
  check(pickCity(live, 'Lewisburg', 'WV')?.code === 1, 'the live ladder still takes West Virginia by its code')
}

type Hit = { locationName: string; locationType?: string; locationCode?: number }
// The profile sits in the city the test names, with a street address: the resolver then takes that city instead of the nearest one.
interface Place { city: string; state: string; abbr: string; lat: number; lon: number }
const WARMINSTER: Place = { city: 'Warminster', state: 'Pennsylvania', abbr: 'PA', lat: 40.19, lon: -75.07 }
const LAFAYETTE: Place = { city: 'Lafayette', state: 'New Jersey', abbr: 'NJ', lat: 41.1, lon: -74.66 }
const PONTIAC: Place = { city: 'Pontiac', state: 'Michigan', abbr: 'MI', lat: 42.64, lon: -83.29 }
function session(live: Hit[], at: Place): { session: ToolSession; searches: () => number } {
  let searches = 0
  const s: ToolSession = {
    async callStructured(name) {
      if (name === 'search_serp_locations') {
        searches++
        return { text: '', structured: { locations: live.map((n, i) => ({ locationType: 'City', locationCode: 2000 + i, ...n })) } }
      }
      if (name === 'get_business_profile') {
        const address = `1 Main St, ${at.city}, ${at.abbr} 19000, USA`
        return { text: '', structured: { profile: { title: "Bee Buster's Honey Bee Removal", cid: '135599', address, address_info: { city: at.city, region: at.abbr, country_code: 'US' }, phone: '+18652294667', domain: 'bbhoneybeeremoval.com', category: 'Pest control service', additional_categories: ['Service establishment'], latitude: at.lat, longitude: at.lon } } }
      }
      throw new Error(`unexpected call ${name}`)
    },
  }
  return { session: s, searches: () => searches }
}

async function integration(data: GoogleCity[]): Promise<void> {
  out('\nC: serpLocation uses the bundled list first, and asks live only when it cannot settle the city')
  const LIVE = [{ locationName: 'Warminster Township,Pennsylvania,United States', locationCode: 9999 }]
  const run = async (googleCities: GoogleCity[] | undefined, at: Place, live: Hit[]): Promise<{ name: string | null; searches: number }> => {
    const s = session(live, at)
    const ctx = { session: s.session, now: () => '2026-12-03T00:00:00.000Z', googleCities }
    const r = await resolveLocations(ctx, { company: { name: 'Bee Busters', url: 'https://bbhoneybeeremoval.com' }, locations: [{ cid: '135599', city: at.city, region: at.state }] })
    return { name: r.resolved[0]?.serpLocationName ?? null, searches: s.searches() }
  }
  const hit = await run(data, WARMINSTER, LIVE)
  check(hit.searches === 0 && hit.name === 'Warminster Township,Pennsylvania,United States', 'a bundled match: no live call, the bundled name is used', JSON.stringify(hit))
  const amb = await run(data, LAFAYETTE, [{ locationName: 'Lafayette,New Jersey,United States', locationCode: 77 }])
  check(amb.searches === 1 && amb.name === 'Lafayette,New Jersey,United States', 'bundled ambiguous: the live lookup answers', JSON.stringify(amb))
  const none = await run(data, PONTIAC, [{ locationName: 'Pontiac,Michigan,United States', locationCode: 78 }])
  check(none.searches === 1 && none.name === 'Pontiac,Michigan,United States', 'bundled none: the live lookup answers', JSON.stringify(none))
  const empty = await run([], WARMINSTER, LIVE)
  check(empty.searches === 1 && empty.name === 'Warminster Township,Pennsylvania,United States', 'an empty list changes nothing: live call, live name', JSON.stringify(empty))
  const bundled = loadGoogleCities()
  if (bundled.length === 0) {
    const def = await run(undefined, WARMINSTER, LIVE)
    check(def.searches === 1 && def.name === empty.name, 'no bundled file loaded: behaves like the empty list', JSON.stringify(def))
  } else out(`skip  the bundled file has ${bundled.length} rows; the no-file case is covered by the empty list`)
}

async function main(): Promise<number> {
  const data = parsing()
  matching(data)
  matchingEdges(data)
  await integration(data)
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
