import { suggestGooglePlaces } from '../lib/googleSuggest'
import type { GoogleSuggestion } from '../lib/googleSuggest'
import { citySuggestions, readCity, type CityReading } from '../services/seoCities'
import { EstimateRequest, RequestError, buildConfig, cityReadingsOf, createEstimate, unreadableProfileLinks } from '../services/seoRunConfig'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkHardening11Cities.ts   (run from backend/)
// Offline. The city suggestions behind the report form now come from Google's own location list (City and Municipality rows only):
// the matcher (suggestGooglePlaces), the GET /api/seo/cities handler logic, the per-location reading of a typed city or a picked place,
// and the bad-link refusal. No network, no paid call, no database.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const sug = (q: string, n = 8): GoogleSuggestion[] => suggestGooglePlaces(q, n)
const labels = (list: GoogleSuggestion[]): string[] => list.map(s => s.label)
const show = (list: GoogleSuggestion[]): string => labels(list).join(' | ')
const same = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i])

function timing(): void {
  out('\nA: speed (first call builds the index; every later keystroke is a lookup)')
  const t0 = process.hrtime.bigint()
  sug('kn')
  const first = Number(process.hrtime.bigint() - t0) / 1e6
  const queries = ['sa', 'st', 'new', 'san', 'mo', 'knox', 'knoxv', 'knoxville, t', 'springf', 'st lou', 'ft wor', 'pontiac, mi', 'nashvile', 'zzzzzz', 'port wash', 'mount', 'lake', 'north', 'fort']
  const times: number[] = []
  for (let round = 0; round < 10; round++) {
    for (const q of queries) {
      const t = process.hrtime.bigint()
      sug(q)
      times.push(Number(process.hrtime.bigint() - t) / 1e6)
    }
  }
  times.sort((a, b) => a - b)
  const p = (f: number): number => times[Math.min(times.length - 1, Math.floor(times.length * f))]
  out(`     first call ${first.toFixed(1)} ms; ${times.length} lookups: median ${p(0.5).toFixed(2)} ms, p95 ${p(0.95).toFixed(2)} ms, max ${times[times.length - 1].toFixed(2)} ms`)
  check(first < 1500, 'the first call (index build) takes under 1.5 s', `${first.toFixed(0)} ms`)
  check(p(0.95) < 20, 'a keystroke lookup stays under 20 ms at p95', `p95 ${p(0.95).toFixed(2)}`)
}

function basics(): void {
  out('\nB: what the dropdown shows for typical typing')
  const knox = sug('knox', 10)
  check(knox.slice(0, 3).every(s => s.city === 'Knox'), '"knox": the places named exactly Knox come first', show(knox.slice(0, 3)))
  check(knox.some(s => s.label === 'Knoxville, Tennessee'), '"knox" (10): Knoxville, Tennessee is listed', show(knox))
  const knoxv = sug('knoxv')
  check(knoxv.slice(0, 5).every(s => s.city === 'Knoxville') && knoxv.some(s => s.label === 'Knoxville, Tennessee'), '"knoxv": the Knoxvilles first', show(knoxv))
  check(knoxv.some(s => s.city === 'New Knoxville') && knoxv.findIndex(s => s.city === 'New Knoxville') > knoxv.findIndex(s => s.city === 'Knoxville'), '"knoxv": a later word (New Knoxville) comes after the names that start with it', show(knoxv))
  check(same(labels(sug('Knoxville, T')), ['Knoxville, Tennessee']), '"Knoxville, T": a partial state narrows to Tennessee', show(sug('Knoxville, T')))
  const spring = sug('springf')
  check(spring.length === 8 && spring.every(s => s.city.toLowerCase().startsWith('springf')), '"springf": eight Springfield names', show(spring))
  const lou = sug('st lou')
  check(lou.some(s => s.label === 'St. Louis, Missouri') && lou.some(s => s.city === 'St. Louis Park'), '"st lou": St. Louis and St. Louis Park, Saint is St', show(lou))
  check(same(labels(sug('ft wor')), ['Fort Worth, Texas']), '"ft wor": Fort Worth, Texas', show(sug('ft wor')))
  check(same(labels(sug('pontiac, mi')), ['Pontiac, Michigan']), '"pontiac, mi": Pontiac, Michigan only', show(sug('pontiac, mi')))
  check(same(labels(sug('pontiac')), ['Pontiac, Illinois', 'Pontiac, Michigan']), '"pontiac": Illinois, then Michigan', show(sug('pontiac')))
  check(same(labels(sug('KNOXV.')), labels(knoxv)), 'case and punctuation do not change the list')
  check(sug('washington dc').some(s => s.label === 'Washington, District of Columbia'), '"washington dc" finds Washington in the District of Columbia', show(sug('washington dc')))
}

