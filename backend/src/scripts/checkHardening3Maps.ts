import fs from 'node:fs'
import path from 'node:path'
import { parseRunConfig } from '../report/run/config'
import { findBusinessByUrl, lookupBusinessByUrl, nameMatches } from '../report/run/mapsLookup'
import type { MapsRunner, MapsRunResult } from '../report/run/mapsLookup'
import { locate } from '../report/run/setup'
import type { RunSession } from '../report/run/session'
import { readSiteIdentity } from '../report/run/siteIdentity'
import type { Getter } from '../report/collect/website/http'
import type { ActorRunner } from '../report/collect/website/apify'

// Usage: npx tsx src/scripts/checkHardening3Maps.ts   (run from backend/)
// Offline. Website lookup hardening: chain branches that share one site, failed runs that are not "no match", the name
// fallback's city, names with different spacing, and the homepage read falling back to a direct fetch.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const URL = 'https://glowchain.com'
const TOKEN = 'offline-test'
const place = (cid: string, city: string, extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ title: 'Glow Chain', website: 'https://www.glowchain.com/', cid, city, state: 'Texas', address: `1 Main St, ${city}, TX`, ...extra })
const runner = (byQuery: Record<string, unknown[]>, log: string[]): MapsRunner => async q => { log.push(q); return { ok: true, items: byQuery[q] ?? [] } }

async function branches(): Promise<void> {
  out('\nF2: branches sharing one website')
  const two = [place('1', 'Dallas'), place('2', 'Houston')]
  const byCity = await findBusinessByUrl(URL, { token: TOKEN, city: 'Houston', run: runner({ 'glowchain.com': two }, []) })
  check(byCity?.cid === '2', 'the entered city picks its own branch, not the first result', byCity?.cid ?? 'null')
  const unknownCity = await findBusinessByUrl(URL, { token: TOKEN, run: runner({ 'glowchain.com': two }, []) })
  check(unknownCity === null, 'two branches and no city: none is chosen', unknownCity?.cid ?? 'null')
  const detail = await lookupBusinessByUrl(URL, { token: TOKEN, run: runner({ 'glowchain.com': two }, []) })
  check(detail.ambiguous && detail.business === null, 'the lookup reports the ambiguity')
  const same = await findBusinessByUrl(URL, { token: TOKEN, run: runner({ 'glowchain.com': [place('1', 'Dallas'), place('1', 'Dallas')] }, []) })
  check(same?.cid === '1', 'two results for one cid are one branch')
  const enteredElsewhere = await findBusinessByUrl(URL, { token: TOKEN, city: 'Austin', run: runner({ 'glowchain.com': [place('1', 'Dallas')] }, []) })
  check(enteredElsewhere?.cid === '1', 'a single listed branch is kept when no result is in the entered city')
}

const cfg = (locations: unknown[]): ReturnType<typeof parseRunConfig> => parseRunConfig({ company: { name: 'Glow Chain', url: URL }, locations })
function stubSession(local: Array<{ ok: boolean; error: string | null }>, calls: Array<Record<string, unknown>>): RunSession {
  const session = {
    now: () => '2026-11-16T00:00:00.000Z',
    callStructured: async (tool: string, args: Record<string, unknown>) => {
      calls.push({ tool, ...args })
      return tool === 'search_serp_locations' ? { structured: { locations: [] } } : { structured: { profile: null } }
    },
    responses: () => [],
    recordLocal: (_t: string, _a: unknown, _s: string, ok: boolean, error: string | null) => { local.push({ ok, error }) },
  }
  return session as unknown as RunSession
}

async function ambiguousSetup(): Promise<void> {
  const local: Array<{ ok: boolean; error: string | null }> = []
  const calls: Array<Record<string, unknown>> = []
  const two = [place('1', 'Dallas'), place('2', 'Houston')]
  const located = await locate(cfg([]), stubSession(local, calls), { mapsToken: TOKEN, mapsRunner: runner({ 'glowchain.com': two }, []), }).catch((e: unknown) => ({ error: e instanceof Error ? e.message : String(e) }))
  check(!calls.some(c => c.tool === 'get_business_profile' && c.cid !== undefined), 'setup: no branch is pinned by cid when several share the site')
  check(local.some(l => !l.ok && /more than one|several/i.test(l.error ?? '')), 'setup: the recorded reason says several branches share the website', JSON.stringify(local))
  check('error' in located || !located.foundByWebsite, 'setup: the lookup does not claim a website match')
}

