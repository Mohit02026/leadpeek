import type { CollectContext, ResolvedLocation, ToolSession, Treatment } from '../report/collect/context'
import { brandOf, buildCityRow, collectStanding, mapOutcome, parseDoorRows, parseSerpReads } from '../report/collect/rankings'
import type { SerpItem } from '../report/collect/rankings'

// Usage: npx tsx src/scripts/checkHardening3Standing.ts
// Offline. Standing hardening: one unreadable row or entry costs that row, not the whole answer; a profile name is not
// matched by a longer competitor name; a city row keeps its reads when the first one failed; a refused call is not repeated.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const HOUSTON: ResolvedLocation = {
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 29.7, longitude: -95.4, cid: 'cid-houston', profileTitle: 'Glow Med Spa', serpLocationName: 'Houston,Texas,United States',
}
const treat = (keyword: string, perDoor: boolean, perCity: boolean): Treatment => ({ key: keyword.replace(/ /g, '-'), keyword, perDoor, perCity })
const ctxWith = (session: ToolSession, treatments: Treatment[]): CollectContext => ({
  company: { name: 'Glow Med Spa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com/' }, locations: [HOUSTON], treatments, session, now: () => '2026-11-16T00:00:00Z',
})
const door = (title: string, cid: string, rank: number): Record<string, unknown> => ({ title, cid, rank_group: rank })
const pack = (...titles: string[]): SerpItem[] => titles.map(title => ({ type: 'local_pack', title, organicRank: null, domain: null }))

function parsers(): void {
  out('\nF12: parsers keep what they can read')
  const rows = parseDoorRows({ results: [door('A', 'a', 1), { title: 7 }, door('Client', 'cid-houston', 3)] })
  check(rows.length === 2 && rows[1].rank === 3, 'a door row of the wrong shape is skipped, the others kept', `${rows.length} rows`)
  let threw = false
  try { parseDoorRows({ results: [{ title: 7 }] }) } catch { threw = true }
  check(threw, 'a door answer where every row is unreadable is still rejected')
  const reads = parseSerpReads({ results: [{ keyword: 'a', ok: true, items: [{ type: 'organic', organicRank: 1, title: 'T', domain: 'x.com' }] }, { keyword: 'b', ok: true, items: 'oops' }, { keyword: 'c', ok: false, error: 'no result' }] })
  check(reads.length === 3 && reads[0].items?.length === 1 && reads[1].items === null && reads[1].error !== null && reads[2].error === 'no result', 'a SERP entry of the wrong shape becomes a failed read, the others kept', JSON.stringify(reads.map(r => r.error)))
  const badItem = parseSerpReads({ results: [{ keyword: 'a', ok: true, items: [{ type: 'organic', organicRank: 0, title: 'T', domain: 'x.com' }, { type: 'organic', organicRank: 2, title: 'U', domain: 'y.com' }] }] })
  check(badItem[0].items?.length === 1 && badItem[0].items[0].organicRank === 2, 'a result of the wrong shape inside a read is dropped, the rest kept')
}

async function doorCollection(): Promise<void> {
  const cityItems = { keyword: 'x', ok: true, items: [] as unknown[] }
  const serve = (rows: unknown[]): ToolSession => ({
    async callStructured(name, args) {
      if (name === 'get_local_serp_results') return { text: '', structured: { results: rows } }
      const queries = args.queries as Array<{ keyword: string }>
      return { text: '', structured: { results: queries.map(q => ({ ...cityItems, keyword: q.keyword })) } }
    },
  })
  const t = [treat('med spa', true, true)]
  const warnings: string[] = []
  const found = await collectStanding(ctxWith(serve([door('A', 'a', 1), { title: 7 }, door('Glow Med Spa', 'cid-houston', 3)]), t), { warn: m => warnings.push(m) })
  check(found.status === 'ok' && found.doorSearches[0]?.position === 3, 'the clinic is found among the readable rows', found.status === 'ok' ? String(found.doorSearches[0]?.position) : found.reason)
  const hidden = await collectStanding(ctxWith(serve([door('A', 'a', 1), { title: 7 }]), t), { warn: m => warnings.push(m) })
  check(hidden.status === 'ok' && hidden.doorSearches.length === 0 && warnings.some(w => w.includes('front door')), 'with an unreadable row and no clinic among the rest, absence is not claimed', warnings.join(' | '))
}