function listOnly(): void {
  out('\nC: only places in Google\'s list are offered; there is no typo search')
  check(sug('knoxvile').length === 0, '"knoxvile" (a typo) offers nothing', show(sug('knoxvile')))
  check(sug('tulsaa').length === 0, '"tulsaa" (an extra letter) offers nothing')
  check(sug('zzzzzz').length === 0, 'a nonsense word gives nothing')
  const hood = sug('hollywood', 10)
  check(!hood.some(s => s.label === 'Hollywood, California') && !hood.some(s => s.type === 'Neighborhood'), '"hollywood": the California Neighborhood is not offered', show(hood))
  const borough = sug('brooklyn', 10)
  check(!borough.some(s => s.label === 'Brooklyn, New York') && borough.every(s => s.type === 'City' || s.type === 'Municipality'), '"brooklyn": the New York Borough is not offered (only City and Municipality)', show(borough))
}

function limits(): void {
  out('\nD: empty queries, limits, narrowing')
  for (const q of ['', ' ', 'k', ' k ', ',', '.', ', tn']) check(sug(q).length === 0, `"${q}" gives nothing`)
  check(sug('springf', 3).length === 3, 'a limit of 3 gives 3')
  check(sug('sp', 25).length === 25, 'a limit of 25 gives 25')
  check(sug('springf', 0).length === 0 && sug('springf', -4).length === 0 && sug('springf', Number.NaN).length === 0, 'a limit of 0, a negative or NaN gives nothing')
  check(sug('sp').length === 8, 'the default limit is 8')
  check(same(labels(sug('springfield, il')), ['Springfield, Illinois']), '"springfield, il" -> Springfield, Illinois')
  check(same(labels(sug('springfield il')), ['Springfield, Illinois']), '"springfield il" (no comma) -> Springfield, Illinois')
  check(same(labels(sug('Springfield, Illinois')), ['Springfield, Illinois']), '"Springfield, Illinois" -> Springfield, Illinois')
  check(same(labels(sug('knoxville, tn, usa')), ['Knoxville, Tennessee']), '"knoxville, tn, usa" -> Knoxville, Tennessee')
  check(sug('springfield, zz').length === 0 && sug('Paris, France').length === 0, 'a tail that is no state gives nothing')
  const port = sug('port washington')
  check(port.slice(0, 2).every(s => s.city === 'Port Washington') && port.every(s => s.region !== 'Washington'), '"port washington" is not read as Port in Washington state', show(port))
  const mo = sug('st, mo', 10)
  check(mo.length > 0 && mo.every(s => s.region === 'Missouri'), '"st, mo": only Missouri', show(mo))
  check(sug('san, c', 10).every(s => ['California', 'Colorado', 'Connecticut', 'South Carolina', 'North Carolina'].includes(s.region)), 'a partial state keeps only states that start with it')
}

