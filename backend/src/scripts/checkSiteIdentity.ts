import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { NO_PROFILE, NO_PROFILE_NO_CITY, identifyCompany, locate } from '../report/run/setup'
import { runReport } from '../report/run/runReport'
import { readSiteIdentity } from '../report/run/siteIdentity'
import type { Getter } from '../report/collect/website/http'

// Usage: npx ts-node --transpile-only src/scripts/checkSiteIdentity.ts
// Offline: saved golden homepages through an injected getter, and a stub session. No network, no OpenSEO, no Apify.

const GOLDEN = path.resolve(process.cwd(), '../research/pitch-pipeline/golden')
const SITES = ['juanandonlyplumber.com', 'www.trianglecrc.com', 'www.conwayelectric.com', 'columbuspregnancymassage.com'] as const
const NO_NAME = 'Add the business name and city so the Google profile can be found.'
const CAVEAT_BOTH = 'The business name and city were read from the website because none were entered.'
const CAVEAT_NAME = 'The business name was read from the website because none was entered.'
const CAVEAT_CITY = 'The city was read from the website because none was entered.'
const JUAN = { company: 'juanandonlyplumber', url: 'https://juanandonlyplumber.com' }

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? `  (${note})` : ''}`) }
const tmp = (name: string): string => fs.mkdtempSync(path.join(os.tmpdir(), `lp-identity-${name}-`))
const direct = { railway: false, apifyToken: '' }

const homeHtml = (host: string): string => fs.readFileSync(path.join(GOLDEN, host, 'pages', '01-home.html'), 'utf8')
const serving = (html: string): Getter => async url => ({ url, finalUrl: url, httpStatus: 200, contentType: 'text/html', bytes: Buffer.from(html, 'utf8'), failure: null })
const refusing: Getter = async url => ({ url, finalUrl: url, httpStatus: null, contentType: '', bytes: Buffer.alloc(0), failure: 'the server reset the connection (ECONNRESET)' })

// A session that answers the two profile tools with "no profile" and records each tool it was asked for.
function stubSession(dir: string, seen: string[]): RunSession {
  const transport: Transport = async tool => {
    seen.push(tool)
    if (tool === 'get_business_profile') return { text: '{}', structured: { profile: null } }
    if (tool === 'search_serp_locations') return { text: '{}', structured: { locations: [] } }
    throw new Error(`tool ${tool} must not be reached in this check`)
  }
  return new RunSession({ runDir: dir, transport, projectId: 'proj-identity', maxCalls: 20 })
}

async function goldenSites(): Promise<void> {
  out('\nA. homepage identity, saved golden homes')
  for (const host of SITES) {
    const id = await readSiteIdentity(`https://${host.replace(/^www\./, '')}/`, { get: serving(homeHtml(host)), ...direct })
    out(`     ${host}: ${JSON.stringify(id)}`)
    check(id !== null && id.source === 'direct' && !!id.name, `${host}: a name is read`, id?.name ?? 'none')
  }
  const juan = await readSiteIdentity(`${JUAN.url}/`, { get: serving(homeHtml('juanandonlyplumber.com')), ...direct })
  check(juan?.name === 'Juan & Only Plumber', 'juan: brand read, the placeholder JSON-LD name is rejected', juan?.name ?? 'none')
  // The only address on this homepage is the placeholder "123 Main Street" (hardFacts drops it), so no city is read.
  check(juan?.city === null && juan?.phone === '5129365200', 'juan: no city invented from the placeholder address; phone read', `${juan?.city}, ${juan?.phone}`)
  const down = await readSiteIdentity(`${JUAN.url}/`, { get: refusing, ...direct })
  check(down === null, 'a refused homepage gives no identity (null)')
}

