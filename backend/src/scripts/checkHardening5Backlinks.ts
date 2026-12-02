import { readFileSync } from 'fs'
import { resolve } from 'path'
import { crossChecks } from '../report/checks'
import { buildBacklinks, brandNames, collectBacklinks, fetchBacklinks, isFailure } from '../report/collect/backlinks'
import type { CollectContext, ResolvedLocation, ToolSession } from '../report/collect/context'
import { deriveAll } from '../report/derive'
import { fallbackNarrative } from '../report/narrative/fallback'
import { validateNarrative } from '../report/narrative/validate'
import { pageOf, renderReport } from '../report/render'
import { compareReports } from '../report/run/compare'
import { Backlinks, ReportData, isOk } from '../report/types'
import { assemble, clone, pickMeasured } from './checkDeriveCases'

// Usage: cd backend && npx ts-node --transpile-only src/scripts/checkHardening5Backlinks.ts
// Offline. The backlinks overview carries its summary numbers and a list of referring domains. When the list does not come back the
// numbers are still real: the section keeps them, says the list was not read (listRead false), and nothing says "no lookalike
// domain" or "no directories" from a list nobody saw.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const HOUSTON: ResolvedLocation = {
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 29.7, longitude: -95.4, cid: 'cid-houston', profileTitle: 'Glow Med Spa', serpLocationName: 'Houston,Texas,United States',
}
const ctxWith = (session: ToolSession): CollectContext => ({
  company: { name: 'Glow Med Spa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com/' }, locations: [HOUSTON], treatments: [], session, now: () => '2026-11-16T00:00:00Z',
})

const SUMMARY = { rank: 34, backlinks: 971, referringDomains: 527 }
const row = (domain: string, backlinks: number): Record<string, unknown> => ({ domain, backlinks, rank: 10, spamScore: 1, firstSeen: '2019-03-01' })
const overview = (rows: unknown, summary = SUMMARY): unknown => ({ overview: { overview: { summary } }, ...(rows === undefined ? {} : { referringDomains: { rows } }) })
const serving = (structured: unknown): ToolSession => ({ async callStructured() { return { text: '', structured } } })
const failing: ToolSession = { async callStructured() { throw new Error('the connection was reset') } }

async function collecting(): Promise<void> {
  out('\ncollector: numbers kept, list not read')
  for (const [name, rows] of [['no list at all', undefined], ['an empty list while 527 domains were counted', []]] as const) {
    const ctx = ctxWith(serving(overview(rows)))
    const fetched = await fetchBacklinks(ctx)
    const built = isFailure(fetched) ? null : buildBacklinks(fetched.parsed, fetched.source, brandNames(ctx), ctx)
    const ok = built !== null && built.status === 'ok'
    check(ok && built.overview.referringDomains === 527 && built.overview.totalLinks === 971 && built.overview.authorityScore === 34, `${name}: the summary numbers are kept`, built?.status)
    check(ok && built.listRead === false && built.lookalikeDomain === null && built.directories.domains.length === 0, `${name}: listRead false, no lookalike, no directories`, ok ? String(built.listRead) : '')
    check(ok && Backlinks.safeParse(built).success, `${name}: fits the contract`)
  }
  const ctx = ctxWith(serving(overview([row('yelp.com', 50), row('other.com', 3)])))
  const read = await collectBacklinks(ctx)
  check(read.status === 'ok' && read.listRead === true && read.directories.domains.includes('yelp.com'), 'a list that came back: listRead true and the lists are real', read.status === 'ok' ? String(read.listRead) : read.reason)
  const none = await collectBacklinks(ctxWith(serving(overview(undefined, { rank: 0, backlinks: 0, referringDomains: 0 }))))
  check(none.status === 'ok' && none.listRead === true && none.directories.domains.length === 0, 'nothing counted and no list is a real empty list: listRead true')
  const dead = await collectBacklinks(ctxWith(failing))
  check(dead.status === 'unavailable', 'the overview call itself failing is still unavailable, with no numbers')
  const odd = await collectBacklinks(ctxWith(serving({ nope: 1 })))
  check(odd.status === 'unavailable', 'an overview of the wrong shape is still unavailable')
}

// ---------- the report built from the Glow golden ----------

