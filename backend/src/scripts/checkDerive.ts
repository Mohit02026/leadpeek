import { readFileSync, rmSync, writeFileSync } from 'fs'
import { spawnSync } from 'child_process'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { crossChecks } from '../report/checks'
import { deriveAll, ledgerRows } from '../report/derive'
import type { Derived } from '../report/derive'
import { LIBRARY, MEASURE_KEY } from '../report/derive/plan'
import { FIX_TODAY_KINDS, pickFixToday } from '../report/derive/summary'
import { ReportData, isOk } from '../report/types'
import type { Finding } from '../report/types'
import { assemble, clean, coreUnavailable, noProfile, pickMeasured, someUnavailable, singleLocation } from './checkDeriveCases'

// Usage: npx ts-node --transpile-only src/scripts/checkDerive.ts
// Cards R2.2 + R2.3. Derives findings, summary, cover, plan, measurements and ledger rows from the
// measured sections of the Glow golden and from three degraded inputs (one location, sections
// unavailable, a clean company). Contract and consistency failures exit 1; wording and values that
// differ from expected.json are printed as info. No network, no AI.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
const info = (s: string): void => out(`info ${s}`)
const j = (v: unknown): string => JSON.stringify(v)

function loadGolden(): ReportData {
  const raw = JSON.parse(readFileSync(resolve(__dirname, '../../../research/seo-report/golden/glow/expected.json'), 'utf8')) as Record<string, unknown>
  delete raw._notes
  return ReportData.parse(raw)
}

// The golden's findings, plan and measurements are the target: contract-level parts must be equal,
// wording-level parts are reported.
function compareGolden(want: ReportData, got: Derived): void {
  check(j(got.findings.map(f => f.kind)) === j(want.findings.map(f => f.kind)), 'golden: finding kinds, in order')
  check(j(got.findings.map(f => f.locationId)) === j(want.findings.map(f => f.locationId)), 'golden: finding locationIds')
  check(j(got.plan.steps.map(s => s.key)) === j(want.plan.steps.map(s => s.key)), 'golden: plan step keys, in order')
  check(j(got.plan.steps.map(s => s.cites)) === j(want.plan.steps.map(s => s.cites)), 'golden: plan citations (ids, in order)')
  check(j(got.measurements.map(m => m.key)) === j(want.measurements.map(m => m.key)), 'golden: measurement row keys, in order')
  check(j(got.summary) === j(want.summary), 'golden: summary (focus location and fix-today finding)')
  check(j(got.cover) === j(want.cover), 'golden: cover counters')
  want.findings.forEach((w, i) => {
    const g = got.findings[i]
    if (!g) return
    if (g.severity !== w.severity) info(`finding ${w.id} ${w.kind}: severity ${g.severity}, golden ${w.severity}`)
    if (j(g.evidence) !== j(w.evidence)) info(`finding ${w.id} ${w.kind}: evidence ${g.evidence.map(e => e.path).join(' | ')}; golden ${w.evidence.map(e => e.path).join(' | ')}`)
  })
  want.plan.steps.forEach((w, i) => { const g = got.plan.steps[i]; if (g && g.when !== w.when) info(`step ${w.key}: when "${g.when}", golden "${w.when}"`) })
  want.measurements.forEach((w, i) => {
    const g = got.measurements[i]
    if (!g) return
    for (const f of ['label', 'today', 'target', 'rule'] as const) if (g[f] !== w[f]) info(`measurement ${w.key}.${f}: "${g[f]}", golden "${w[f]}"`)
    if (j(g.todayFrom) !== j(w.todayFrom)) info(`measurement ${w.key}.todayFrom: ${g.todayFrom.join(' | ')}, golden ${w.todayFrom.join(' | ')}`)
  })
}

// validateReport.ts is a CLI that exits the process, so the assembled object is written to a temp file and run through it.
function runValidateReport(name: string, d: ReportData): boolean {
  const file = join(tmpdir(), `derive-check-${name}.json`)
  writeFileSync(file, JSON.stringify(d))
  const backend = resolve(__dirname, '../..')
  const r = spawnSync(process.execPath, [require.resolve('ts-node/dist/bin.js'), '--transpile-only', 'src/scripts/validateReport.ts', file], { cwd: backend, encoding: 'utf8' })
  rmSync(file, { force: true })
  if (r.status !== 0) out(`${r.stdout}${r.stderr}`)
  return r.status === 0
}

