import { readFileSync } from 'fs'
import { join } from 'path'
import { crossChecks } from '../report/checks'
import { ReportData } from '../report/types'
import type { CollectContext } from '../report/collect/context'
import { resolveLocations } from '../report/collect/locations'
import { parseDoorRows } from '../report/collect/rankings'
import { collectProfiles } from '../report/collect/profiles'
import { GLOW_COMPANY, GLOW_LOCATIONS, NOW, RAW, makeStub, out } from './checkLocations'

// Usage: npx ts-node --transpile-only src/scripts/checkProfiles.ts
// Card R1.4. Replays the saved Glow responses (no network) through collectProfiles,
// validates the section against the contract, checks the derived tallies the same way
// report/checks.ts does, and prints rows and rivals against expected.json.
// Shape, schema or consistency failures exit 1; value differences are info.

interface ExpectedRow { locationId: string; label: string; reviews: number; rating: number; oneStar: number; claimed: boolean; categories: string[]; phone: string | null; rival: { name: string; area: string | null; reviews: number; rating: number } | null }
interface Expected { profiles: { rows: ExpectedRow[]; totalReviews: number; mostOneStar: { locationId: string; pct: number } | null } }

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

function expected(): Expected {
  const raw = JSON.parse(readFileSync(join(RAW, '../expected.json'), 'utf8')) as Record<string, unknown>
  return raw as unknown as Expected
}

async function buildCtx(session: CollectContext['session'], treatments: CollectContext['treatments']): Promise<CollectContext> {
  const r = await resolveLocations({ session, now: () => NOW }, { company: GLOW_COMPANY, locations: GLOW_LOCATIONS })
  return { company: { ...GLOW_COMPANY, domain: 'glowmedspa.com' }, locations: r.resolved, treatments, session, now: () => NOW }
}

const MED_SPA = [{ key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true }]

function compare(label: string, got: unknown, want: unknown): void {
  const same = JSON.stringify(got) === JSON.stringify(want)
  out(`     ${same ? 'same ' : 'info '} ${label}: ${same ? JSON.stringify(got) : `spec ${JSON.stringify(want)} -> ${JSON.stringify(got)}`}`)
}

type Section = Awaited<ReturnType<typeof collectProfiles>>

function compareRows(sec: Extract<Section, { status: 'ok' }>): void {
  const exp = expected().profiles
  sec.rows.forEach((r, i) => {
    const e = exp.rows[i]
    out(`  ${r.locationId}: ${r.label}`)
    compare('reviews', r.reviews, e.reviews); compare('rating', r.rating, e.rating); compare('oneStar', r.oneStar, e.oneStar)
    compare('claimed', r.claimed, e.claimed); compare('categories', r.categories, e.categories); compare('phone', r.phone, e.phone)
    compare('label', r.label, e.label)
    compare('rival', r.rival && { name: r.rival.name, area: r.rival.area, reviews: r.rival.reviews, rating: r.rival.rating }, e.rival)
    check(r.source.tool === 'get_business_profile' && (r.rival?.source.tool ?? '') === 'get_local_serp_results', `${r.locationId}: provenance names the tools`)
  })
  compare('totalReviews', sec.totalReviews, exp.totalReviews)
  compare('mostOneStar', sec.mostOneStar, exp.mostOneStar)
  check(sec.rows.map(r => r.categories.join()).join('|') === 'Medical spa,Facial spa,Laser hair removal,Spa,Tattoo removal|Medical spa|Laser hair removal', 'categories lose the " service" suffix, as the Spec prints them')
  check(sec.mostOneStar?.locationId === 'colleyville' && sec.mostOneStar.pct === 7.2, 'most one-star: Colleyville 7.2% (equals the Spec)')
}

async function scenarioA(ctx: CollectContext, warnings: string[]): Promise<Section> {
  const stub = makeStub()
  out('Scenario A: Glow, three locations, rival from the "med spa" door search (fresh profile calls)')
  const sec = await collectProfiles({ ...ctx, session: stub.session }, { warn: m => warnings.push(m) })
  check(sec.status === 'ok', `section status ok (calls made: ${stub.calls.join(', ')})`)
  if (sec.status === 'ok') {
    check(sec.rows.length === 3 && sec.rows.every(r => r.rival !== null), '3 rows, each with a rival')
    compareRows(sec)
  }
  return sec
}

async function scenarioB(ctx: CollectContext): Promise<void> {
  out('\nScenario B: profiles and door rows handed in (no calls at all)')
  const r = await resolveLocations({ session: makeStub().session, now: () => NOW }, { company: GLOW_COMPANY, locations: GLOW_LOCATIONS })
  const door = await Promise.all(ctx.locations.map(async l => {
    const got = await makeStub().session.callStructured('get_local_serp_results', { keyword: 'med spa', near: { latitude: l.latitude, longitude: l.longitude } })
    return { locationId: l.id, keyword: 'med spa', rows: parseDoorRows(got.structured), source: { tool: 'get_local_serp_results', query: 'med spa', at: NOW } }
  }))
  const second = makeStub()
  const sec = await collectProfiles({ ...ctx, session: second.session }, { profiles: r.profiles, doorRows: door })
  check(second.calls.length === 0 && sec.status === 'ok', 'no tool calls when profiles and door rows are supplied')
}

async function scenarioC(ctx: CollectContext, warnings: string[]): Promise<void> {
  out('\nScenario C: failures')
  const r = await resolveLocations({ session: makeStub().session, now: () => NOW }, { company: GLOW_COMPANY, locations: GLOW_LOCATIONS })
  const flaky = await collectProfiles({ ...ctx, session: makeStub(['get_local_serp_results']).session }, { profiles: r.profiles, warn: m => warnings.push(m) })
  check(flaky.status === 'ok' && flaky.rows.every(x => x.rival === null), 'door search failure: rival null, profile rows kept')
  const none = await collectProfiles({ ...ctx, session: makeStub(['get_business_profile']).session }, {})
  check(none.status === 'unavailable', `all profile calls fail: unavailable (${none.status === 'unavailable' ? none.reason : ''})`)
  const empty = await collectProfiles({ ...ctx, locations: [] }, {})
  check(empty.status === 'unavailable', `no location with a profile: unavailable (${empty.status === 'unavailable' ? empty.reason : ''})`)
  warnings.forEach(w => out(`     warn ${w}`))
}

function schemaCheck(sec: Section): void {
  out('\nSchema and consistency: the section dropped into expected.json must still validate')
  const full = JSON.parse(readFileSync(join(RAW, '../expected.json'), 'utf8')) as Record<string, unknown>
  delete full._notes
  const parsed = ReportData.safeParse({ ...full, profiles: sec })
  check(parsed.success, `ReportData accepts the section${parsed.success ? '' : `: ${parsed.error.issues[0]?.path.join('.')} ${parsed.error.issues[0]?.message}`}`)
  if (!parsed.success) return
  const issues = crossChecks(parsed.data).filter(i => i.startsWith('profiles.') || i.includes('locationId'))
  check(issues.length === 0, `profile cross-checks pass${issues.length ? `: ${issues.join('; ')}` : ''}`)
}

async function main(): Promise<number> {
  const ctx = await buildCtx(makeStub().session, MED_SPA)
  const warnings: string[] = []
  const sec = await scenarioA(ctx, warnings)
  await scenarioB(ctx)
  await scenarioC(ctx, warnings)
  schemaCheck(sec)
  out(fails.length ? `\nFAIL ${fails.length} check(s): ${fails.join('; ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
