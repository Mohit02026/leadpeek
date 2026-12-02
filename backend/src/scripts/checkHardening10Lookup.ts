import { parseRunConfig } from '../report/run/config'
import { lookupBusinessByUrl } from '../report/run/mapsLookup'
import type { MapsRunner, MapsRunResult } from '../report/run/mapsLookup'
import { identifyCompany, locate, NO_PROFILE, NO_PROFILE_NO_CITY } from '../report/run/setup'
import { readSiteIdentity } from '../report/run/siteIdentity'
import { registrableOf } from '../report/run/siteNames'
import type { SiteHints } from '../report/run/siteNames'
import type { RunSession } from '../report/run/session'
import type { Getter } from '../report/collect/website/http'

// Usage: npx tsx src/scripts/checkHardening10Lookup.ts   (run from backend/)
// Offline. A site typed alone (no city, no name) whose bare-domain Maps search finds nothing: the business is searched by names and
// phones read from its own home page, at most 3 extra searches, and a place is taken only on its website or its phone.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const HOST = 'bbhoneybeeremoval.com'
const URL = `https://${HOST}`
const TOKEN = 'offline-test'
const CID = '5555555555555555555'
const GOOGLE_NAME = "Bee Buster's Honey Bee Removal"
const PHONE = '(865) 229-4667'

// Shapes taken from the saved Apify answers of the real bbhoneybeeremoval.com run.
const bee = (extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ title: GOOGLE_NAME, website: `https://${HOST}/`, phone: PHONE, address: null, city: null, state: null, cid: CID, placeId: 'ChIJbee', categoryName: 'Beekeeper', ...extra })
const beezy = { title: 'Beezy Beez Honey (beezy brew)', website: 'http://www.newyorkrawhoney.com/', phone: '(917) 830-0103', city: 'Staten Island', state: 'New York', cid: '1' }
const arnold = { title: 'Arnold Honeybee Services', website: 'http://www.arnoldhoneybeeservices.com/', phone: '(865) 693-9381', city: 'Knoxville', state: 'Tennessee', cid: '2' }
const unrelated = [beezy, arnold]

const page = (title: string, extraBody = ''): string =>
  `<html><head><title>\n  ${title}\n</title></head><body><nav><a href="tel:8652294667">Call 865-229-4667</a></nav>
   <h1>Expert Honey Bee<br>Rescue &amp; Relocation.</h1>${extraBody}<footer><a href="tel:4044836216">404-483-6216</a></footer></body></html>`
const serving = (html: string): Getter => async url => ({ url, finalUrl: url, httpStatus: 200, contentType: 'text/html', bytes: Buffer.from(html, 'utf8'), failure: null })
const direct = { railway: false, apifyToken: '' }

function runner(byQuery: Record<string, unknown[]>, log: string[]): MapsRunner {
  return async q => { log.push(q); return { ok: true, items: byQuery[q] ?? unrelated } }
}

interface Recorded { tool: string; args: Record<string, unknown> }
function stubSession(calls: Recorded[], local: Array<{ ok: boolean; error: string | null }>): RunSession {
  const profile = { title: GOOGLE_NAME, cid: CID, address: null, phone: PHONE, domain: HOST, category: 'Beekeeper', latitude: 35.9, longitude: -83.9, check_url: `https://maps.google.com/?cid=${CID}` }
  const session = {
    now: () => '2026-12-01T00:00:00.000Z',
    callStructured: async (tool: string, args: Record<string, unknown>) => {
      calls.push({ tool, args })
      return tool === 'search_serp_locations'
        ? { structured: { locations: [{ locationName: 'Knoxville,Tennessee,United States', locationCode: 1026, locationType: 'City' }] } }
        : { structured: { profile: args.cid ? profile : null } }
    },
    responses: (tool: string) => calls.filter(c => c.tool === tool).map(c => ({ ...c, result: { structured: { profile: { cid: CID, url: `https://${HOST}/` } } } })),
    recordLocal: (_t: string, _a: unknown, _s: string, ok: boolean, error: string | null) => { local.push({ ok, error }) },
  }
  return session as unknown as RunSession
}

