import { readFileSync } from 'fs'
import { resolve } from 'path'
import { crossChecks } from '../report/checks'
import type { CollectContext, ResolvedLocation, ToolSession, Treatment } from '../report/collect/context'
import { brandOf, buildCityRow, buildStanding, collectStanding } from '../report/collect/rankings'
import type { SerpItem } from '../report/collect/rankings'
import { deriveAll, ledgerRows } from '../report/derive'
import { fallbackNarrative } from '../report/narrative/fallback'
import { validateNarrative } from '../report/narrative/validate'
import { pageOf, renderReport } from '../report/render'
import { ReportData, Standing, isOk } from '../report/types'
import { assemble, clone, pickMeasured } from './checkDeriveCases'

// Usage: cd backend && npx ts-node --transpile-only src/scripts/checkHardening5Standing.ts
// Offline. A city search that showed no map pack at all is its own state: it is not "not in the pack", it creates no
// "you are missing from the pack" finding, and every count and sentence that reads it stays consistent.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const HOUSTON: ResolvedLocation = {
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 29.7, longitude: -95.4, cid: 'cid-houston', profileTitle: 'Glow Med Spa', serpLocationName: 'Houston,Texas,United States',
}
const treat = (keyword: string): Treatment => ({ key: keyword.replace(/ /g, '-'), keyword, perDoor: false, perCity: true })
const ctxWith = (session: ToolSession): CollectContext => ({
  company: { name: 'Glow Med Spa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com/' }, locations: [HOUSTON], treatments: [treat('med spa')], session, now: () => '2026-11-16T00:00:00Z',
})
const pack = (...titles: string[]): SerpItem[] => titles.map(title => ({ type: 'local_pack', title, organicRank: null, domain: null }))
const organic: SerpItem[] = [{ type: 'organic', organicRank: 4, title: 'Glow', domain: 'glowmedspa.com' }]
const source = { tool: 'get_serp_results', at: '2026-11-16T00:00:00Z' }

function collector(): void {
  out('\ncollector: the row says whether a pack was shown')
  const brand = brandOf(ctxWith({ callStructured: async () => ({ text: '', structured: {} }) }))
  const row = (reads: Array<SerpItem[] | null>) => buildCityRow({ location: HOUSTON, treatment: treat('med spa'), query: 'med spa houston', reads, brand, source })
  const none = row([organic, organic, organic])
  check(none?.noMapPack === true && none.mapPosition === null && none.mapWinners.length === 0, 'results with organic rows and no map pack: noMapPack, no position, no winners', JSON.stringify(none?.noMapPack))
  const missing = row([pack('Other One', 'Other Two', 'Other Three'), organic, organic])
  check(missing?.noMapPack === false && missing.mapPosition === null && missing.mapWinners.length === 3, 'a pack that does not list the clinic: not in the pack, with its three winners', JSON.stringify(missing?.noMapPack))
  const other = row([[], [...organic, ...pack('Glow Med Spa')], organic])
  check(other?.noMapPack === false && other.mapPosition === 1, 'a pack seen in one read is a pack, even when another read shows none', JSON.stringify(other?.noMapPack))
  const ads = row([pack('My Ad Center'), organic, organic])
  check(ads?.noMapPack === true, 'a pack made only of the "My Ad Center" row is no map pack', JSON.stringify(ads?.noMapPack))
  const empty = row([[], [], []])
  check(empty?.noMapPack === true && empty.mapPosition === null, 'three empty reads: no map pack shown')
  check(row([null, null, null]) === null, 'every read failed: no row, never "no pack"')
  const lead = row([pack('Glow Med Spa', 'X'), organic, organic])
  check(lead?.noMapPack === false && lead.mapPosition === 1, 'the clinic leads the pack: a pack was shown')
}

