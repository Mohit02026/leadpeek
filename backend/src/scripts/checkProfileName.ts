import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { parseRunConfig } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { locate, NO_PROFILE } from '../report/run/setup'
import { makeContext } from '../report/run/setup'
import { cidFromLink } from '../report/collect/locations'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkProfileName.ts </dev/null
// Offline: a stub session answers the profile tool. The company name is the domain stem unless a Google profile names the business.

const TITLE = 'Newtown Termite & Pest Control'
const DOMAIN_NAME = 'newtownpestcontrol'
const URL_SITE = 'https://www.newtownpestcontrol.com'
const PROFILE_LINK = 'https://www.google.com/maps/place/Newtown+Termite+%26+Pest+Control/@40.2269598,-75.0722409,17z/data=!3m1!4b1!4m6!3m5!1s0x89c154952a31d209:0xb176656f90ef8934!8m2!3d40.2269598!4d-75.0722409!16s%2Fg%2F11c5_7fd1w'
const CID = cidFromLink(PROFILE_LINK) ?? ''

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? `  (${note})` : ''}`) }
const tmp = (name: string): string => fs.mkdtempSync(path.join(os.tmpdir(), `lp-profile-name-${name}-`))

const profileReply = (title: string): Record<string, unknown> => ({
    title, cid: CID, address: '1710 Stout Dr Unit E, Warminster, PA 18974',
    address_info: { city: 'Warminster', region: 'Pennsylvania', country_code: 'US' },
    phone: '(215) 579-7378', domain: 'newtownpestcontrol.com', category: 'Pest control',
    latitude: 40.2269598, longitude: -75.0722409, check_url: PROFILE_LINK, url: 'http://www.newtownpestcontrol.com/',
    rating: { value: 4.6, votes_count: 363 }, is_claimed: true,
})

// Answers the profile tool with `profile` (null: no profile) and the city tool with no location.
function stubSession(dir: string, profile: Record<string, unknown> | null): RunSession {
  const transport: Transport = async tool => {
    if (tool === 'get_business_profile') return { text: '{}', structured: { profile } }
    if (tool === 'search_serp_locations') return { text: '{}', structured: { locations: [] } }
    throw new Error(`tool ${tool} must not be reached in this check`)
  }
  return new RunSession({ runDir: tmp('session'), transport, projectId: 'proj-profile-name', maxCalls: 20 })
}

function configFor(name: string, allowNoProfile: boolean): RunConfig {
  return parseRunConfig({
    company: { name, url: URL_SITE },
    locations: [{ city: 'Warminster', region: 'Pennsylvania', address: '1710 Stout Dr Unit E', profileUrl: PROFILE_LINK }],
    allowNoProfile,
  })
}

async function profileTitleWins(): Promise<void> {
  out('\nA. profile title wins over the domain-derived name')
  const located = await locate(configFor(DOMAIN_NAME, false), stubSession(tmp('a'), profileReply(TITLE)))
  check(located.config.company.name === TITLE, 'domain name replaced by the profile title', located.config.company.name)
  check(makeContext(located.config, stubSession(tmp('a2'), null), located.resolved, []).company.name === TITLE, 'context (cover, headlines, accent) carries the profile title')
  check(located.config.company.url === URL_SITE, 'company url unchanged')
}

async function typedNameKept(): Promise<void> {
  out('\nB. a typed name is kept')
  const located = await locate(configFor('Newtown Termite and Pest', false), stubSession(tmp('b'), profileReply(TITLE)))
  check(located.config.company.name === 'Newtown Termite and Pest', 'typed name not replaced by the profile title', located.config.company.name)
}

async function domainFallback(): Promise<void> {
  out('\nC. domain fallback when no profile exists')
  const located = await locate(configFor(DOMAIN_NAME, true), stubSession(tmp('c'), null))
  check(located.resolved.length === 0 && located.meta.length === 1, 'no profile: the location is kept city-only', `${located.resolved.length} resolved, ${located.meta.length} meta`)
  check(located.config.company.name === DOMAIN_NAME, 'no profile: domain-derived name kept as the fallback', located.config.company.name)
  let message = ''
  try { await locate(configFor(DOMAIN_NAME, false), stubSession(tmp('c2'), null)) } catch (e) { message = e instanceof Error ? e.message : String(e) }
  check(message === NO_PROFILE, 'no profile and allowNoProfile off: the run still fails with the plain message', message || 'no error')
}

async function main(): Promise<number> {
  await profileTitleWins()
  await typedNameKept()
  await domainFallback()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
