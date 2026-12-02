import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { OpenSeoError } from '../services/openseo'
import { crossChecks } from '../report/checks'
import type { ResolvedLocation, Treatment } from '../report/collect/context'
import { deriveAll, ledgerRows } from '../report/derive'
import { fallbackNarrative } from '../report/narrative/fallback'
import { narrativeUser } from '../report/narrative/prompt'
import { validateNarrative } from '../report/narrative/validate'
import { pageOf, renderReport } from '../report/render'
import { parseRunConfig } from '../report/run/config'
import { standing } from '../report/run/collect'
import type { Env } from '../report/run/collect'
import { renderFiles } from '../report/run/output'
import { validateData } from '../report/run/assemble'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { ReportData, Standing, isOk } from '../report/types'
import type { ReportBody } from '../report/narrative/corpus'
import { assemble, clone, pickMeasured } from './checkDeriveCases'

// Usage: cd backend && npx tsx src/scripts/checkHardening10Standing.ts
// Offline (one local Chrome render at the end). The door searches are paid for before the city searches run, so a city half that fails
// or is skipped on purpose must not throw the door half away: standing is ok with the door rows, an empty city part and a reason that
// every page, finding rule, template and prompt reads honestly. The bbhoneybee first run lost its page 3 this way.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

// ---------- the collector, through the run stage ----------

const place = (id: string, city: string, serpLocationName: string, cid: string): ResolvedLocation => ({
  id, label: city, city, region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 29.7, longitude: -95.4, cid, profileTitle: 'Glow Med Spa', serpLocationName,
})
const HOUSTON = place('houston', 'Houston', 'Houston,Texas,United States', 'cid-houston')
const PLANO = place('plano', 'Plano', 'Plano,Texas,United States', '')
const TREATMENTS: Treatment[] = [{ key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true }]

interface Mode { door: 'ok' | 'fail'; city: 'ok' | 'fail' }
const doorReply = (): unknown => ({ results: Array.from({ length: 12 }, (_, i) => ({ title: `Spa ${i + 1}`, cid: i === 3 ? 'cid-houston' : `c${i}`, rank_group: i + 1 })) })
const cityReply = (args: Record<string, unknown>): unknown => ({
  results: (args.queries as Array<{ keyword: string }>).map(q => ({ keyword: q.keyword, ok: true, items: [{ type: 'local_pack', title: 'Glow Med Spa' }, { type: 'organic', organicRank: 3, title: 'Glow', domain: 'glowmedspa.com' }] })),
})

