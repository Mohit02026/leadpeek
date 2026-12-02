import { placeKey, suggestPlaces } from '../lib/usPlaces'
import type { Suggestion } from '../lib/usPlaces'
import { stateName } from '../lib/usStates'
import { judgeTypedCity } from '../report/collect/typedCity'
import { citySuggestions, type CityReading } from '../services/seoCities'
import { EstimateRequest, RequestError, buildConfig, cityReadingsOf, createEstimate, unreadableProfileLinks } from '../services/seoRunConfig'

// Usage: npx tsx src/scripts/checkHardening11Cities.ts   (run from backend/)
// Offline. The city suggestions behind the report form: the matcher (suggestPlaces), the GET /api/seo/cities handler logic and the
// per-location "what the city text will be read as" field of the estimate. No network, no paid call, no database.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const labels = (list: Suggestion[]): string[] => list.map(s => s.label)
const show = (list: Suggestion[]): string => labels(list).join(' | ')
const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i])

const rows = require('../data/usPlaces.json') as Record<string, Array<[string, number, number, number, string?]>>
const IS_CDP = new Map<string, boolean>()
const ALIAS = new Map<string, string>()
for (const [st, list] of Object.entries(rows)) {
  for (const r of list) {
    IS_CDP.set(`${r[0]}|${st}`, r[3] === 1 && IS_CDP.get(`${r[0]}|${st}`) !== false)
    if (r[4]) ALIAS.set(`${r[0]}|${st}`, r[4])
  }
}

// The ordering rule, written independently of the implementation: exact name, starts with, a later word starts with, one typo.
function tierOf(name: string, q: string, alias?: string): number {
  return Math.min(tierOfKey(placeKey(name), q), alias ? tierOfKey(placeKey(alias), q) : 3)
}
function tierOfKey(key: string, q: string): number {
  if (key === q) return 0
  if (key.startsWith(q)) return 1
  return key.split(' ').slice(1).some((_w, i, all) => all.slice(i).join(' ').startsWith(q)) ? 2 : 3
}
function orderBreak(q: string, list: Suggestion[]): string {
  const rank = (s: Suggestion): Array<number | string> => [tierOf(s.name, placeKey(q), ALIAS.get(`${s.name}|${s.state}`)), IS_CDP.get(`${s.name}|${s.state}`) ? 1 : 0, s.name.length, s.state]
  for (let i = 1; i < list.length; i++) {
    const a = rank(list[i - 1])
    const b = rank(list[i])
    for (let k = 0; k < a.length; k++) {
      if (a[k] === b[k]) continue
      if (a[k] > b[k]) return `${list[i - 1].label} before ${list[i].label}`
      break
    }
  }
  return ''
}

function timing(): void {
  out('\nA: speed (first call builds the indexes; every later keystroke is a lookup)')
  const t0 = process.hrtime.bigint()
  suggestPlaces('kn')
  const first = Number(process.hrtime.bigint() - t0) / 1e6
  const queries = ['sa', 'st', 'new', 'san', 'mo', 'knox', 'knoxv', 'knoxville, t', 'springf', 'st lou', 'ft wor', 'pontiac, mi', 'knoxvile', 'nashvile', 'zzzzzz', 'port wash', 'mount', 'lake', 'north', 'fort']
  const times: number[] = []
  for (let round = 0; round < 10; round++) {
    for (const q of queries) {
      const t = process.hrtime.bigint()
      suggestPlaces(q)
      times.push(Number(process.hrtime.bigint() - t) / 1e6)
    }
  }
  times.sort((a, b) => a - b)
  const p = (f: number): number => times[Math.min(times.length - 1, Math.floor(times.length * f))]
  out(`     first call ${first.toFixed(1)} ms; ${times.length} lookups: median ${p(0.5).toFixed(2)} ms, p95 ${p(0.95).toFixed(2)} ms, max ${times[times.length - 1].toFixed(2)} ms`)
  check(first < 1500, 'the first call (data load and indexes) takes under 1.5 s', `${first.toFixed(0)} ms`)
  check(p(0.95) < 20 && times[times.length - 1] < 40, 'a keystroke lookup stays well under 20 ms (p95 under 20, max under 40)', `p95 ${p(0.95).toFixed(2)}, max ${times[times.length - 1].toFixed(2)}`)
}

