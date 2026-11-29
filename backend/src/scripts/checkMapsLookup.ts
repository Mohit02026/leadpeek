import 'dotenv/config'
import { parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { findBusinessByUrl, hostOf } from '../report/run/mapsLookup'
import type { MapsRunner } from '../report/run/mapsLookup'
import { FOUND_BY_WEBSITE, MAPS_TOOL, NO_PROFILE, NO_PROFILE_NO_CITY, locate } from '../report/run/setup'
import type { RunSession } from '../report/run/session'
import { planRun } from '../report/run/estimate'

// Usage: npx ts-node --transpile-only src/scripts/checkMapsLookup.ts [--live]
// Offline by default: an injected runner and a stub session (no network). --live makes ONE lookup per site
// with APIFY_API_TOKEN from .env and prints name, city, cid and phone (never the token).

let failed = 0
const check = (ok: boolean, label: string, detail = ''): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${detail ? ` (${detail})` : ''}`)
  if (!ok) failed++
}

const NOW = '2026-11-16T00:00:00.000Z'
const URL = 'https://juanandonlyplumber.com'
const CID = '9038653525564179320'
const TOKEN = 'offline-test'

const JUAN = {
  title: 'Juan & Only Plumber', website: 'http://www.juanandonlyplumber.com/', phone: '(512) 222-7311',
  address: '1834 Ferguson Ln unit 1000, Austin, TX 78754', city: 'Austin', state: 'Texas', postalCode: '78754',
  cid: CID, placeId: 'ChIJtest', totalScore: 4.9, reviewsCount: 491, categoryName: 'Plumber',
}

const PROFILE = {
  title: 'Juan & Only Plumber', cid: CID, address: JUAN.address, address_info: { city: 'Austin', region: 'Texas', country_code: 'US' },
  phone: JUAN.phone, domain: 'juanandonlyplumber.com', category: 'Plumber', rating: { value: 4.9, votes_count: 491 },
  latitude: 30.3, longitude: -97.7, check_url: `https://maps.google.com/?cid=${CID}`,
}

function runnerFor(byQuery: Record<string, unknown[]>, log: string[]): MapsRunner {
  return async query => {
    log.push(query)
    return { ok: true, items: byQuery[query] ?? [] }
  }
}

interface Recorded { tool: string; args: Record<string, unknown>; result: { structured: unknown } }
interface Local { tool: string; query: unknown; ok: boolean; error: string | null }

// Replays a profile (or none) for get_business_profile and one Google city name for search_serp_locations.
function stubSession(profile: unknown): { session: RunSession; calls: Recorded[]; local: Local[] } {
  const calls: Recorded[] = []
  const local: Local[] = []
  const reply = (tool: string): { structured: unknown } => (tool === 'search_serp_locations'
    ? { structured: { locations: [{ locationName: 'Austin,Texas,United States', locationCode: 1026, locationType: 'City' }] } }
    : { structured: { profile } })
  const session = {
    now: () => NOW,
    callStructured: async (tool: string, args: Record<string, unknown>) => {
      const result = reply(tool)
      calls.push({ tool, args, result })
      return result
    },
    responses: (tool: string) => calls.filter(c => c.tool === tool),
    recordLocal: (tool: string, args: Record<string, unknown>, _startedAt: string, ok: boolean, error: string | null) => {
      local.push({ tool, query: args.query, ok, error })
    },
  }
  return { session: session as unknown as RunSession, calls, local }
}

async function findTests(): Promise<void> {
  const log: string[] = []
  const hit = await findBusinessByUrl(URL, { token: TOKEN, run: runnerFor({ 'juanandonlyplumber.com': [JUAN] }, log) })
  check(hit?.cid === CID && hit.name === 'Juan & Only Plumber' && hit.city === 'Austin' && hit.region === 'Texas' && hit.rating === 4.9,
    'domain match accepted', hit?.name ?? 'null')
  check(log.join('|') === 'juanandonlyplumber.com', 'the first search is the bare host', log.join('|'))

  const wrongLog: string[] = []
  const wrong = await findBusinessByUrl(URL, { token: TOKEN, run: runnerFor({ 'juanandonlyplumber.com': [{ ...JUAN, website: 'https://juanplumbing.net', cid: '1' }] }, wrongLog) })
  check(wrong === null && wrongLog.length === 1, 'a result for a different website is rejected')

  const first = await findBusinessByUrl(URL, { token: TOKEN, run: runnerFor({ 'juanandonlyplumber.com': [{ ...JUAN, website: 'https://other.com', cid: '1' }, { ...JUAN, cid: '2' }] }, []) })
  check(first?.cid === '2', 'a non-matching first result is not adopted', first?.cid ?? 'null')
}