const sectionOf = (path: string): string => path.split(/[.[]/)[0]

// Checks every run must pass, whatever the input.
function invariants(name: string, base: ReportData, run: Derived, full: ReportData): void {
  const at = (what: string): string => `${name}: ${what}`
  const parsed = ReportData.safeParse(full)
  check(parsed.success, at('assembled object parses as ReportData'))
  if (!parsed.success) parsed.error.issues.slice(0, 5).forEach(i => out(`     ${i.path.join('.')}: ${i.message}`))
  const issues = crossChecks(full)
  check(issues.length === 0, at('crossChecks has no issues'))
  issues.forEach(i => out(`     ${i}`))
  check(runValidateReport(name, full), at('validateReport.ts passes on the assembled object'))
  check(j(deriveAll(pickMeasured(base))) === j(run), at('derivation is deterministic'))
  check(run.findings.every((f, i) => f.id === i + 1), at('finding ids are 1..n in rule order'))
  check(run.plan.steps.length <= 7, at('at most 7 plan steps'))
  const order = [...LIBRARY.map(e => e.key.replace('{focus}', run.summary.focusLocationId)), MEASURE_KEY]
  const pos = run.plan.steps.map(s => order.indexOf(s.key))
  check(pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1])), at('plan steps follow library order, measure last'))
  const cited = new Set(run.plan.steps.flatMap(s => s.cites))
  const loose = run.findings.filter(f => f.severity !== 'info' && !cited.has(f.id))
  check(loose.length === 0, at(`every critical and warning finding is cited by a plan step${loose.length ? ` (uncited: ${loose.map(f => f.kind).join(', ')})` : ''}`))
  const dead = run.findings.flatMap(f => f.evidence.map(e => sectionOf(e.path))).filter(sec => sec in full && !isOk((full as unknown as Record<string, { status: string }>)[sec]))
  check(dead.length === 0, at('no finding cites an unavailable section'))
  const fix = run.summary.fixTodayFindingId
  check(fix === null || FIX_TODAY_KINDS.has(run.findings.find(f => f.id === fix)?.kind ?? 'ai-not-naming'), at('fix-today finding is an eligible kind'))
  const ledger = ledgerRows(pickMeasured(base), run.findings)
  check(ledger.length === run.findings.length && ledger.every((r, i) => r.id === run.findings[i].id), at(`ledger has one row per finding (${ledger.length})`))
  check(run.measurements.length <= 10 && new Set(run.measurements.map(m => m.key)).size === run.measurements.length, at('measurement keys are unique'))
}

function show(name: string, run: Derived, base: ReportData): void {
  out(`\n-- ${name}: ${run.findings.length} findings, ${run.plan.steps.length} steps, ${run.measurements.length} measurements, focus ${run.summary.focusLocationId}, fix-today ${run.summary.fixTodayFindingId}`)
  run.findings.forEach(f => out(`   #${f.id} ${f.severity.padEnd(8)} ${f.kind} @${f.locationId ?? '-'} <- ${f.evidence.map(e => e.path).join(', ')}`))
  run.plan.steps.forEach(s => out(`   step ${s.when.padEnd(15)} ${s.key} cites ${s.cites.join(',')}`))
  run.measurements.forEach(m => out(`   row ${m.key}: ${m.today} -> ${m.target} [${m.rule}]`))
  if (name === 'glow') ledgerRows(pickMeasured(base), run.findings).forEach(r => out(`   ledger ${r.id} [${r.scope}] ${r.finding} | ${r.evidence} | ${r.fix}`))
}

function runCase(name: string, base: ReportData): { run: Derived; full: ReportData } {
  const run = deriveAll(pickMeasured(base))
  const full = assemble(base, run)
  show(name, run, base)
  invariants(name, base, run, full)
  return { run, full }
}

