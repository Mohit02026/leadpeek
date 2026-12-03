import type { ToolSession } from '../report/collect/context'
import { pickCity, resolveLocations } from '../report/collect/locations'
import type { LocationInput } from '../report/collect/locations'

// Usage: npx tsx src/scripts/checkHardening3Gbp.ts
// Offline. Profile lookup hardening: the entered city must agree with the profile's, a link with no cid falls back to a
// name search, names compare across spacing and accents, and a given state is never ignored when picking a Google city.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const NOW = '2026-11-16T00:00:00.000Z'
const COMPANY = { name: 'Glow MedSpa', url: 'https://glowmedspa.com' }

interface ProfileSpec { title: string; cid: string; city: string; domain?: string; phone?: string; address?: string }
const profile = (p: ProfileSpec): unknown => ({
  title: p.title, cid: p.cid, address: p.address ?? `1 Main St, ${p.city}, TX 77001`, address_info: { city: p.city, region: 'Texas', country_code: 'US' },
  phone: p.phone ?? null, domain: p.domain ?? null, category: 'Med spa', latitude: 30, longitude: -95, check_url: `https://maps.google.com/?cid=${p.cid}`,
})

function session(reply: unknown, calls: Array<Record<string, unknown>>): ToolSession {
  return {
    async callStructured(name, args) {
      if (name === 'get_business_profile') { calls.push(args); return { text: '', structured: { profile: reply } } }
      const city = String(args.query).split(',')[0]
      return { text: '', structured: { locations: [{ locationName: `${city},Texas,United States`, locationCode: 1, locationType: 'City' }] } }
    },
  }
}

async function run(reply: unknown, locations: LocationInput[], calls: Array<Record<string, unknown>> = []): ReturnType<typeof resolveLocations> {
  return resolveLocations({ session: session(reply, calls), now: () => NOW, googleCities: [] }, { company: COMPANY, locations })
}

async function cityGuard(): Promise<void> {
  out('\nF1: the entered city must agree with the profile city')
  const dallas = profile({ title: 'Glow Med Spa', cid: '111', city: 'Dallas', domain: 'glowmedspa.com' })
  const wrong = await run(dallas, [{ name: 'Glow Med Spa', city: 'Houston' }])
  const item = wrong.items[0]
  check(item.state !== 'resolved', 'a Dallas profile is not adopted for a Houston row', item.state)
  check(item.state !== 'resolved' && 'reason' in item && item.reason.includes('Dallas'), 'the reason names the profile city', item.state !== 'resolved' && 'reason' in item ? item.reason : '')
  const same = await run(profile({ title: 'Glow Med Spa', cid: '112', city: 'Houston', domain: 'glowmedspa.com' }), [{ name: 'Glow Med Spa', city: ' houston ' }])
  check(same.items[0].state === 'resolved', 'the same city in another case or spacing is accepted')
  const none = await run(dallas, [{ name: 'Glow Med Spa' }])
  check(none.items[0].state === 'resolved', 'no city entered: the profile city is used')
  const phone = await run(profile({ title: 'Glow Med Spa', cid: '113', city: 'Katy', phone: '(713) 783-2000' }), [{ name: 'Glow Med Spa', city: 'Houston', phone: '713-783-2000' }])
  check(phone.items[0].state === 'resolved', 'a phone match settles identity even when the suburb differs')
}

async function linkWithoutCid(): Promise<void> {
  out('\nF4: a profile link with no cid falls back to a name search')
  const calls: Array<Record<string, unknown>> = []
  const named = await run(profile({ title: 'Glow Med Spa', cid: '114', city: 'Houston', domain: 'glowmedspa.com' }), [{ profileUrl: 'https://www.google.com/maps/place/Glow+Med+Spa/@29.7,-95.4,17z/', city: 'Houston' }], calls)
  check(named.items[0].state === 'resolved', 'a /maps/place/ link is searched by the place name in it', named.items[0].state)
  check(String(calls[0]?.businessName ?? '').includes('Glow Med Spa'), 'the search uses the name from the link', JSON.stringify(calls[0]))
  const short: Array<Record<string, unknown>> = []
  const shortLink = await run(profile({ title: 'Glow Med Spa', cid: '115', city: 'Houston', domain: 'glowmedspa.com' }), [{ profileUrl: 'https://maps.app.goo.gl/AbC123', city: 'Houston' }], short)
  check(shortLink.items[0].state === 'resolved' && String(short[0]?.businessName ?? '').includes('Glow MedSpa'), 'a short link with no name searches by the company name and city', JSON.stringify(short[0]))
}

async function names(): Promise<void> {
  out('\nF5: names compare across spacing and accents')
  const spaced = await run(profile({ title: 'Glow Med Spa', cid: '116', city: 'Houston', domain: 'other.com' }), [{ name: 'Glow MedSpa', city: 'Houston' }])
  check(spaced.items[0].state === 'resolved', '"Glow MedSpa" matches Google\'s "Glow Med Spa"', spaced.items[0].state)
  const other = await run(profile({ title: 'Houston Dental Care', cid: '117', city: 'Houston', domain: 'other.com' }), [{ name: 'Glow MedSpa', city: 'Houston' }])
  check(other.items[0].state !== 'resolved', 'an unrelated business with another website is still rejected')
  const list = [{ locationName: 'Malaga,Andalusia,Spain', locationCode: 9, locationType: 'City' }]
  check(pickCity(list, 'Málaga', null)?.code === 9, 'an accented city matches the unaccented Google name')
}

function states(): void {
  out('\nF8: a given state is never ignored')
  const missouri = [{ locationName: 'Springfield,Missouri,United States', locationCode: 1, locationType: 'City' }]
  check(pickCity(missouri, 'Springfield', 'Texas') === null, 'one city of another state is not taken when a state was given')
  check(pickCity(missouri, 'Springfield', 'TX') === null, 'an abbreviation of another state is not taken either')
  const two = [...missouri, { locationName: 'Springfield,Illinois,United States', locationCode: 2, locationType: 'City' }]
  check(pickCity(two, 'Springfield', 'IL')?.code === 2, '"IL" matches Illinois')
  check(pickCity(missouri, 'Springfield', null)?.code === 1, 'no state given: the only city is taken')
  check(pickCity([{ locationName: 'Dallas,Texas,United States', locationCode: 3, locationType: 'City' }], 'Dallas', 'TX')?.code === 3, '"TX" matches Texas')
}

async function main(): Promise<number> {
  await cityGuard()
  await linkWithoutCid()
  await names()
  states()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