async function failedRuns(): Promise<void> {
  out('\nF3: a failed run is not "no match"')
  let n = 0
  const flaky: MapsRunner = async (): Promise<MapsRunResult> => (++n === 1 ? { ok: false, reason: 'the run ended as FAILED' } : { ok: true, items: [place('1', 'Dallas')] })
  const got = await findBusinessByUrl(URL, { token: TOKEN, run: flaky })
  check(got?.cid === '1' && n === 2, 'a failed run is retried once', `${n} runs`)
  const log: string[] = []
  const dead: MapsRunner = async q => { log.push(q); return { ok: false, reason: 'the run ended as FAILED' } }
  const lookup = await lookupBusinessByUrl(URL, { token: TOKEN, name: 'Glow Chain', city: 'Dallas', run: dead })
  check(lookup.business === null && (lookup.failure ?? '').includes('FAILED'), 'the failure reason is kept', lookup.failure ?? 'none')
  check(log.length === 2 && log.every(q => q === 'glowchain.com'), 'after a failed host search the name search does not run', log.join(' | '))
  const capLog: string[] = []
  const costly: MapsRunner = async q => { capLog.push(q); return { ok: false, reason: 'the run cost more than the cap' } }
  await findBusinessByUrl(URL, { token: TOKEN, run: costly })
  check(capLog.length === 1, 'a run stopped for cost is not bought again', `${capLog.length} runs`)
  const empty: string[] = []
  await findBusinessByUrl(URL, { token: TOKEN, name: 'Glow Chain', city: 'Dallas', run: runner({}, empty) })
  check(empty.join('|') === 'glowchain.com|Glow Chain Dallas', 'the name search includes the city', empty.join('|'))
  const noSite = { title: 'Glow Chain', cid: '9', city: 'Dallas' }
  const noCity = await findBusinessByUrl(URL, { token: TOKEN, name: 'Glow Chain', run: runner({ 'Glow Chain': [noSite] }, []) })
  check(noCity === null, 'with no city entered a place with no website is not adopted by name alone')
  const withCity = await findBusinessByUrl(URL, { token: TOKEN, name: 'Glow Chain', city: 'Dallas', run: runner({ 'Glow Chain Dallas': [noSite] }, []) })
  check(withCity?.cid === '9', 'with the city a place with no website and the same name is adopted')
}

async function failureReasonInSetup(): Promise<void> {
  const local: Array<{ ok: boolean; error: string | null }> = []
  const dead: MapsRunner = async () => ({ ok: false, reason: 'the run ended as FAILED' })
  await locate(cfg([]), stubSession(local, []), { mapsToken: TOKEN, mapsRunner: dead }).catch(() => undefined)
  check(local.some(l => !l.ok && (l.error ?? '').includes('FAILED')) && !local.some(l => /lists this website/.test(l.error ?? '')), 'setup: the recorded error names the failed run, not "no profile lists this website"', JSON.stringify(local))
}

function spacing(): void {
  out('\nF5: names across spacing and accents')
  check(nameMatches('Glow Med Spa', 'Glow MedSpa'), '"Glow MedSpa" matches "Glow Med Spa"')
  check(nameMatches('Clínica Dental Málaga', 'Clinica Dental Malaga'), 'accents do not split words')
  check(!nameMatches('Houston Dental Care', 'Glow MedSpa'), 'an unrelated name does not match')
}

const GOLDEN = path.resolve(process.cwd(), '../research/pitch-pipeline/golden')
const home = fs.readFileSync(path.join(GOLDEN, 'columbuspregnancymassage.com', 'pages', '01-home.html'), 'utf8')
const serving: Getter = async url => ({ url, finalUrl: url, httpStatus: 200, contentType: 'text/html', bytes: Buffer.from(home, 'utf8'), failure: null })

async function identity(): Promise<void> {
  out('\nF7: homepage identity falls back to a direct read')
  const throws: ActorRunner = async () => { throw new Error('actor crashed') }
  const a = await readSiteIdentity('https://columbuspregnancymassage.com/', { get: serving, railway: true, apifyToken: 'x', apifyRun: throws })
  check(a?.source === 'direct' && a.city === 'Columbus', 'a throwing hosted read still tries the direct read', JSON.stringify(a))
  const notFound: ActorRunner = async () => ({ ok: true, usd: 0, items: [{ url: 'https://columbuspregnancymassage.com/', html: '<html><title>Not found</title><body>Page not found</body></html>', crawl: { httpStatusCode: 404, loadedUrl: 'https://columbuspregnancymassage.com/' }, metadata: { title: 'Not found' } }] })
  const b = await readSiteIdentity('https://columbuspregnancymassage.com/', { get: serving, railway: true, apifyToken: 'x', apifyRun: notFound })
  check(b?.source === 'direct', 'a hosted 404 page is not taken as the homepage', b?.source ?? 'null')
}

async function main(): Promise<number> {
  await branches()
  await ambiguousSetup()
  await failedRuns()
  await failureReasonInSetup()
  spacing()
  await identity()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
