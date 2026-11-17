import { HandoffPending } from '../ai/pitchJson'
import { normalise } from '../pitch/fetch/text'
import { runExtract } from '../pitch/extract/goldenStage'
import { selfTest } from '../pitch/extract/selfTest'
import { selfTestRules } from '../pitch/extract/selfTestRules'
import type { ExtractRun } from '../pitch/extract/goldenStage'
import { listFixtures } from '../pitch/golden/fixtures'
import { areaName, gradeList, gradeReviews } from '../pitch/golden/grade'
import { loadHtml } from '../pitch/golden/legacyStage'
import { readTruth } from '../pitch/golden/truth'
import type { Fixture, Grade } from '../pitch/golden/types'
import type { CleanPage } from '../pitch/types'

// Usage: PITCH_AI_MODE=replay npx ts-node --transpile-only src/scripts/checkExtract.ts [--host <substring>]
// B2 done-when check over the golden fixtures. Prints raw vs kept counts and
// drop reasons per host, then asserts:
//   services C or P on >= 7 of the 8 sample sites;
//   reviews: Triangle CRC >= 6 and Stephen Lawson >= 12 kept;
//   areas found (C or P) on >= 4 of the sites whose expected.json lists areas;
//   fabricated strings 0: every kept quote and review text is verbatim (after
//   normalise) in a block or the meta description of the page it names;
//   R3 weak spots: Triangle CRC and Juan & Only services not W, Triangle areas
//   not W, at most 15 services and 12 reviews per site, Conway and American
//   Plumbing hours found.
// In handoff mode a host without a response is listed as pending (exit 3).

const out = (s: string) => process.stdout.write(`${s}\n`)
const SAMPLE = ['columbuspregnancymassage.com', 'www.conwayelectric.com', 'www.trianglecrc.com', 'www.lessencedayspa.com',
  'www.americanplumbingla.com', 'www.stephen.photography', 'crystalclearpainting.com', 'www.circleofeventsfresno.com']
const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined }

interface Row { host: string; run: ExtractRun; services: Grade; areas: Grade; reviews: Grade; truthAreas: number; fabricated: string[] }

// Independent re-check of the validator's output (not reusing its helpers).
function fabricated(run: ExtractRun): string[] {
  const texts = new Map<string, string[]>(run.pages.map((p: CleanPage) => [p.url, [...p.blocks.map(b => normalise(b.text)), normalise(p.meta.description ?? '')]]))
  const ok = (url: string, s: string) => (texts.get(url) ?? texts.get(`${url}/`) ?? []).some(t => t.includes(normalise(s)))
  const k = run.kept
  const items: Array<{ url: string; s: string }> = [...k.services, ...k.areas, ...k.hours, ...k.reviews, ...(k.tagline ? [k.tagline] : []), ...(k.license ? [k.license] : [])]
    .map(i => ({ url: i.url, s: i.quote }))
  items.push(...k.reviews.map(r => ({ url: r.url, s: r.value.text })))
  return items.filter(i => !ok(i.url, i.s)).map(i => `${i.url}: ${i.s.slice(0, 60)}`)
}

function grade(fx: Fixture, run: ExtractRun): Row {
  const t = readTruth(fx.expected.truth), k = run.kept
  return {
    host: fx.host, run, truthAreas: t.areas.length, fabricated: fabricated(run),
    services: gradeList(k.services.map(s => s.value.name), t.services),
    areas: gradeList(k.areas.map(a => areaName(a.value)), t.areas.map(areaName)),
    reviews: gradeReviews(k.reviews.map(r => ({ author: r.value.author, text: r.value.text })), t),
  }
}

function printRow(r: Row): void {
  const { raw, kept, trail } = r.run
  const n = (e: ExtractRun['kept']) => `services ${e.services.length}, areas ${e.areas.length}, hours ${e.hours.length}, reviews ${e.reviews.length}`
  out(`\n## ${r.host}\n raw:  ${n(raw)}\n kept: ${n(kept)}\n grades: services ${r.services}, areas ${r.areas}, reviews ${r.reviews}`)
  out(` services: ${kept.services.map(s => s.value.name).join(' | ') || '-'}`)
  out(` areas: ${kept.areas.map(a => a.value).join(' | ') || '-'}`)
  out(` hours: ${kept.hours.map(h => h.value).join(' | ') || '-'}`)
  out(` reviews: ${kept.reviews.map(x => x.value.author).join(' | ') || '-'}`)
  for (const t of trail) out(`  ${t.kind}: ${t.message}`)
  for (const f of r.fabricated) out(`  FABRICATED ${f}`)
}

