import type { ToolSession } from '../report/collect/context'
import { pickCity, resolveLocations } from '../report/collect/locations'
import type { LocationInput, Resolution } from '../report/collect/locations'
import { marketNote } from '../report/collect/typedCity'

// Usage: npx tsx src/scripts/checkHardening8Locations.ts   (run from backend/)
// Offline. A typed city goes through the bundled US place list before search_serp_locations is asked: a typo is corrected, an
// ambiguous name is never guessed, a business with a map point and no street address takes the nearest place, and the lookup
// stays one cached call per city. The fake session counts every call.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const NOW = '2026-12-01T00:00:00.000Z'
const COMPANY = { name: 'Bee Busters', url: 'https://bbhoneybeeremoval.com' }
const BEE = { lat: 35.7995683, lon: -83.759966 }
const DOWNTOWN = { lat: 35.9606, lon: -83.9207 }
const REMOTE = { lat: 39, lon: -116 }

interface Profile { address?: string | null; city?: string | null; region?: string | null; lat?: number; lon?: number }
interface Calls { serp: string[]; names: string[]; session: ToolSession }

// search_serp_locations answers the way Google does for "Name, State": one City row, "Name,State,United States" ("Saint" for "St.").
function fake(profile: Profile | null): Calls {
  const c: Calls = { serp: [], names: [], session: null as unknown as ToolSession }
  c.session = {
    async callStructured(name, args) {
      if (name === 'search_serp_locations') {
        const query = String(args.query)
        c.serp.push(query)
        const [city, ...rest] = query.split(',').map(s => s.trim())
        if (!rest.length || city === 'Knoxville' && rest[0] === 'California') return { text: '', structured: { locations: [] } }
        const google = city.replace(/^St\./, 'Saint')
        return { text: '', structured: { locations: [{ locationName: `${google},${rest.join(',')},United States`, locationCode: 1000 + c.serp.length, locationType: 'City' }] } }
      }
      if (name === 'get_business_profile') {
        c.names.push(String(args.businessName ?? args.cid))
        if (!profile) return { text: '', structured: { profile: null } }
        const { address = null, city = null, region = null, lat, lon } = profile
        return { text: '', structured: { profile: { title: "Bee Buster's Honey Bee Removal", cid: '135599', address, address_info: { city, region, country_code: null }, phone: null, domain: 'bbhoneybeeremoval.com', category: 'Pest control service', latitude: lat ?? null, longitude: lon ?? null } } }
      }
      throw new Error(`unexpected call ${name}`)
    },
  }
  return c
}
const service = (at: { lat: number; lon: number }): Profile => ({ lat: at.lat, lon: at.lon })

async function run(c: Calls, loc: LocationInput, countryCode?: string): Promise<Resolution> {
  return resolveLocations({ session: c.session, now: () => NOW, googleCities: [] }, { company: COMPANY, locations: [loc], ...(countryCode ? { countryCode } : {}) })
}
const has = (r: Resolution, ...parts: string[]): boolean => r.warnings.some(w => parts.every(p => w.includes(p)))

async function typos(): Promise<void> {
  out('\nA: a typo is corrected before search_serp_locations is asked')
  const a = fake(service(BEE))
  const r = await run(a, { cid: '135599', city: 'Knoxvile, tn' })
  check(a.serp.length === 1 && a.serp[0] === 'Knoxville, Tennessee', 'one search_serp_locations call, with the canonical query', a.serp.join(' | '))
  const l = r.resolved[0]
  check(l?.city === 'Knoxville' && l.region === 'Tennessee' && l.serpLocationName === 'Knoxville,Tennessee,United States', 'the city used for keywords and questions is Knoxville, Tennessee', `${l?.city}/${l?.region}/${l?.serpLocationName}`)
  check(has(r, "read 'Knoxvile, tn' as Knoxville, Tennessee"), 'a note says what was corrected', r.warnings.join(' | '))
  const b = fake(service(BEE))
  const named = await run(b, { name: 'Bee Busters', city: 'Knoxvile, tn' })
  check(b.serp.length === 1 && named.resolved.length === 1, 'the name search and the city lookup share one cached call', `${b.serp.length} call(s): ${b.serp.join(' | ')}`)
  const s = fake(service(DOWNTOWN))
  const st = await run(s, { cid: '135599', city: 'St Louis, MO' })
  check(s.serp[0] === 'St. Louis, Missouri' && st.resolved[0]?.serpLocationName === 'Saint Louis,Missouri,United States', 'St Louis matches the Google name Saint Louis', `${s.serp[0]} -> ${st.resolved[0]?.serpLocationName}`)
  check(pickCity([{ locationName: 'Saint Louis,Missouri,United States', locationCode: 1, locationType: 'City' }], 'St. Louis', 'Missouri')?.code === 1, 'pickCity reads St./Saint as one name')
}