async function homeHints(): Promise<void> {
  out('\nA. names and phones read from the home page')
  const real = await readSiteIdentity(`${URL}/`, { get: serving(page("Bee Buster's | Expert Honey Bee Removal")), ...direct })
  check(!!real?.hints && real.hints.names.includes("Bee Buster's") && real.hints.names.includes('Expert Honey Bee Removal'), 'the title is split on | into brand and service', JSON.stringify(real?.hints.names))
  check(real?.hints.names.some(n => /Rescue & Relocation/.test(n)) === true, 'the visible h1 is a candidate, tags and entities removed', JSON.stringify(real?.hints.names))
  check(JSON.stringify(real?.hints.phones) === JSON.stringify(['8652294667', '4044836216']), 'phones on the page are kept as 10 digits, in page order', JSON.stringify(real?.hints.phones))
  const junk = await readSiteIdentity(`${URL}/`, { get: serving(page(`${GOOGLE_NAME} | Home - Knoxville TN`)), ...direct })
  check(junk?.hints.names[0] === GOOGLE_NAME && !junk.hints.names.includes('Home') && !junk.hints.names.includes('Knoxville TN'), 'a generic word and a city-and-state tail are not names', JSON.stringify(junk?.hints.names))
  const ld = await readSiteIdentity(`${URL}/`, { get: serving(page('Welcome', '<script type="application/ld+json">{"@type":"LocalBusiness","name":"Bee Busters of Knoxville"}</script>')), ...direct })
  check(ld?.hints.names[0] === 'Bee Busters of Knoxville', 'the JSON-LD business name comes first', JSON.stringify(ld?.hints.names))
  check(registrableOf('www.a.co.uk') === 'a.co.uk' && registrableOf('book.shop.example.com') === 'example.com', 'registrable domain keeps co.uk style endings whole')
}

const hints = (names: string[], phones: string[] = ['8652294667']): SiteHints => ({ names, phones })

async function foundByName(): Promise<void> {
  out('\nB. (a) the bare domain finds unrelated places, the home page title names the business')
  const log: string[] = []
  const r = runner({ [HOST]: unrelated, 'Expert Honey Bee Removal': unrelated, [GOOGLE_NAME]: [beezy, bee()] }, log)
  const got = await lookupBusinessByUrl(URL, { token: TOKEN, name: 'Expert Honey Bee Removal', run: r, hints: hints([GOOGLE_NAME, 'Expert Honey Bee Removal']) })
  check(got.business?.cid === CID && got.business.name === GOOGLE_NAME, 'found by the name read from the home page', got.business?.name ?? 'null')
  check(log.join(' | ') === `${HOST} | Expert Honey Bee Removal | ${GOOGLE_NAME}`, 'calls: host, site name, then the home page title name (3 searches, 1 extra)', log.join(' | '))
  const viaSiteOnly = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({ [GOOGLE_NAME]: [bee()] }, []), hints: hints([GOOGLE_NAME]) })
  check(viaSiteOnly.business?.cid === CID, 'with no name known the extra search still runs', viaSiteOnly.business?.cid ?? 'null')
  const city = await lookupBusinessByUrl(URL, { token: TOKEN, city: 'Knoxville', run: runner({ [`${GOOGLE_NAME} Knoxville`]: [bee({ city: 'Knoxville' })] }, []), hints: hints([GOOGLE_NAME]) })
  check(city.business?.cid === CID, 'a city read from the site goes into the extra search')
}

async function wholeFlow(): Promise<void> {
  out('\nC. whole path: identify, locate, pinned by cid')
  const log: string[] = []
  const calls: Recorded[] = []
  const given = parseRunConfig({ company: { name: 'bbhoneybeeremoval', url: URL }, locations: [] })
  const id = await identifyCompany(given, { get: serving(page("Bee Buster's | Expert Honey Bee Removal")), ...direct })
  check(!!id.hints && id.hints.names[0] === "Bee Buster's", 'identify hands the hints on when neither a name nor a city was typed')
  const r = runner({ [PHONE]: [bee()] }, log)
  const located = await locate(id.config, stubSession(calls, []), { mapsToken: TOKEN, mapsRunner: r, ...(id.hints ? { hints: id.hints } : {}) })
  check(located.foundByWebsite && located.config.company.name === GOOGLE_NAME, 'found; the Google name is the company name', located.config.company.name)
  check(calls.some(c => c.tool === 'get_business_profile' && c.args.cid === CID), 'the profile is pinned by the cid')
  check(log.join(' | ') === `${HOST} | Expert Honey Bee Removal | Bee Buster's | ${PHONE}`, 'Maps searches: host, site name, home page name, phone (2 extra)', log.join(' | '))
}