function weakSpots(rows: Row[]): string[] {
  const by = (h: string) => rows.find(r => r.host === h)
  const fails: string[] = []
  const notW = (h: string, field: 'services' | 'areas') => { if (by(h)?.[field] === 'W') fails.push(`${h} ${field} graded W`) }
  notW('www.trianglecrc.com', 'services'); notW('juanandonlyplumber.com', 'services'); notW('www.trianglecrc.com', 'areas')
  for (const r of rows) {
    if (r.run.kept.services.length > 15) fails.push(`${r.host}: ${r.run.kept.services.length} services (cap 15)`)
    if (r.run.kept.reviews.length > 12) fails.push(`${r.host}: ${r.run.kept.reviews.length} reviews (cap 12)`)
  }
  for (const h of ['www.conwayelectric.com', 'www.americanplumbingla.com']) if (!by(h)?.run.kept.hours.length) fails.push(`${h}: no hours found`)
  return fails
}

function verdict(rows: Row[]): string[] {
  const fails: string[] = []
  const sample = rows.filter(r => SAMPLE.includes(r.host))
  const svc = sample.filter(r => r.services === 'C' || r.services === 'P').length
  if (svc < 7) fails.push(`services C/P on ${svc} of ${sample.length} sample sites (need 7)`)
  const count = (h: string) => rows.find(r => r.host === h)?.run.kept.reviews.length ?? 0
  if (count('www.trianglecrc.com') < 6) fails.push(`Triangle CRC reviews ${count('www.trianglecrc.com')} (need 6)`)
  if (count('www.stephen.photography') !== 12) fails.push(`Stephen Lawson reviews ${count('www.stephen.photography')} (need 12, the cap)`)
  const withAreas = sample.filter(r => r.truthAreas > 0)
  const found = withAreas.filter(r => r.areas === 'C' || r.areas === 'P').length
  if (found < Math.min(4, withAreas.length)) fails.push(`areas on ${found} of ${withAreas.length} sites that list them (need 4)`)
  fails.push(...weakSpots(rows))
  const fab = rows.reduce((s, r) => s + r.fabricated.length, 0)
  if (fab) fails.push(`${fab} fabricated strings`)
  out(`\nservices C/P ${svc}/${sample.length}; areas ${found}/${withAreas.length}; Triangle reviews ${count('www.trianglecrc.com')}; Stephen reviews ${count('www.stephen.photography')}; fabricated ${fab}`)
  return fails
}

async function main(): Promise<number> {
  const rows: Row[] = [], pending: string[] = []
  for (const fx of listFixtures(arg('--host')).fixtures) {
    try { rows.push(grade(fx, await runExtract(fx, loadHtml(fx)))) } catch (e) {
      if (!(e instanceof HandoffPending)) throw e
      pending.push(`${fx.host}: ${e.requestPath}`)
    }
  }
  rows.forEach(printRow)
  out('\n| Host | Services | Areas | Reviews | kept reviews |\n|---|---|---|---|---|')
  for (const r of rows) out(`| ${r.host} | ${r.services} | ${r.areas} | ${r.reviews} | ${r.run.kept.reviews.length} |`)
  if (pending.length) { out(`\nPENDING handoff:\n${pending.join('\n')}`); return 3 }
  const fails = [...verdict(rows), ...[...selfTest(), ...selfTestRules()].map(f => `validator self-test: ${f}`)]
  out(fails.length ? `\nFAIL\n${fails.map(f => `  ${f}`).join('\n')}` : '\nPASS')
  return fails.length ? 1 : 0
}

main().then(code => process.exit(code)).catch(err => { process.stderr.write(`${(err as Error).stack ?? err}\n`); process.exit(2) })