function degraded(golden: ReportData): void {
  const one = runCase('single-location', singleLocation(golden))
  check(one.run.findings.every(f => f.locationId === null || f.locationId === 'houston'), 'single-location: no finding names a location that is gone')
  check(!one.run.findings.some(f => f.kind === 'closed-listing' || f.kind === 'profile-category-gap'), 'single-location: no closed listing (Colleyville) and no category gap (one profile to compare)')
  check(one.run.summary.focusLocationId === 'houston' && one.run.summary.fixTodayFindingId === 1, 'single-location: focus and fix-today stay Houston and finding 1')

  const some = runCase('ai-and-grids-unavailable', someUnavailable(golden))
  check(!some.run.findings.some(f => f.kind === 'ai-not-naming' || f.kind === 'grid-rival-leads'), 'ai-and-grids-unavailable: no AI or grid finding, and no "clear" claim in their place')
  check(!some.run.measurements.some(m => m.key === 'ai-named' || m.key.startsWith('grid-')), 'ai-and-grids-unavailable: no AI or grid measurement row')
  check(some.run.cover.mapGrids === 0 && some.run.cover.aiAssistants === 0, 'ai-and-grids-unavailable: cover counters are 0 for the sections that did not run')

  const core = runCase('standing-volumes-website-unavailable', coreUnavailable(golden))
  const kinds = new Set(core.run.findings.map(f => f.kind))
  check(!['city-map-pack-missing', 'authority-wrong-city', 'site-wrong-phone', 'site-duplicate-pages', 'site-broken-booking'].some(k => kinds.has(k as never)), 'standing-volumes-website-unavailable: no city, authority or site finding')
  check(core.run.summary.focusLocationId === 'houston', 'standing-volumes-website-unavailable: focus falls back to the first location')
  check(core.run.cover.searchesChecked === 0 && core.run.cover.pagesChecked === 0, 'standing-volumes-website-unavailable: cover counters are 0')

  const cl = runCase('clean-company', clean(golden))
  check(cl.run.findings.length === 0, 'clean-company: no findings')
  check(cl.run.plan.steps.length === 0, 'clean-company: plan has no steps (renderer shows the nothing-found variant, see log.md)')
  check(cl.run.summary.fixTodayFindingId === null, 'clean-company: fix-today is null')
  check(cl.run.measurements.some(m => m.key === 'reviews') && cl.run.measurements.every(m => !m.key.startsWith('city-')), 'clean-company: measurements keep the baseline rows and add no gap rows')
}

// Bug 1: severity first, then located before unlocated, then reach. A category gap (no location) never beats a located warning.
function fixTodayOrder(golden: ReportData): void {
  const m = pickMeasured(golden)
  const f = (id: number, kind: Finding['kind'], severity: Finding['severity'], locationId: string | null): Finding => ({ id, kind, severity, locationId, evidence: [{ path: 'meta.locations[0]' }] })
  check(pickFixToday(m, [f(1, 'profile-category-gap', 'warning', null), f(2, 'duplicate-profile', 'warning', 'colleyville')]) === 2, 'fix-today: a located warning beats a warning with no location')
  check(pickFixToday(m, [f(1, 'site-no-schema', 'warning', null), f(2, 'duplicate-profile', 'critical', 'colleyville')]) === 2, 'fix-today: a located critical beats a warning with no location')
  check(pickFixToday(m, [f(1, 'profile-category-gap', 'critical', null), f(2, 'duplicate-profile', 'critical', 'colleyville')]) === 2, 'fix-today: same severity, a located finding beats one with no location')
  check(pickFixToday(m, [f(1, 'profile-category-gap', 'warning', null), f(2, 'site-test-pages', 'info', 'houston')]) === 2, 'fix-today: the finding in plan step 1 (test pages, Week 1) wins over a Month 2 category gap, whatever the severity')
  check(pickFixToday(m, [f(1, 'profile-category-gap', 'warning', null)]) === 1, 'fix-today: a lone finding with no location is still picked')
}

// Bug 5: a company with no Google profile keeps its city searches; standing has zero door searches.
function noProfileCase(golden: ReportData): void {
  const np = runCase('no-profile', noProfile(golden))
  const st = noProfile(golden).standing
  check(isOk(st) && st.doorSearches.length === 0 && st.citySearches.length > 0 && st.tallies.doorSearches === 0, 'no-profile: standing is ok with zero door searches and the city searches kept')
  check(np.run.cover.searchesChecked === (isOk(st) ? st.citySearches.length : -1), 'no-profile: cover counts the city searches only')
  const kinds = new Set(np.run.findings.map(f => f.kind))
  check(!['duplicate-profile', 'closed-listing', 'different-business-name', 'grid-rival-leads', 'profile-category-gap'].some(k => kinds.has(k as never)), 'no-profile: no finding that needs a profile, other names or grids')
  check(np.run.findings.some(f => f.kind === 'city-map-pack-missing') && np.run.measurements.some(m => m.key.startsWith('city-')), 'no-profile: city findings and city measurement rows are still derived')
  check(!np.run.measurements.some(m => m.key.startsWith('grid-') || m.key === 'other-names' || m.key === 'reviews'), 'no-profile: no grid, other-names or reviews row')
}

function main(): number {
  const golden = loadGolden()
  const g = runCase('glow', golden)
  compareGolden(golden, g.run)
  degraded(golden)
  fixTodayOrder(golden)
  noProfileCase(golden)
  out(fails.length ? `\nFAIL ${fails.length} check(s):\n  ${fails.join('\n  ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

if (require.main === module) {
  try { process.exit(main()) } catch (e) { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) }
}