function env(resolved: ResolvedLocation[], forCity: ResolvedLocation[], mode: Mode, sent: string[], warnings: string[] = []): Env {
  const transport: Transport = async (tool, args) => {
    sent.push(tool)
    if (tool === 'get_local_serp_results' && mode.door === 'fail') throw new OpenSeoError('Internal SE Server Error')
    if (tool === 'get_serp_results' && mode.city === 'fail') throw new OpenSeoError('Internal SE Server Error')
    return { text: '', structured: tool === 'get_local_serp_results' ? doorReply() : tool === 'get_serp_results' ? cityReply(args) : {} }
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-h10-'))
  const session = new RunSession({ runDir: dir, transport, projectId: 'p', maxCalls: 100 } as ConstructorParameters<typeof RunSession>[0])
  const config = parseRunConfig({ company: { name: 'Glow Med Spa', url: 'https://glowmedspa.com' }, locations: [{ city: 'Houston' }] })
  const pairs = forCity.map(l => ({ locationId: l.id, treatmentKey: 'med-spa', keyword: 'med spa', cityQuery: `med spa ${l.city.toLowerCase()}`, volume: null }))
  const located = { forCity, resolved, contactUrl: undefined }
  return { config, located, plan: { treatments: TREATMENTS, pairs }, session, o: {}, notes: { warn: (_p: number, m: string) => warnings.push(m), add: () => undefined } } as unknown as Env
}

async function collector(): Promise<void> {
  out('\n(a) door searches kept when the city half fails or is skipped')
  const sent: string[] = []
  const warnings: string[] = []
  const failed = await standing(env([HOUSTON], [HOUSTON], { door: 'ok', city: 'fail' }, sent, warnings))
  check(failed.status === 'ok' && failed.doorSearches.length === 1 && failed.doorSearches[0].position === 4, 'door ok, every city read fails: standing is ok and keeps the door row', failed.status === 'ok' ? String(failed.doorSearches[0]?.position) : failed.reason)
  check(failed.status === 'ok' && failed.citySearches.length === 0 && failed.tallies.city.length === 0 && failed.tallies.doorSearches === 1, 'the city part is empty and the door tallies still count the door search')
  check(failed.status === 'ok' && /could not be read/.test(failed.cityNotRun ?? ''), 'a reason says the city results could not be read', failed.status === 'ok' ? failed.cityNotRun : '')
  check(Standing.safeParse(failed).success, 'it fits the contract')
  check(warnings.some(w => /city searches/.test(w)), 'the failed city reads are still reported as warnings', warnings.join(' | '))

  sent.length = 0
  const skipped = await standing(env([{ ...HOUSTON, serpLocationName: '' }], [{ ...HOUSTON, serpLocationName: '' }], { door: 'ok', city: 'ok' }, sent))
  check(!sent.includes('get_serp_results') && skipped.status === 'ok' && skipped.doorSearches.length === 1 && skipped.citySearches.length === 0, 'a city with no Google search location name: no city call, door kept')
  check(skipped.status === 'ok' && /Google search location name/.test(skipped.cityNotRun ?? ''), 'and the reason names the missing location name', skipped.status === 'ok' ? skipped.cityNotRun : '')

  const bothDown = await standing(env([HOUSTON], [HOUSTON], { door: 'fail', city: 'fail' }, []))
  check(bothDown.status === 'unavailable', 'door and city both failed: still unavailable', bothDown.status)
}

async function otherShapes(): Promise<void> {
  out('\n(d) the other shapes are as before')
  const both = await standing(env([HOUSTON], [HOUSTON], { door: 'ok', city: 'ok' }, []))
  check(both.status === 'ok' && both.doorSearches.length === 1 && both.citySearches.length === 1 && both.cityNotRun === undefined && both.tallies.city[0]?.searches === 1, 'both halves ok: door and city rows, no reason')
  const cityOnly = await standing(env([], [PLANO], { door: 'ok', city: 'ok' }, []))
  check(cityOnly.status === 'ok' && cityOnly.doorSearches.length === 0 && cityOnly.citySearches.length === 1 && cityOnly.cityNotRun === undefined, 'no profile: city searches only, zero door searches (the reverse case)')
  const mixed = await standing(env([HOUSTON], [HOUSTON, PLANO], { door: 'ok', city: 'ok' }, []))
  check(mixed.status === 'ok' && mixed.doorSearches.length === 1 && mixed.citySearches.length === 2, 'a profiled and a profile-less location: both searched and merged')
  const lostDoors = await standing(env([HOUSTON], [HOUSTON, PLANO], { door: 'fail', city: 'ok' }, []))
  check(lostDoors.status === 'ok' && lostDoors.doorSearches.length === 0 && lostDoors.citySearches.length === 2, 'a failed door search no longer hides the city searches of the other locations')
  const doorOnlyPlusRest = await standing(env([HOUSTON], [HOUSTON, PLANO], { door: 'ok', city: 'fail' }, []))
  check(doorOnlyPlusRest.status === 'ok' && doorOnlyPlusRest.doorSearches.length === 1 && doorOnlyPlusRest.citySearches.length === 0 && !!doorOnlyPlusRest.cityNotRun, 'with a profile-less location whose city reads also fail: door kept, reason given')
  const none = await standing(env([], [PLANO], { door: 'ok', city: 'fail' }, []))
  check(none.status === 'unavailable', 'no door search and no city search: unavailable')
}

// ---------- the report built from the Glow golden ----------

function golden(): ReportData {
  const raw = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../research/seo-report/golden/glow/expected.json'), 'utf8')) as Record<string, unknown>
  delete raw._notes
  return ReportData.parse(raw)
}

const REASON = 'the location has no Google search location name; the search results for the city could not be read'

function world(base: ReportData, reason: string | null): ReportData {
  const d = clone(base)
  const s = d.standing
  if (!isOk(s)) throw new Error('golden standing')
  if (reason) Object.assign(s, { citySearches: [], cityNotRun: reason, tallies: { ...s.tallies, city: [] } })
  // Other names read their map pack spots from the city searches the standing holds (run/recorded.ts citySerps), so none exist here either.
  if (reason && isOk(d.otherNames)) d.otherNames.items.forEach(i => { i.mapPackSearches = [] })
  const full = assemble(d, deriveAll(pickMeasured(d)))
  return { ...full, narrative: fallbackNarrative(full as unknown as ReportBody) }
}

const textOf = (d: ReportData, kind: string): number => d.findings.filter(f => f.kind === kind).length
const LINE = `City searches were not run: ${REASON}.`

function deriving(d: ReportData): void {
  out('\n(b) derive and the checks')
  check(ReportData.safeParse(d).success && Standing.safeParse(d.standing).success, 'the data fits the contract')
  check(crossChecks(d).length === 0, 'the cross-checks are clean', crossChecks(d).join(' | '))
  check(textOf(d, 'city-map-pack-missing') === 0 && textOf(d, 'authority-wrong-city') === 0, 'no city-map-pack-missing and no authority-wrong-city finding from searches that were not run')
  check(!d.measurements.some(m => m.key.startsWith('city-')), 'no "what we track" row for a city search')
  check(d.cover.searchesChecked === (isOk(d.standing) ? d.standing.doorSearches.length : -1), 'the cover counts the door searches only', String(d.cover.searchesChecked))
  const rows = ledgerRows(pickMeasured(d), d.findings).map(r => `${r.finding} ${r.evidence ?? ''}`).join(' ')
  check(!/city search|map pack/i.test(rows), 'the ledger claims no city search', rows.slice(0, 120))
  const bad = clone(d)
  if (isOk(bad.standing)) delete (bad.standing as { cityNotRun?: string }).cityNotRun
  check(crossChecks(bad).some(i => /cityNotRun/.test(i)), 'an empty city part with no reason fails the cross-checks')
  const both = clone(d)
  if (isOk(both.standing)) Object.assign(both.standing, { citySearches: [], doorSearches: [], tallies: { ...both.standing.tallies, doorSearches: 0, doorNumberOne: 0, doorTop3: 0 } })
  check(crossChecks(both).some(i => /neither/.test(i)), 'no door search and no city search fails the cross-checks')
  const liar = clone(golden())
  if (isOk(liar.standing)) liar.standing.cityNotRun = 'x'
  check(crossChecks(liar).some(i => /cityNotRun/.test(i)), 'a reason next to city searches that were held fails the cross-checks')
}

function narrative(d: ReportData): void {
  out('\n(2) the words')
  const n = d.narrative
  const issues = validateNarrative(d as unknown as ReportBody, n)
  check(issues.length === 0, 'the template narrative passes the wording checker', issues.map(i => `${i.slot}: ${i.reason}`).join(' | '))
  check(n.summary.cityText.startsWith(LINE), 'summary.cityText opens with the not-run sentence', n.summary.cityText)
  check(n.standing.callout.startsWith(LINE) && /#1/.test(n.standing.callout), 'standing.callout says it and then gives the door result', n.standing.callout)
  check(!/map pack for \d|in the map pack/i.test(JSON.stringify(n.standing) + n.summary.cityText + n.summary.notWorking), 'no sentence claims a city map pack result')
  const prompt = narrativeUser(d as unknown as ReportBody)
  check(prompt.includes('"standing.cities"') && prompt.includes(LINE), 'the prompt tells the model through <unavailable>, with the reason')
  check(!narrativeUser(golden() as unknown as ReportBody).includes('standing.cities'), 'a run with city searches adds nothing to <unavailable>')
}

function pages(d: ReportData): void {
  out('\n(c) pages 2 and 3')
  const rendered = renderReport(d)
  const p = rendered.pages
  check(p.length === 13, 'thirteen pages', String(p.length))
  check(pageOf(rendered, 3).includes(LINE) && !/class="cc4 wins"/.test(pageOf(rendered, 3)) && !/Map pack<\/div>/.test(pageOf(rendered, 3)), 'page 3 prints the sentence in place of the city rows and header', (pageOf(rendered, 3).match(/City searches were not run[^<]*/) ?? [''])[0])
  check(/class="nm">/.test(pageOf(rendered, 3)) && pageOf(rendered, 3).includes('From each front door'), 'page 3 still shows the door rows')
  check(!/City: Google desktop/.test(pageOf(rendered, 3)), 'the page 3 source line does not describe city columns')
  check(p[1].includes(LINE) && /class="num mute">—<\/div><div class="t3">[^<]*map packs/.test(p[1]), 'page 2 shows a dash and the sentence on the city card', (p[1].match(/City searches were not run[^<]*/) ?? [''])[0])
}

async function realRender(d: ReportData): Promise<void> {
  out('\n(c) the real renderer')
  const checked = validateData(d)
  check(checked.ok, 'validateData accepts the data', checked.ok ? '' : checked.issues.slice(0, 2).join(' | '))
  if (!checked.ok) return
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-h10-render-'))
  try {
    const r = await renderFiles(checked.data, dir)
    check(r.pdfPages === 13, `the PDF has 13 pages (${r.pdfPages})`)
    check(r.problems.length === 0, `0 layout problems (${r.problems.slice(0, 3).join(' | ')})`)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}

async function main(): Promise<number> {
  await collector()
  await otherShapes()
  const base = golden()
  const d = world(base, REASON)
  deriving(d)
  narrative(d)
  pages(d)
  const whole = world(base, null)
  check(crossChecks(whole).length === 0 && !/not run/.test(pageOf(renderReport(whole), 3)) && /class="cc4 wins"/.test(pageOf(renderReport(whole), 3)), '(d) the golden with both halves renders its city rows and no "not run" line')
  check(textOf(whole, 'city-map-pack-missing') + whole.measurements.filter(m => m.key.startsWith('city-')).length > 0, '(d) and still derives its city finding and rows')
  await realRender(d)
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