async function nameFallbackTests(): Promise<void> {
  const log: string[] = []
  const named = { 'juanandonlyplumber.com': [], 'Juan & Only Plumber': [{ ...JUAN, website: 'https://www.juanandonlyplumber.com/contact', cid: '3' }] }
  const byName = await findBusinessByUrl(URL, { token: TOKEN, name: 'Juan & Only Plumber', run: runnerFor(named, log) })
  check(byName?.cid === '3' && log.length === 2, 'name fallback accepts a website-host match', `${log.length} searches`)

  const elsewhere = await findBusinessByUrl(URL, { token: TOKEN, name: 'Juan & Only Plumber', run: runnerFor({ 'Juan & Only Plumber': [{ ...JUAN, website: 'https://elsewhere.com', cid: '4' }] }, []) })
  check(elsewhere === null, 'name fallback rejects a different website')

  // The name search carries the entered city, so Google ranks that city's listings first.
  const noSiteAustin = { 'Juan & Only Plumber Austin': [{ title: 'Juan & Only Plumber', cid: '5', city: 'Austin' }], 'Juan & Only Plumber Dallas': [{ title: 'Juan & Only Plumber', cid: '5', city: 'Austin' }] }
  const sameCity = await findBusinessByUrl(URL, { token: TOKEN, name: 'Juan & Only Plumber', city: 'Austin', run: runnerFor(noSiteAustin, []) })
  check(sameCity?.cid === '5', 'a place with no website needs the same name and city')
  const otherCity = await findBusinessByUrl(URL, { token: TOKEN, name: 'Juan & Only Plumber', city: 'Dallas', run: runnerFor(noSiteAustin, []) })
  check(otherCity === null, 'a place with no website in another city is rejected')
}

async function guardTests(): Promise<void> {
  const log: string[] = []
  const none = await findBusinessByUrl(URL, { token: '', run: runnerFor({ 'juanandonlyplumber.com': [JUAN] }, log) })
  check(none === null && log.length === 0, 'no token: null and the runner is not called')

  const failedRun = await findBusinessByUrl(URL, { token: TOKEN, run: async () => ({ ok: false, reason: 'the run ended as FAILED' }) })
  check(failedRun === null, 'a failed run gives null')

  const thrown = await findBusinessByUrl(URL, { token: TOKEN, run: async () => { throw new Error('network down') } })
  check(thrown === null, 'a thrown runner gives null, never an exception')

  const noCid = await findBusinessByUrl(URL, { token: TOKEN, run: runnerFor({ 'juanandonlyplumber.com': [{ title: 'Juan & Only Plumber', website: 'https://juanandonlyplumber.com' }] }, []) })
  check(noCid === null, 'an item without a cid is skipped')
  check(hostOf('HTTPS://WWW.Juan.com:8080/path?x=1') === 'juan.com' && hostOf(' juanandonlyplumber.com ') === 'juanandonlyplumber.com', 'host of a URL or bare domain')
}

const cfg = (company: string, locations: unknown[]): RunConfig => parseRunConfig({ company: { name: company, url: URL }, locations })