async function foundByPhone(): Promise<void> {
  out('\nD. (b) the phone finds it when the name differs')
  const log: string[] = []
  const place = bee({ title: 'Honeybee Rescue LLC', website: 'https://facebook.com/honeybeerescue' })
  const got = await lookupBusinessByUrl(URL, { token: TOKEN, name: 'Expert Honey Bee Removal', run: runner({ [PHONE]: [place] }, log), hints: hints(["Bee Buster's", 'Expert Honey Bee Removal']) })
  check(got.business?.cid === CID, 'accepted on the phone alone (last 10 digits)', got.business?.name ?? 'null')
  check(log.join(' | ') === `${HOST} | Expert Honey Bee Removal | Bee Buster's | ${PHONE}`, 'the name search comes before the phone search', log.join(' | '))
  const intl = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({ [PHONE]: [bee({ website: 'https://x.com', phone: '+1 865-229-4667' })] }, []), hints: hints([], ['8652294667']) })
  check(intl.business?.cid === CID, 'a +1 number matches on its last 10 digits')
}

async function nothingFound(): Promise<void> {
  out('\nE. (c) nothing matches: the error says what to add, at most 3 extra searches')
  const log: string[] = []
  const many = hints(['Name One', 'Name Two', 'Name Three', 'Name Four'], ['8652294667', '4044836216', '8655550101'])
  const got = await lookupBusinessByUrl(URL, { token: TOKEN, name: 'Expert Honey Bee Removal', run: runner({}, log), hints: many })
  check(got.business === null && got.failure === null && !got.ambiguous, 'no business, no failure')
  check(log.length === 2 + 3, 'host + site name + exactly 3 extra searches', String(log.length))
  const calls: Recorded[] = []
  const given = parseRunConfig({ company: { name: 'bbhoneybeeremoval', url: URL }, locations: [] })
  const id = await identifyCompany(given, { get: serving(page("Bee Buster's | Expert Honey Bee Removal")), ...direct })
  const msg = await locate(id.config, stubSession(calls, []), { mapsToken: TOKEN, mapsRunner: runner({}, []), ...(id.hints ? { hints: id.hints } : {}) }).then(() => '', (e: unknown) => (e instanceof Error ? e.message : String(e)))
  check(/city/i.test(msg) && /business name/i.test(msg) && /Google Maps link/i.test(msg), 'the message asks for a city, the business name or a Google Maps link', msg)
  check(msg.includes(HOST) && msg.includes("Bee Buster's") && msg.includes(PHONE), 'the message lists what was searched', msg)
  check(msg !== NO_PROFILE && msg !== NO_PROFILE_NO_CITY, 'it is not the old generic text')
  const failing: MapsRunner = async (): Promise<MapsRunResult> => ({ ok: false, reason: 'the run ended as FAILED' })
  const flog: string[] = []
  const bad = await lookupBusinessByUrl(URL, { token: TOKEN, name: 'Expert Honey Bee Removal', run: async q => { flog.push(q); return q === HOST || q === 'Expert Honey Bee Removal' ? { ok: true, items: [] } : failing(q) }, hints: many })
  check(bad.business === null && flog.length === 2 + 3 && bad.failure !== null, 'failed extra searches are not retried and the failure is reported', `${flog.length} searches, ${bad.failure ?? 'no failure'}`)
}

async function keepsToday(): Promise<void> {
  out('\nF. (d) a typed city or name keeps today\'s behaviour')
  const typedName = await identifyCompany(parseRunConfig({ company: { name: 'Bee Busters', url: URL }, locations: [] }), { get: serving(page('Bee Buster')), ...direct })
  check(typedName.hints === undefined, 'a typed name: no hints')
  const typedCity = await identifyCompany(parseRunConfig({ company: { name: 'bbhoneybeeremoval', url: URL }, locations: [{ city: 'Knoxville', region: 'Tennessee' }] }), { get: serving(page("Bee Buster's | Expert Honey Bee Removal")), ...direct })
  check(typedCity.hints === undefined, 'a typed city: no hints')
  const log: string[] = []
  const none = await lookupBusinessByUrl(URL, { token: TOKEN, name: 'Expert Honey Bee Removal', city: 'Knoxville', run: runner({}, log) })
  check(none.business === null && log.join(' | ') === `${HOST} | Expert Honey Bee Removal Knoxville`, 'without hints: the host search and the name-and-city search only', log.join(' | '))
  const located = await locate(typedCity.config, stubSession([], []), { mapsToken: TOKEN, mapsRunner: runner({}, []) }).then(() => '', (e: unknown) => (e instanceof Error ? e.message : String(e)))
  check(located === NO_PROFILE, 'typed city and nothing found: the old error text', located)
  const noWebsiteLog: string[] = []
  const bare = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({}, noWebsiteLog) })
  check(bare.business === null && noWebsiteLog.length === 1 && bare.searched === undefined, 'no hints and no name: one search, as before')
}