function basics(): void {
  out('\nB: what the dropdown shows for typical typing')
  const knox = suggestPlaces('knox', 10)
  check(knox.slice(0, 3).every(s => s.name === 'Knox'), '"knox": the places named exactly Knox come first', show(knox.slice(0, 3)))
  check(knox.some(s => s.label === 'Knoxville, TN'), '"knox" (10): Knoxville, TN is listed', show(knox))
  const knoxv = suggestPlaces('knoxv')
  check(knoxv.length === 8 && knoxv.slice(0, 6).every(s => s.name === 'Knoxville') && knoxv[5].state === 'GA', '"knoxv": the six Knoxvilles first, the census area (GA) last of them', show(knoxv))
  check(knoxv[6]?.name === 'New Knoxville' && knoxv[7]?.name === 'Knox', '"knoxv": room left over is filled by a later word (New Knoxville), then a typo (Knox)', show(knoxv.slice(6)))
  check(same(labels(suggestPlaces('Knoxville, T')), ['Knoxville, TN']), '"Knoxville, T": a partial state narrows to Tennessee', show(suggestPlaces('Knoxville, T')))
  const spring = suggestPlaces('springf')
  check(spring.length === 8 && spring.every(s => placeKey(s.name).startsWith('springf')) && spring[0].name === 'Springfield', '"springf": eight Springfield-like names, no typo noise', show(spring))
  const lou = suggestPlaces('st lou')
  check(lou[0]?.name === 'St. Louis' && lou.some(s => s.label === 'St. Louis, MO') && lou.some(s => s.name === 'St. Louis Park'), '"st lou": St. Louis first, Saint is St', show(lou))
  check(same(labels(suggestPlaces('ft wor')), ['Fort Worth, TX']), '"ft wor": Fort Worth, TX', show(suggestPlaces('ft wor')))
  check(same(labels(suggestPlaces('pontiac, mi')), ['Pontiac, MI']), '"pontiac, mi": Pontiac, MI only', show(suggestPlaces('pontiac, mi')))
  check(same(labels(suggestPlaces('pontiac')), ['Pontiac, IL', 'Pontiac, MI', 'Pontiac, MO']), '"pontiac": IL, MI, then the census area MO', show(suggestPlaces('pontiac')))
  check(same(labels(suggestPlaces('KNOXV.')), labels(knoxv)), 'case and punctuation do not change the list')
  const worth = suggestPlaces('worth', 50)
  check(worth.length > 0 && worth[0]?.name === 'Worth' && worth.some(s => s.name === 'Fort Worth'), '"worth": a name that contains a word starting with it is listed (after the names that start with it)', show(worth.slice(0, 5)))
  check(placeKey(worth[0]?.name ?? '') === 'worth' && orderBreak('worth', worth) === '', '"worth": exact first, order holds', orderBreak('worth', worth))
}

function typos(): void {
  out('\nC: one typo, only when there is room and 4 or more letters')
  const t = suggestPlaces('knoxvile')
  check(t.length === 6 && t.every(s => s.name === 'Knoxville'), '"knoxvile" suggests the Knoxvilles', show(t))
  check(suggestPlaces('nashvile').length === 8 && suggestPlaces('nashvile').every(s => s.name === 'Nashville'), '"nashvile" suggests the Nashvilles', show(suggestPlaces('nashvile')))
  check(same(labels(suggestPlaces('nashvile, tn')), ['Nashville, TN']), '"nashvile, tn" suggests Nashville, TN', show(suggestPlaces('nashvile, tn')))
  check(suggestPlaces('tulsaa').some(s => s.label === 'Tulsa, OK'), '"tulsaa" (an extra letter) suggests Tulsa, OK')
  check(suggestPlaces('knoxivlle').some(s => s.label === 'Knoxville, TN'), '"knoxivlle" (two letters swapped) suggests Knoxville, TN')
  check(same(labels(suggestPlaces('knoxvile tn')), ['Knoxville, TN']), '"knoxvile tn": a typo and a state', show(suggestPlaces('knoxvile tn')))
  check(suggestPlaces('knx').length === 0 && suggestPlaces('xq').length === 0, 'under 4 letters there is no typo search', show(suggestPlaces('knx')))
  check(suggestPlaces('zzzzzz').length === 0, 'a nonsense word gives nothing')
  check(suggestPlaces('springf', 8).every(s => placeKey(s.name).startsWith('springf')), 'a full list leaves no room for typos')
}