async function setupTests(): Promise<void> {
  const runLog: string[] = []
  const withToken = runnerFor({ 'juanandonlyplumber.com': [JUAN] }, runLog)

  const s1 = stubSession(PROFILE)
  const cidRun = await locate(cfg('Juan & Only Plumber', []), s1.session, { mapsToken: TOKEN, mapsRunner: withToken })
  const usedCid = s1.calls.some(c => c.tool === 'get_business_profile' && c.args.cid === CID && c.args.businessName === undefined)
  check(usedCid && cidRun.resolved.length === 1 && cidRun.foundByWebsite, 'setup: the profile is looked up by cid', `${cidRun.resolved.length} resolved`)
  check(cidRun.config.locations[0]?.city === 'Austin' && cidRun.config.locations[0]?.phone === '(512) 222-7311', 'setup: blank city and phone are filled from the match')
  check(s1.local.some(l => l.tool === MAPS_TOOL && l.query === 'juanandonlyplumber.com' && l.ok), 'setup: the Apify call is recorded locally')
  check(FOUND_BY_WEBSITE.includes('website address'), 'setup: the caveat text is set')

  const s2 = stubSession(PROFILE)
  const domainName = await locate(cfg('juanandonlyplumber', []), s2.session, { mapsToken: TOKEN, mapsRunner: runnerFor({ 'juanandonlyplumber.com': [JUAN] }, []) })
  check(domainName.config.company.name === 'Juan & Only Plumber', 'setup: a domain-only name is replaced by the matched name')

  const s3 = stubSession(PROFILE)
  const entered: string[] = []
  await locate(cfg('Juan & Only Plumber', [{ name: 'Juan & Only Plumber', city: 'Austin' }]), s3.session, { mapsToken: TOKEN, mapsRunner: runnerFor({}, entered) })
  check(entered.length === 0 && !s3.calls.some(c => c.args.cid !== undefined), 'setup: an entered name is not overridden by the website lookup')
}

async function setupFallbackTests(): Promise<void> {
  const noToken = stubSession(PROFILE)
  const log: string[] = []
  const byName = await locate(cfg('Juan & Only Plumber', []), noToken.session, { mapsToken: '', mapsRunner: runnerFor({ 'juanandonlyplumber.com': [JUAN] }, log) })
  check(log.length === 0 && byName.resolved.length === 1 && !byName.foundByWebsite, 'setup: no token, the runner is not called and the name flow runs')
  check(noToken.calls.some(c => c.args.businessName === 'Juan & Only Plumber'), 'setup: no token, the profile is looked up by name')

  const miss = stubSession(null)
  let message = ''
  try {
    await locate(cfg('Juan & Only Plumber', []), miss.session, { mapsToken: TOKEN, mapsRunner: runnerFor({}, []) })
  } catch (e) {
    message = e instanceof Error ? e.message : String(e)
  }
  // A blank form has no city, so the answer asks for one; with a city entered the plain NO_PROFILE text applies.
  check(message === NO_PROFILE_NO_CITY, 'setup: no website match runs the name flow, then asks for the city')
  const withCity = stubSession(null)
  let cityMessage = ''
  try {
    await locate(cfg('Juan & Only Plumber', [{ city: 'Austin' }]), withCity.session, { mapsToken: TOKEN, mapsRunner: runnerFor({}, []) })
  } catch (e) {
    cityMessage = e instanceof Error ? e.message : String(e)
  }
  check(cityMessage === NO_PROFILE, 'setup: no website match with a city entered ends in NO_PROFILE')
  check(miss.calls.some(c => c.args.businessName === 'Juan & Only Plumber') && miss.local.some(l => l.tool === MAPS_TOOL && !l.ok), 'setup: the name flow ran and the miss is recorded')
}

function estimateTests(): void {
  const withoutLocations = planRun(cfg('Juan & Only Plumber', []), null)
  const step = withoutLocations.steps.find(s => s.tool === MAPS_TOOL)
  check(step !== undefined && step.calls === 0 && step.credits === 0, 'estimate: the Apify step is listed with no OpenSEO call')
  const named = planRun(cfg('Juan & Only Plumber', [{ name: 'Juan & Only Plumber' }]), null)
  check(!named.steps.some(s => s.tool === MAPS_TOOL), 'estimate: no Apify step when the location is named')
}

async function live(): Promise<void> {
  const token = process.env.APIFY_API_TOKEN ?? ''
  if (!token) { console.log('APIFY_API_TOKEN is not set: live check not run'); failed++; return }
  for (const url of ['https://juanandonlyplumber.com', 'https://numaspa.com']) {
    const b = await findBusinessByUrl(url, { token })
    console.log(b ? `${url}: name=${b.name} | city=${b.city} | cid=${b.cid} | phone=${b.phone}` : `${url}: no match`)
  }
}

async function main(): Promise<void> {
  await findTests()
  await nameFallbackTests()
  await guardTests()
  await setupTests()
  await setupFallbackTests()
  estimateTests()
  if (process.argv.includes('--live')) await live()
  console.log(failed === 0 ? 'all checks pass' : `${failed} check(s) failed`)
  if (failed > 0) process.exitCode = 1
}

void main()