function order(): void {
  out('\nE: ordering and duplicates')
  const queries = ['knox', 'springf', 'st lou', 'pontiac', 'sp', 'san', 'new', 'port', 'mount', 'fort', 'worth', 'lake', 'north', 'glen', 'mc']
  for (const q of queries) {
    const list = sug(q, 10)
    check(list.length > 0 && new Set(labels(list)).size === list.length, `"${q}": some results and no duplicate labels`)
    check(list.every(s => s.type === 'City' || s.type === 'Municipality'), `"${q}": only City and Municipality rows`)
  }
  const all = queries.flatMap(q => sug(q, 10))
  check(all.every(s => s.googleName.endsWith(',United States') && s.googleName.startsWith(s.city)), 'googleName is the list\'s own name for every suggestion')
  check(all.every(s => s.label.startsWith(s.city) && (s.county === null || s.label.includes(s.county))), 'the label carries the county when the row has one')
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

async function estimateField(): Promise<void> {
  out('\nF: the estimate says how each city is read')
  const ex = await readings({ locations: [{ city: 'Knoxville, TN' }] })
  check(ex.length === 1 && ex[0].status === 'exact' && ex[0].place === 'Knoxville, Tennessee' && ex[0].typed === 'Knoxville, TN', 'exact: "Knoxville, TN"', readingOf(ex))
  check(ex[0]?.note === 'Searching in: Knoxville, Tennessee', 'exact: the note says where the search goes', ex[0]?.note)
  const sep = await readings({ locations: [{ city: 'Knoxville', region: 'tn' }] })
  check(sep[0]?.status === 'exact' && sep[0].place === 'Knoxville, Tennessee', 'exact: a state in its own field', readingOf(sep))
  const top = await readings({ city: 'knoxville, tennessee' })
  check(top[0]?.status === 'exact' && top[0].place === 'Knoxville, Tennessee', 'exact: the single top-level city field', readingOf(top))
  const fz = await readings({ locations: [{ city: 'Knoxvile, tn' }] })
  check(fz[0]?.status === 'unknown' && fz[0].place === undefined && fz[0].note === "Not in Google's list: pick a place from the suggestions", 'unknown: a typo is not corrected, it is sent back to the suggestions', readingOf(fz))
  const am = await readings({ locations: [{ city: 'Springfield' }] })
  check(am[0]?.status === 'ambiguous' && am[0].place === undefined && (am[0].states?.length ?? 0) > 1, 'ambiguous: Springfield lists its states and no place', readingOf(am))
  check(!!am[0]?.note && am[0].note.startsWith('Springfield matches ') && am[0].note.endsWith("pick one from the suggestions"), 'ambiguous: the note asks for a pick', am[0]?.note)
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
  check(two.length === 3 && two[0].status === 'exact' && two[1].status === 'none' && two[2].status === 'ambiguous', 'several locations stay in the order typed', two.map((_, i) => readingOf(two, i)).join(' | '))
  const pick = await readings({ locations: [{ city: 'Shelby Township', region: 'Michigan', google: { name: 'Shelby Township,Macomb County,Michigan,United States', code: 9052832 } }] })
  check(pick[0]?.status === 'exact' && pick[0].place === 'Shelby Township, Macomb County, Michigan', 'a picked place reads as that Google place', readingOf(pick))
  const direct = readCity('', { google: { name: 'Warminster Township,Pennsylvania,United States', code: 1025374 } })
  check(direct.status === 'exact' && direct.place === 'Warminster Township, Pennsylvania' && direct.note === 'Searching in: Warminster Township, Pennsylvania', 'readCity: a pick with its name and code is exact', JSON.stringify(direct))
}

function handler(): void {
  out('\nG: GET /api/seo/cities handler logic')
  const ok = citySuggestions({ q: 'knoxv' })
  check(ok.status === 200 && 'suggestions' in ok.body && same(labels(ok.body.suggestions), labels(sug('knoxv'))) && ok.body.suggestions.length === sug('knoxv').length,'a valid query returns { suggestions }', JSON.stringify(ok.body).slice(0, 80))
  const three = citySuggestions({ q: 'springf', limit: '3' })
  check(three.status === 200 && 'suggestions' in three.body && three.body.suggestions.length === 3, 'limit=3 (a string, as in a query) returns 3')
  const ten = citySuggestions({ q: 'sp', limit: '10' })
  check(ten.status === 200 && 'suggestions' in ten.body && ten.body.suggestions.length === 10, 'limit=10 is the most allowed')
  const dflt = citySuggestions({ q: 'sp' })
  check(dflt.status === 200 && 'suggestions' in dflt.body && dflt.body.suggestions.length === 8, 'no limit gives the default 8')
  const padded = citySuggestions({ q: '  knoxv  ' })
  check(padded.status === 200 && 'suggestions' in padded.body && same(labels(padded.body.suggestions), labels(sug('knoxv'))), 'the query is trimmed')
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
  listOnly()
  limits()
  order()
  await estimateField()
  handler()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