function limits(): void {
  out('\nD: empty queries, limits, narrowing')
  for (const q of ['', ' ', 'k', ' k ', ',', '.', ', tn']) check(suggestPlaces(q).length === 0, `"${q}" gives nothing`)
  check(suggestPlaces('springf', 3).length === 3, 'a limit of 3 gives 3')
  check(suggestPlaces('sp', 25).length === 25, 'a limit of 25 gives 25')
  check(suggestPlaces('springf', 0).length === 0 && suggestPlaces('springf', -4).length === 0 && suggestPlaces('springf', Number.NaN).length === 0, 'a limit of 0, a negative or NaN gives nothing')
  check(suggestPlaces('sp').length === 8, 'the default limit is 8')
  check(same(labels(suggestPlaces('springfield, il')), ['Springfield, IL']), '"springfield, il" -> Springfield, IL')
  check(same(labels(suggestPlaces('springfield il')), ['Springfield, IL']), '"springfield il" (no comma) -> Springfield, IL')
  check(same(labels(suggestPlaces('Springfield, Illinois')), ['Springfield, IL']), '"Springfield, Illinois" -> Springfield, IL')
  check(same(labels(suggestPlaces('knoxville, tn, usa')), ['Knoxville, TN']), '"knoxville, tn, usa" -> Knoxville, TN')
  check(suggestPlaces('springfield, zz').length === 0 && suggestPlaces('Paris, France').length === 0, 'a tail that is no state gives nothing')
  check(same(labels(suggestPlaces('washington dc')), ['Washington, DC']), '"washington dc" -> Washington, DC', show(suggestPlaces('washington dc')))
  const port = suggestPlaces('port washington')
  check(port.slice(0, 4).every(s => s.name.startsWith('Port Washington')) && port.every(s => s.state !== 'WA'), '"port washington" lists Port Washington first and is not read as Port in Washington state', show(port))
  const mo = suggestPlaces('st, mo', 10)
  check(mo.length > 0 && mo.every(s => s.state === 'MO'), '"st, mo": only Missouri', show(mo))
  check(suggestPlaces('san, c', 10).every(s => s.state === 'CA' || s.state === 'CO' || s.state === 'CT' || s.state === 'SC' || s.state === 'NC'), 'a partial state keeps only states that start with it')
}

function order(): void {
  out('\nE: ordering and duplicates')
  const queries = ['knox', 'springf', 'st lou', 'pontiac', 'sp', 'san', 'new', 'port', 'mount', 'fort', 'worth', 'lake', 'north', 'glen', 'mc']
  for (const q of queries) {
    const list = suggestPlaces(q, 10)
    const bad = orderBreak(q, list)
    check(list.length > 0 && bad === '', `"${q}": exact, then starts with, then contains a word, incorporated before census areas, shorter, state A-Z`, bad || show(list.slice(0, 4)))
    check(new Set(labels(list)).size === list.length, `"${q}": no duplicate labels`)
  }
  const all = queries.flatMap(q => suggestPlaces(q, 10))
  check(all.every(s => s.label === `${s.name}, ${s.state}` && s.stateName === stateName(s.state) && s.stateName.length > 2), 'label, state and full state name agree on every suggestion')
}

function readingOf(r: CityReading[], i = 0): string {
  const x = r[i]
  return x ? `${x.status}${x.place ? ` ${x.place}` : ''}${x.states ? ` [${x.states.length}]` : ''}` : 'missing'
}

async function readings(req: Record<string, unknown>): Promise<CityReading[]> {
  const parsed = EstimateRequest.parse({ url: 'https://example-plumbing.com', businessName: 'Example', ...req })
  const { config } = await buildConfig(parsed)
  return cityReadingsOf(parsed, config)
}

// The run's own judgement for the same city, region and typed text.
async function agreesWithRun(req: Record<string, unknown>): Promise<boolean> {
  const parsed = EstimateRequest.parse({ url: 'https://example-plumbing.com', businessName: 'Example', ...req })
  const { config } = await buildConfig(parsed)
  const r = cityReadingsOf(parsed, config)
  return config.locations.every((l, i) => {
    if (!l.city) return r[i].status === 'none'
    const run = judgeTypedCity(l.city, l.region ?? null, 'us', r[i].typed)
    const want = run.use === 'canonical' ? (run.note ? 'fuzzy' : 'exact') : run.use === 'skip' ? 'ambiguous' : 'unknown'
    return r[i].status === want
  })
}