function golden(): ReportData {
  const raw = JSON.parse(readFileSync(resolve(__dirname, '../../../research/seo-report/golden/glow/expected.json'), 'utf8')) as Record<string, unknown>
  delete raw._notes
  return ReportData.parse(raw)
}

function world(listRead: boolean): ReportData {
  const d = clone(golden())
  const b = d.backlinks
  if (!isOk(b)) throw new Error('golden backlinks')
  if (!listRead) Object.assign(b, { listRead: false, lookalikeDomain: null, directories: { ...b.directories, domains: [] } })
  const full = assemble(d, deriveAll(pickMeasured(d)))
  return { ...full, narrative: fallbackNarrative(full) }
}

function schema(): void {
  out('\nschema')
  const g = golden()
  check(isOk(g.backlinks) && g.backlinks.listRead === true, 'saved data without the field reads as "the list was read"')
}

function deriving(): void {
  out('\nderive and narrative')
  const unread = world(false)
  const read = world(true)
  check(!unread.findings.some(f => f.kind === 'lookalike-domain-links') && read.findings.some(f => f.kind === 'lookalike-domain-links'), 'no lookalike-domain finding without the list, and the finding is there with it')
  check(unread.findings.some(f => f.kind === 'authority-wrong-city'), 'the authority finding still reads the summary numbers')
  check(crossChecks(unread).length === 0, 'cross-checks of the changed data are clean', crossChecks(unread).join(' | '))
  const n = unread.narrative.backlinks
  check(/527 websites link to you/.test(n.authorityText), 'the narrative keeps the summary numbers', n.authorityText)
  check(/list unavailable/i.test(n.lookalikeText) && !/found no lookalike/i.test(n.lookalikeText), 'the lookalike line says the list is unavailable, not "found no lookalike domain"', n.lookalikeText)
  check(/list unavailable/i.test(n.whatYouHave) && !/found no review directories/i.test(n.whatYouHave), 'the directories line says the list is unavailable, not "found no directories"', n.whatYouHave)
  const issues = validateNarrative(unread, unread.narrative)
  check(issues.length === 0, 'the template narrative passes the validator', issues.map(i => `${i.slot}: ${i.reason}`).join(' | '))
  check(/list of sites linking to you was unavailable/i.test(unread.narrative.summary.notWorking), 'page 2 "what is not working" names the unavailable list', unread.narrative.summary.notWorking)
  const cmp = compareReports(unread, golden()).find(r => r.section === 'backlinks' && /list/.test(r.item))
  check(!!cmp && cmp.level === 'diff', 'the run comparison reports a list that was not read as a structure difference', cmp ? `${cmp.actual} vs ${cmp.expected}` : 'no row')
}

function rendering(): void {
  out('\nrender: pages 2 and 7')
  const unread = world(false)
  const p7 = pageOf(renderReport(unread), 7)
  check(/>527</.test(p7) && /List unavailable/.test(p7), 'page 7 shows the summary numbers and "List unavailable"')
  check(!/We found no lookalike domain/.test(p7) && !/>0<\/div>/.test(p7), 'and no "0" lookalike card or "no lookalike" sentence')
  const aiText = clone(unread)
  Object.assign(aiText.narrative.backlinks, { lookalikeText: 'We found no lookalike domain linking to you.', whatYouHave: 'We found no review directories that link to you.' })
  const guarded = pageOf(renderReport(aiText), 7)
  check(!/found no lookalike/.test(guarded) && !/found no review directories/.test(guarded), 'page 7 does not print written text that claims "none found" when the list is unavailable')
  const read = pageOf(renderReport(world(true)), 7)
  check(!/List unavailable/.test(read), 'a list that was read prints no "List unavailable"')
  const noFix = clone(unread)
  noFix.summary.fixTodayFindingId = null
  check(/list of sites linking to you was unavailable/i.test(renderReport(noFix).pages[1]), 'page 2 says the list was unavailable where it names the checks left open')
  check(!/list of sites linking to you was unavailable/i.test(renderReport({ ...clone(world(true)), summary: { ...world(true).summary, fixTodayFindingId: null } }).pages[1]), 'and says nothing when the list was read')
}

async function main(): Promise<number> {
  await collecting()
  schema()
  deriving()
  rendering()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