async function blankAndEntered(): Promise<void> {
  out('\nB. blank and entered names')
  const get = serving(homeHtml('juanandonlyplumber.com'))
  const blank = parseRunConfig({ company: { name: JUAN.company, url: JUAN.url }, locations: [] })
  const got = await identifyCompany(blank, { get, ...direct })
  check(got.config.company.name === 'Juan & Only Plumber' && got.failure === null, 'blank name: domain stem replaced by the homepage name')
  check(got.config.locations.length === 1 && got.config.locations[0].phone === '5129365200' && got.config.locations[0].city === undefined, 'blank name: one location built from the homepage phone (no city on the page)', JSON.stringify(got.config.locations))
  check(got.caveat === CAVEAT_NAME, 'blank name: caveat says only the name was read')
  const cityGet = serving(homeHtml('columbuspregnancymassage.com'))
  const columbus = await identifyCompany(parseRunConfig({ company: { name: 'columbuspregnancymassage', url: 'https://columbuspregnancymassage.com' }, locations: [] }), { get: cityGet, ...direct })
  check(columbus.config.locations[0]?.city === 'Columbus' && columbus.config.locations[0]?.region === 'Ohio', 'blank name, site with a city: location built with city and region', JSON.stringify(columbus.config.locations[0]))
  check(columbus.caveat === CAVEAT_BOTH && columbus.config.company.name.startsWith('Columbus Pregnancy Massage'), 'blank name, site with a city: caveat says name and city were read')
  const entered = parseRunConfig({ company: { name: 'Juan & Only Plumber', url: JUAN.url }, locations: [] })
  const kept = await identifyCompany(entered, { get, ...direct })
  check(kept.config.company.name === 'Juan & Only Plumber' && kept.config.locations.length === 1, 'entered name: name left as typed, phone location still read')
  check(kept.caveat === null, 'entered name, no city on the page: no caveat about a city')
  const withLoc = parseRunConfig({ company: { name: 'Glow MedSpa', url: 'https://glowmedspa.com' }, locations: [{ city: 'Houston', region: 'Texas' }] })
  const same = await identifyCompany(withLoc, { get: refusing, ...direct })
  check(same.config === withLoc && same.caveat === null && same.failure === null, 'name and location entered: config untouched, no read')
}

async function nullIdentity(): Promise<void> {
  out('\nC. null identity, early failure')
  const cfg = parseRunConfig({ company: { name: JUAN.company, url: JUAN.url }, locations: [] })
  const got = await identifyCompany(cfg, { get: refusing, ...direct })
  check(got.failure === NO_NAME, 'domain name, no identity, no location: fails early with the plain message', got.failure ?? 'no failure')
  const withCity = parseRunConfig({ company: { name: JUAN.company, url: JUAN.url }, locations: [{ city: 'Austin', region: 'Texas' }] })
  const cityOnly = await identifyCompany(withCity, { get: refusing, ...direct })
  check(cityOnly.failure === NO_NAME, 'domain name is never searched on its own: a city alone does not pass', cityOnly.failure ?? 'no failure')
}

async function locateWith(config: RunConfig): Promise<{ seen: string[]; meta: number; resolved: number; error: string | null }> {
  const seen: string[] = []
  try {
    const located = await locate(config, stubSession(tmp('locate'), seen))
    return { seen, meta: located.meta.length, resolved: located.resolved.length, error: null }
  } catch (e) {
    return { seen, meta: 0, resolved: 0, error: e instanceof Error ? e.message : String(e) }
  }
}

async function allowNoProfileTests(): Promise<void> {
  out('\nD. allowNoProfile')
  const base = { company: { name: 'Juan & Only Plumber', url: JUAN.url }, locations: [{ city: 'Round Rock', region: 'Texas' }] }
  const off = await locateWith(parseRunConfig(base))
  check(off.error === NO_PROFILE, 'default (false): no profile fails with the plain message', off.error ?? 'no error')
  const on = await locateWith(parseRunConfig({ ...base, allowNoProfile: true }))
  check(on.error === null && on.meta === 1 && on.resolved === 0, 'true: the city-only location is kept, as before', on.error ?? `${on.meta} location(s)`)
  const seen: string[] = []
  const dir = tmp('run-off')
  const result = await runReport(parseRunConfig({ company: { name: JUAN.company, url: JUAN.url }, locations: [] }), {
    session: stubSession(dir, seen), runDir: dir, get: serving(homeHtml('juanandonlyplumber.com')), openLinks: null, skipRender: true, runDate: '2026-11-16',
  })
  check(result.status === 'failed' && result.reason === NO_PROFILE_NO_CITY, 'runReport with no profile and no city: status failed asking for the city', result.status)
  check(seen.length > 0 && seen.every(t => t === 'get_business_profile' || t === 'search_serp_locations'), 'runReport with no profile: no OpenSEO stage after the profile lookup', seen.join(','))
}

async function main(): Promise<number> {
  await goldenSites()
  await blankAndEntered()
  await nullIdentity()
  await allowNoProfileTests()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