async function estimateField(): Promise<void> {
  out('\nF: the estimate says how each city is read')
  const ex = await readings({ locations: [{ city: 'Knoxville, TN' }] })
  check(ex.length === 1 && ex[0].status === 'exact' && ex[0].place === 'Knoxville, Tennessee' && ex[0].typed === 'Knoxville, TN', 'exact: "Knoxville, TN"', readingOf(ex))
  const sep = await readings({ locations: [{ city: 'Knoxville', region: 'tn' }] })
  check(sep[0]?.status === 'exact' && sep[0].place === 'Knoxville, Tennessee', 'exact: a state in its own field', readingOf(sep))
  const top = await readings({ city: 'knoxville, tennessee' })
  check(top[0]?.status === 'exact' && top[0].place === 'Knoxville, Tennessee', 'exact: the single top-level city field', readingOf(top))
  const fz = await readings({ locations: [{ city: 'Knoxvile, tn' }] })
  check(fz[0]?.status === 'fuzzy' && fz[0].place === 'Knoxville, Tennessee' && fz[0].typed === 'Knoxvile, tn' && fz[0].note === "Read 'Knoxvile, tn' as Knoxville, Tennessee", 'fuzzy: a typo is corrected and the typed text is kept', `${readingOf(fz)} / ${fz[0]?.note}`)
  const am = await readings({ locations: [{ city: 'Springfield' }] })
  const a0 = am[0]
  check(a0?.status === 'ambiguous' && a0.place === undefined && a0.states?.length === 22 && ['IL', 'MO', 'MA'].every(s => a0.states?.includes(s)), 'ambiguous: Springfield lists its 22 states and no place', readingOf(am))
  check(!!a0?.note && /^Springfield exists in 22 states \(([A-Z]{2}, ){5}[A-Z]{2}, \.\.\.\)\. Add the state for an accurate market\.$/.test(a0.note), 'ambiguous: the note names the count and the first states', a0?.note)
  const un = await readings({ locations: [{ city: 'Zzzzville' }] })
  check(un[0]?.status === 'unknown' && un[0].place === undefined && un[0].typed === 'Zzzzville', 'unknown: a name that is not listed', readingOf(un))
  const fr = await readings({ locations: [{ city: 'Paris, France' }] })
  check(fr[0]?.status === 'unknown', 'unknown: a city outside the US list', readingOf(fr))
  const none = await readings({ locations: [{ address: '12 Main St' }] })
  check(none.length === 1 && none[0].status === 'none' && none[0].typed === '' && none[0].note === undefined, 'none: a location with no city', readingOf(none))
  const empty = await readings({})
  const blank = await readings({ city: '   ' })
  check(empty.length === 0 && blank.length === 0, 'no locations (no city typed at all) gives an empty list', `${empty.length}, ${blank.length}`)
  const two = await readings({ locations: [{ city: 'Knoxville, TN' }, { address: '1 Elm St' }, { city: 'Springfield' }] })
  check(two.length === 3 && two[0].status === 'exact' && two[1].status === 'none' && two[2].status === 'ambiguous', 'several locations stay in the order typed', two.map((r, i) => readingOf(two, i)).join(' | '))
  const il = await readings({ locations: [{ city: 'Springfield, IL' }] })
  check(il[0]?.status === 'exact' && il[0].place === 'Springfield, Illinois', 'a state settles a shared name', readingOf(il))
  const cases: Array<Record<string, unknown>> = [
    { city: 'Knoxville, TN' }, { city: 'Knoxvile, tn' }, { city: 'Springfield' }, { city: 'Zzzzville' }, { city: 'Paris, France' }, { city: 'Honolulu' },
    { locations: [{ city: 'Pontiac' }] }, { locations: [{ city: 'Port Washington' }] }, { locations: [{ city: 'St Louis', region: 'MO' }] }, { locations: [{ address: 'x street' }] },
  ]
  const agree = await Promise.all(cases.map(agreesWithRun))
  check(agree.every(Boolean), 'every reading agrees with the run\'s own judgement (judgeTypedCity)', agree.map((a, i) => (a ? '' : String(i))).filter(Boolean).join(','))
}