function tallies(): void {
  out('\ncollector: tallies')
  const brand = brandOf(ctxWith({ callStructured: async () => ({ text: '', structured: {} }) }))
  const mk = (reads: Array<SerpItem[] | null>, q: string) => buildCityRow({ location: HOUSTON, treatment: treat('med spa'), query: q, reads, brand, source })
  const rows = [mk([organic, organic, organic], 'a'), mk([pack('X', 'Y'), organic, organic], 'b'), mk([pack('Glow Med Spa'), organic, organic], 'c')].flatMap(r => (r ? [r] : []))
  const s = buildStanding([], rows, ['houston'])
  const t = s.status === 'ok' ? s.tallies.city[0] : undefined
  check(t?.searches === 3 && t.inTop3 === 1 && t.noPack === 1, 'searches counts every row, inTop3 only packs that list the clinic, noPack the rows with no pack', JSON.stringify(t))
}

async function endToEnd(): Promise<void> {
  out('\ncollector: through collectStanding')
  const session: ToolSession = {
    async callStructured(_name, args) {
      const queries = args.queries as Array<{ keyword: string }>
      return { text: '', structured: { results: queries.map(q => ({ keyword: q.keyword, ok: true, items: [{ type: 'organic', organicRank: 3, title: 'Glow', domain: 'glowmedspa.com' }] })) } }
    },
  }
  const r = await collectStanding(ctxWith(session))
  check(r.status === 'ok' && r.citySearches[0]?.noMapPack === true && r.tallies.city[0]?.noPack === 1, 'a SERP with no local pack becomes a noMapPack row and tally', r.status === 'ok' ? JSON.stringify(r.citySearches[0]?.noMapPack) : r.reason)
}

// ---------- the report built from the Glow golden ----------

function golden(): ReportData {
  const raw = JSON.parse(readFileSync(resolve(__dirname, '../../../research/seo-report/golden/glow/expected.json'), 'utf8')) as Record<string, unknown>
  delete raw._notes
  return ReportData.parse(raw)
}

// Houston searches [0..n) showed no pack at all; tallies are recounted by hand so this does not lean on the derive helpers.
function world(noPackRows: number[]): ReportData {
  const d = clone(golden())
  const s = d.standing
  if (!isOk(s)) throw new Error('golden standing')
  noPackRows.forEach(i => { Object.assign(s.citySearches[i], { mapPosition: null, mapWinners: [], noMapPack: true }) })
  for (const t of s.tallies.city) {
    const rows = s.citySearches.filter(r => r.locationId === t.locationId)
    Object.assign(t, { searches: rows.length, inTop3: rows.filter(r => r.mapPosition !== null && r.mapPosition <= 3).length, noPack: rows.filter(r => r.noMapPack).length })
  }
  const full = assemble(d, deriveAll(pickMeasured(d)))
  return { ...full, narrative: fallbackNarrative(full) }
}

const findingsOf = (d: ReportData, kind: string) => d.findings.filter(f => f.kind === kind)

function schema(): void {
  out('\nschema')
  const g = golden()
  check(isOk(g.standing) && g.standing.citySearches.every(r => r.noMapPack === false), 'saved data without the field reads as "a pack was shown"')
  const none = world([0, 1, 2, 3])
  check(Standing.safeParse(none.standing).success, 'a standing with noMapPack rows fits the contract')
}

function deriving(): void {
  out('\nderive: no pack is not a missing-from-the-pack finding')
  const all = world([0, 1, 2, 3])
  check(findingsOf(all, 'city-map-pack-missing').length === 0, 'every Houston search showed no pack: no city-map-pack-missing finding', findingsOf(all, 'city-map-pack-missing').map(f => f.severity).join())
  check(findingsOf(all, 'authority-wrong-city').length === 0, 'and no "authority is not winning the city map pack" finding either')
  const cityToday = all.measurements.filter(m => m.key.startsWith('city-')).map(m => m.today).join(' | ')
  check(!/not in the map pack/i.test(cityToday) && /no map pack/i.test(cityToday), 'measurement rows say no map pack was shown, not "not in the map pack"', cityToday)
  const targets = all.measurements.filter(m => m.key.startsWith('city-')).map(m => `${m.rule}`).join()
  check(!/map-pack/.test(targets), 'and no target is to win a pack that does not exist', targets)
  check(crossChecks(all).length === 0, 'cross-checks of the changed data are clean', crossChecks(all).join(' | '))

  const mixed = world([0])
  const f = findingsOf(mixed, 'city-map-pack-missing')[0]
  const paths = f?.evidence.map(e => e.path).join() ?? ''
  check(!!f && f.severity === 'critical' && !paths.includes('citySearches[0]') && paths.includes('citySearches[1]') && paths.includes('citySearches[3]'), 'one search with no pack, three with a pack that omits the clinic: the finding cites only the three', paths)
  const rows = isOk(mixed.standing) ? ledgerRows(pickMeasured(mixed), mixed.findings).filter(r => r.id === f?.id) : []
  check(rows.length === 1 && /3 of 3/.test(rows[0].finding) && /no map pack/i.test(rows[0].finding), 'the ledger counts only the searches that showed a pack and says one showed none', rows[0]?.finding)

  const half = world([0, 1])
  check(findingsOf(half, 'city-map-pack-missing').length === 1, 'two searches with a pack, both missing the clinic: still a finding')
}