async function serpChunks(): Promise<void> {
  out('\nF12: one bad SERP entry does not cost the chunk')
  const seen = new Map<string, number>()
  const session: ToolSession = {
    async callStructured(name, args) {
      if (name !== 'get_serp_results') return { text: '', structured: { results: [] } }
      const key = JSON.stringify(args)
      const n = (seen.get(key) ?? 0) + 1
      seen.set(key, n)
      const queries = args.queries as Array<{ keyword: string }>
      // The run memoises a call it already answered, so a repeat of the same arguments gets the same answer.
      const results = queries.map(q => (q.keyword.startsWith('botox') ? { keyword: q.keyword, ok: true, items: 'oops' } : { keyword: q.keyword, ok: true, items: pack('Glow Med Spa') }))
      return { text: '', structured: { results } }
    },
  }
  const warnings: string[] = []
  const r = await collectStanding(ctxWith(session, [treat('med spa', false, true), treat('botox', false, true)]), { warn: m => warnings.push(m) })
  check(r.status === 'ok' && r.citySearches.length === 1 && r.citySearches[0].treatment === 'med spa', 'the readable keyword is kept, the unreadable one is reported', r.status === 'ok' ? r.citySearches.map(c => c.treatment).join() : r.reason)
}

function names(): void {
  out('\nF13: a profile name is not a longer competitor name')
  const brand = brandOf(ctxWith({ callStructured: async () => ({ text: '', structured: {} }) }, []))
  const dallas = mapOutcome(['Glow Med Spa Dallas', 'Other Spa'], HOUSTON, brand)
  check(dallas.mapPosition === null && dallas.mapWinners[0]?.name === 'Glow Med Spa Dallas', '"Glow Med Spa Dallas" is not the Houston profile "Glow Med Spa"', String(dallas.mapPosition))
  check(dallas.mapWinners[0]?.lookalike === true, 'it is named as a lookalike')
  check(mapOutcome(['Glow Med Spa Houston'], HOUSTON, brand).mapPosition === 1, 'the profile name plus its own city is the profile')
  check(mapOutcome(['Other', 'Glow Med Spa TX'], HOUSTON, brand).mapPosition === 2, 'the profile name plus its state abbreviation is the profile')
  check(mapOutcome(['Other', 'Glow Med Spa'], HOUSTON, brand).mapPosition === 2, 'an exact name is the profile')
}

function cityRows(): void {
  out('\nF13: a city row keeps the reads that worked')
  const brand = brandOf(ctxWith({ callStructured: async () => ({ text: '', structured: {} }) }, []))
  const t = treat('med spa', true, true)
  const source = { tool: 'get_serp_results', at: '2026-11-16T00:00:00Z' }
  const org: SerpItem[] = [{ type: 'organic', organicRank: 4, title: 'Glow', domain: 'glowmedspa.com' }, ...pack('Glow Med Spa')]
  const row = buildCityRow({ location: HOUSTON, treatment: t, query: 'med spa houston', reads: [null, org, org], brand, source })
  check(row !== null && row.mapPosition === 1 && row.websiteBest === 4 && row.websiteReads?.[0] === null, 'the first read failed: the row is built from the next one', JSON.stringify(row?.websiteReads))
  const allFailed = buildCityRow({ location: HOUSTON, treatment: t, query: 'q', reads: [null, null, null], brand, source })
  check(allFailed === null, 'every read failed: no row')
  const emptyFirst = buildCityRow({ location: HOUSTON, treatment: t, query: 'q', reads: [[], org, org], brand, source })
  check(emptyFirst?.mapPosition === 1, 'an empty map pack in one read does not hide the pack another read shows', String(emptyFirst?.mapPosition))
  const noPack = buildCityRow({ location: HOUSTON, treatment: t, query: 'q', reads: [[], [], []], brand, source })
  check(noPack !== null && noPack.mapPosition === null && noPack.mapWinners.length === 0, 'no pack in any read: a row with no position and no winners')
}

async function cap(): Promise<void> {
  out('\nF13: a refused call is not repeated')
  let calls = 0
  const refusing: ToolSession = { async callStructured() { calls++; const e = new Error('call cap of 90 reached'); e.name = 'CapExceeded'; throw e } }
  await collectStanding(ctxWith(refusing, [treat('med spa', true, false)]))
  check(calls === 1, 'a call refused for the cap is tried once', `${calls} calls`)
}

async function main(): Promise<number> {
  parsers()
  await doorCollection()
  await serpChunks()
  names()
  cityRows()
  await cap()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