function handler(): void {
  out('\nG: GET /api/seo/cities handler logic')
  const ok = citySuggestions({ q: 'knoxv' })
  check(ok.status === 200 && 'suggestions' in ok.body && same(labels(ok.body.suggestions), labels(suggestPlaces('knoxv'))) && ok.body.suggestions.length === 8, 'a valid query returns { suggestions }', JSON.stringify(ok.body).slice(0, 80))
  const three = citySuggestions({ q: 'springf', limit: '3' })
  check(three.status === 200 && 'suggestions' in three.body && three.body.suggestions.length === 3, 'limit=3 (a string, as in a query) returns 3')
  const ten = citySuggestions({ q: 'sp', limit: '10' })
  check(ten.status === 200 && 'suggestions' in ten.body && ten.body.suggestions.length === 10, 'limit=10 is the most allowed')
  const dflt = citySuggestions({ q: 'sp' })
  check(dflt.status === 200 && 'suggestions' in dflt.body && dflt.body.suggestions.length === 8, 'no limit gives the default 8')
  const padded = citySuggestions({ q: '  knoxv  ' })
  check(padded.status === 200 && 'suggestions' in padded.body && same(labels(padded.body.suggestions), labels(suggestPlaces('knoxv'))), 'the query is trimmed')
  const one = citySuggestions({ q: 'k' })
  check(one.status === 200 && 'suggestions' in one.body && one.body.suggestions.length === 0, 'a 1-letter query is valid and returns an empty list')
  check(citySuggestions({ q: 'x'.repeat(80) }).status === 200, '80 characters is accepted')
  const bad: Array<[string, unknown]> = [
    ['empty q', { q: '' }], ['blank q', { q: '   ' }], ['81 characters', { q: 'x'.repeat(81) }], ['no q', {}], ['q twice', { q: ['a', 'b'] }], ['q is an object', { q: { a: 1 } }],
    ['limit 11', { q: 'sp', limit: '11' }], ['limit 0', { q: 'sp', limit: '0' }], ['limit abc', { q: 'sp', limit: 'abc' }], ['limit 2.5', { q: 'sp', limit: '2.5' }], ['limit -1', { q: 'sp', limit: '-1' }], ['no query at all', undefined],
  ]
  for (const [what, input] of bad) {
    const r = citySuggestions(input)
    const body = JSON.stringify(r.body)
    check(r.status === 400 && 'error' in r.body && Object.keys(r.body).length === 1 && body.length < 80 && !/zod|invalid_|stack|\bat \w+\.|expected/i.test(body), `400 with one short generic error: ${what}`, body)
  }
}

// A pasted link that names no profile stops the estimate before any lookup, with a code the form acts on.
async function badLinks(): Promise<void> {
  out('\nBad Google link: the estimate stops and says which location')
  const GOOD = 'https://www.google.com/maps/place/Bee+Busters/@35.9,-83.9,17z/data=!3m1!4b1!4m6!3m5!1s0x1a100fa8624d481:0xbc2e8032b12426c7'
  const base = { url: 'https://example.com', businessName: 'X' }
  const bad = ['https://www.google.com/search?q=bee+removal+knoxville', 'https://maps.app.goo.gl/AbCdEf123', 'not a link at all', 'ftp://x.test/maps/place/A/']
  for (const link of bad) {
    const parsed = EstimateRequest.safeParse({ ...base, locations: [{ city: 'Knoxville', profileUrl: link }] })
    check(parsed.success, 'the request itself is accepted', link)
    if (!parsed.success) continue
    const err = await createEstimate('t', parsed.data).then(() => null, (e: unknown) => e)
    check(err instanceof RequestError && err.extra?.code === 'bad-profile-link' && err.extra.locations[0] === 0, 'refused as a bad link', link)
  }
  const two = EstimateRequest.parse({ ...base, locations: [{ profileUrl: GOOD }, { profileUrl: bad[0] }] })
  const err = await createEstimate('t', two).then(() => null, (e: unknown) => e)
  check(err instanceof RequestError && err.extra?.locations.join() === '1' && /location 2/.test(err.message), 'with two locations only the bad one is named', err instanceof Error ? err.message : 'no error')
  check(!/google\.com\/search|AbCdEf/.test(err instanceof Error ? err.message : ''), 'the message does not echo the link')
  check(unreadableProfileLinks([{ profileUrl: GOOD }, { profileUrl: 'https://www.google.com/maps?cid=1234567890123' }, {}]).length === 0, 'a place link, a cid link and no link are all readable')
}

async function main(): Promise<number> {
  await badLinks()
  timing()
  basics()
  typos()
  limits()
  order()
  await estimateField()
  handler()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