function narrative(): void {
  out('\nnarrative: the wording')
  const all = world([0, 1, 2, 3])
  const n = all.narrative
  check(validateNarrative(all, n).length === 0, 'the template narrative passes the validator', validateNarrative(all, n).map(i => `${i.slot}: ${i.reason}`).join(' | '))
  check(/no map pack/i.test(n.standing.callout) && !/Houston: in the map pack for 0 of 4/.test(n.standing.callout), 'page 3 callout says no pack showed instead of "0 of 4"', n.standing.callout)
  check(!/not in the map pack/i.test(n.summary.notWorking) && !/missing from/i.test(JSON.stringify(n)), 'nothing says the client is missing from or not in a pack that does not exist', n.summary.notWorking)
  check(/no map pack/i.test(n.summary.cityText), 'the page 2 city line says no pack showed', n.summary.cityText)
  const mixed = world([0])
  check(/0 of 4/.test(mixed.narrative.standing.callout) && /1 showed no map pack/.test(mixed.narrative.standing.callout), 'a mixed city says "0 of 4" and "1 showed no map pack"', mixed.narrative.standing.callout)
  const mf = findingsOf(mixed, 'city-map-pack-missing')[0]
  const text = JSON.stringify(mixed.narrative.summary) + JSON.stringify(mixed.narrative.plan)
  check(!!mf && validateNarrative(mixed, mixed.narrative).length === 0, 'the mixed narrative also passes the validator', validateNarrative(mixed, mixed.narrative).map(i => i.reason).join(' | ') + text.length)
}

function rendering(): void {
  out('\nrender: pages 2 and 3')
  const all = world([0, 1, 2, 3])
  const rendered = renderReport(all)
  const p3 = pageOf(rendered, 3)
  check((p3.match(/No map pack/g) ?? []).length === 4 && !/Not in top 3/.test(p3), 'page 3 prints "No map pack" for the four searches and no "Not in top 3"', String((p3.match(/No map pack/g) ?? []).length))
  const houston = (p3.split('Searched across each city')[1] ?? '').split('med spa colleyville')[0]
  check(houston.includes('laser nail fungus removal houston') && !/You lead the map|on the map/.test(houston), 'page 3 names no map winner and no map leader on the no-pack rows', houston.match(/class="cc4 wins">[^<]*/g)?.join(' | ') ?? '')
  const p2 = pageOf(rendered, 2)
  check(/class="num mute">—<\/div><div class="t3">Houston map packs/.test(p2), 'page 2 shows a dash, not "0 of 4", on the Houston map pack card', (p2.match(/<div class="num[^>]*>[^<]*<\/div><div class="t3">Houston map packs/g) ?? []).join())
  const mixed = renderReport(world([0]))
  check((pageOf(mixed, 3).match(/No map pack/g) ?? []).length === 1 && (pageOf(mixed, 3).match(/Not in top 3/g) ?? []).length === 3, 'a mixed city prints one "No map pack" and three "Not in top 3"')
  check(/class="num bad">0 of 4<\/div><div class="t3">Houston map packs/.test(pageOf(mixed, 2)), 'page 2 keeps "0 of 4" on the Houston card for the mixed city, the same count as the callout')
}

async function main(): Promise<number> {
  collector()
  tallies()
  await endToEnd()
  schema()
  deriving()
  narrative()
  rendering()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