async function ambiguous(): Promise<void> {
  out('\nB: an ambiguous name is never guessed')
  const a = fake(null)
  const r = await run(a, { name: 'Quillfeather Studio', city: 'Springfield' })
  check(a.serp.length === 0, 'no search_serp_locations call for "Springfield"', a.serp.join(' | '))
  check(has(r, 'Springfield', 'more than one state', 'IL', 'MO', 'add the state'), 'the warning lists the candidate states', r.warnings.join(' | '))
  const item = r.items[0]
  check(item?.state === 'no-profile' && item.serpLocationName === null, 'the location has no Google name, so no city search can use it')
  const b = fake(null)
  const ok = await run(b, { name: 'Quillfeather Studio', city: 'Springfield', region: 'Illinois' })
  check(b.serp.length === 1 && b.serp[0] === 'Springfield, Illinois' && !has(ok, 'more than one state'), 'Springfield with a state asks once', b.serp.join(' | '))
  const lone = fake(service(REMOTE))
  const far = await run(lone, { cid: '135599', city: 'Springfield' })
  check(lone.serp.length === 0 && far.resolved[0]?.serpLocationName === '' && has(far, 'Springfield', 'more than one state'), 'ambiguous and no place near the map point: empty Google name, zero calls, warning', far.warnings.join(' | '))
  const withAddress = fake({ address: '123 Main St, Knoxville, TN 37902', city: 'Knoxville', region: 'Tennessee', ...DOWNTOWN })
  const win = await run(withAddress, { cid: '135599', city: 'Springfield' })
  check(withAddress.serp.join() === 'Knoxville, Tennessee' && !has(win, 'more than one state') && win.resolved[0]?.city === 'Knoxville', 'a profile with an address keeps winning', withAddress.serp.join(' | '))
}

async function serviceArea(): Promise<void> {
  out('\nC: a profile with a map point and no street address')
  const a = fake(service(BEE))
  const r = await run(a, { cid: '135599' })
  check(a.serp.join() === 'Walland, Tennessee' && r.resolved[0]?.city === 'Walland', 'no typed city: the nearest place to the map point, one call', `${r.resolved[0]?.city} | ${a.serp.join(' | ')}`)
  check(has(r, 'Walland', 'map point'), 'a warning says the city came from the map point', r.warnings.join(' | '))
  check(r.warnings.some(w => /add the city/i.test(w) && /no street address/i.test(w)), 'the note says there is no street address and asks for the city', r.warnings.join(' | '))
  const b = fake(service(BEE))
  const amb = await run(b, { cid: '135599', city: 'Knoxville' })
  check(b.serp.join() === 'Walland, Tennessee' && amb.resolved[0]?.city === 'Walland', 'an ambiguous typed city: the nearest place', b.serp.join(' | '))
  const c = fake(service(BEE))
  const unk = await run(c, { cid: '135599', city: 'Bloomfield Pointe', region: 'Michigan' })
  check(c.serp.join() === 'Walland, Tennessee' && has(unk, 'Bloomfield Pointe'), 'an unknown typed city: the nearest place, and the warning names what was typed', `${c.serp.join(' | ')} :: ${unk.warnings.join(' | ')}`)
  const d = fake(service(BEE))
  const near = await run(d, { cid: '135599', city: 'Knoxville, TN' })
  check(d.serp.join() === 'Knoxville, Tennessee' && near.resolved[0]?.city === 'Knoxville', 'a typed city that resolved is kept', d.serp.join(' | '))
  check(has(near, 'profile map point is nearest to Walland', 'searched Knoxville'), 'a caveat says the map point is nearest to another place', near.warnings.join(' | '))
  const e = fake(service(DOWNTOWN))
  const same = await run(e, { cid: '135599', city: 'Knoxville, TN' })
  check(!same.warnings.some(w => w.includes('nearest')), 'no caveat when the map point is in the typed city', same.warnings.join(' | '))
  const f = fake(service(REMOTE))
  const none = await run(f, { cid: '135599' })
  check(none.items[0]?.state === 'unresolvable' && f.serp.length === 0, 'no typed city and nothing near the map point: still unresolvable', none.items[0]?.state ?? '')
}

async function passThrough(): Promise<void> {
  out('\nD: names the list does not know go through unchanged')
  const a = fake(null)
  await run(a, { name: 'Quillfeather Studio', city: 'Bloomfield Pointe', region: 'Michigan' })
  check(a.serp.join() === 'Bloomfield Pointe, Michigan', 'a neighbourhood name is asked as typed', a.serp.join(' | '))
  const b = fake(null)
  const wrong = await run(b, { name: 'Quillfeather Studio', city: 'Knoxville', region: 'California' })
  check(b.serp.join() === 'Knoxville, California' && wrong.items[0]?.state === 'no-profile', 'a lone city in another state is not turned into Knoxville, Tennessee', b.serp.join(' | '))
  const c = fake(null)
  await run(c, { name: 'Quillfeather Studio', city: 'Springfield' }, 'gb')
  check(c.serp.join() === 'Springfield', 'a run outside the US does not use the US list', c.serp.join(' | '))
  const d = fake(null)
  await run(d, { name: 'Quillfeather Studio', city: 'Paris, France' })
  check(d.serp.join() === 'Paris, France', 'a non-US tail passes through', d.serp.join(' | '))
}

function marketNotes(): void {
  out('\nD: which notes the reader sees')
  const walland = 'no city was given, and the profile lists no street address; searched Walland, Tennessee, the place nearest the profile map point. Add the city for a more accurate market'
  const m = marketNote(walland)
  check(m !== null && m.startsWith('No city was given') && m.endsWith('.'), 'the nearest-place note becomes a sentence for the notes page', String(m))
  check(marketNote("read 'Knoxvile, tn' as Knoxville, Tennessee") === "Read 'Knoxvile, tn' as Knoxville, Tennessee.", 'a corrected typo is shown to the reader')
  check(marketNote('profile map point is nearest to Walland, TN, searched Knoxville, Tennessee') === 'Profile map point is nearest to Walland, TN, searched Knoxville, Tennessee.', 'a typed city that differs from the map point is shown')
  check(marketNote('website lookup: the search failed; the business is searched by name instead') === null, 'an internal lookup warning stays in the log')
  check(marketNote('no Google location name for "Paris"') === null, 'another internal warning stays in the log')
}

async function main(): Promise<number> {
  await typos()
  await ambiguous()
  await serviceArea()
  marketNotes()
  await passThrough()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