async function rejects(): Promise<void> {
  out('\nG. (e) and (f) never accepted on a resemblance; branches and ambiguity as before')
  const lookalike = bee({ website: 'https://beebusterspest.com', phone: '(865) 111-2222', cid: '9' })
  const log: string[] = []
  const got = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({ [GOOGLE_NAME]: [lookalike], [PHONE]: [lookalike] }, log), hints: hints([GOOGLE_NAME]) })
  check(got.business === null, 'same name, another website and another phone: rejected')
  const noSite = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({ [GOOGLE_NAME]: [bee({ website: null, phone: null, cid: '8' })] }, []), hints: hints([GOOGLE_NAME]) })
  check(noSite.business === null, 'a place with no website and no phone is not taken on its name')
  const sub = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({ [GOOGLE_NAME]: [bee({ website: 'https://book.bbhoneybeeremoval.com/' })] }, []), hints: hints([GOOGLE_NAME]) })
  check(sub.business?.cid === CID, 'a sub-domain of the site is the site')
  const other = await lookupBusinessByUrl('https://acme.co.uk', { token: TOKEN, run: runner({ Acme: [bee({ website: 'https://other.co.uk' })] }, []), hints: { names: ['Acme'], phones: [] } })
  check(other.business === null, 'two .co.uk sites are not one site')
  const two = [bee({ city: 'Knoxville' }), bee({ city: 'Nashville', cid: '6' })]
  const amb = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({ [GOOGLE_NAME]: two }, []), hints: hints([GOOGLE_NAME]) })
  check(amb.business === null && amb.ambiguous, 'two branches left and no city: none chosen (existing ambiguity rule)')
  const byCity = await lookupBusinessByUrl(URL, { token: TOKEN, city: 'Nashville', run: runner({ [`${GOOGLE_NAME} Nashville`]: two }, []), hints: hints([GOOGLE_NAME]) })
  check(byCity.business?.cid === '6', 'the city picks its own branch')
}

// Production: a Google search page was pasted as the profile link; the run kept it, skipped the website lookup and ended with "no profile found".
async function unreadableLink(): Promise<void> {
  out('\nG. a link that names no profile is ignored, so the website lookup still runs')
  const search = 'https://www.google.com/search?q=bbhoneybeeremoval+in+knoxville&oq=x&sourceid=chrome'
  const given = parseRunConfig({ company: { name: 'bbhoneybeeremoval', url: URL }, locations: [{ profileUrl: search }] })
  const id = await identifyCompany(given, { get: serving(page("Bee Buster's | Expert Honey Bee Removal")), ...direct })
  check(!id.config.locations.some(l => l.profileUrl) && !!id.hints, 'the search link is dropped and the home-page hints are handed on', JSON.stringify(id.config.locations))
  check(!!id.caveat && /not a Google Business Profile link/.test(id.caveat), 'the report says the link was ignored', id.caveat ?? 'null')
  const typed = parseRunConfig({ company: { name: 'Bee Busters', url: URL }, locations: [{ city: 'Knoxville', profileUrl: search }] })
  const kept = await identifyCompany(typed, { get: serving(page('Bee Buster')), ...direct })
  check(kept.config.locations.length === 1 && kept.config.locations[0].city === 'Knoxville' && !kept.config.locations[0].profileUrl, 'a typed city on the same location is kept')
  const good = 'https://www.google.com/maps/place/Bee+Busters/@35.9,-83.9,17z/data=!3m1!4b1!4m6!3m5!1s0x1a100fa8624d481:0xbc2e8032b12426c7'
  const real = await identifyCompany(parseRunConfig({ company: { name: 'Bee Busters', url: URL }, locations: [{ profileUrl: good }] }), { get: serving(page('Bee Buster')), ...direct })
  check(real.config.locations[0]?.profileUrl === good && real.caveat === null, 'a real profile link is untouched and gets no note', real.caveat ?? 'null')
}

async function main(): Promise<number> {
  await homeHints()
  await unreadableLink()
  await foundByName()
  await wholeFlow()
  await foundByPhone()
  await nothingFound()
  await keepsToday()
  await rejects()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
