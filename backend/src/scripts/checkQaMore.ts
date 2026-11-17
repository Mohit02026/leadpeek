import type { EvalFailure } from '../pitch/types'
import { runChecks } from '../pitch/qaLoop'
import type { QaContext } from '../pitch/qaLoop'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { renderFailures } from '../pitch/qa/renderChecks'
import { fillerFailures } from '../pitch/qa/filler'
import { CONWAY_BRIEF, CONWAY_LEDGER, loadFacts, readReference } from '../pitch/qa/checkFixtures'
import * as P from '../pitch/qa/checkPlants'
import { repeatedListFailures } from '../pitch/qa/repeatedList'
import { readFileSync } from 'fs'
import { join } from 'path'

// Usage: npx ts-node --transpile-only src/scripts/checkQaMore.ts
// Card R4 check: the new render and static checks (overlap, fold-empty, photo-small,
// tail-empty, hierarchy, filler, strip) each catch a defect planted in conway_c0.html or a
// mini page, and stay quiet on the page without it. Then the C0 page, v3 and the three C7
// trial pages are measured and their new-check results printed. Needs installed Chrome.
// checkQaLoop.ts runs this too. Exit 1 on any FAIL.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
export type Record = (name: string, ok: boolean, detail: string) => void

export const NEW_CHECKS = /^(overlap|fold-empty|photo-small|tail-empty|hierarchy|filler|strip)$/
const has = (fs: EvalFailure[], check: string, sev: EvalFailure['severity'] = 'block'): boolean => fs.some(f => f.check === check && f.severity === sev)
const line = (f: EvalFailure): string => `${f.severity} ${f.check}${f.width ? ` @${f.width}` : ''}${f.selector ? ` ${f.selector}` : ''}: ${f.message}`
const only = (fs: EvalFailure[]): EvalFailure[] => fs.filter(f => NEW_CHECKS.test(f.check))
const summary = (fs: EvalFailure[]): string => [...new Set(only(fs).map(f => `${f.check}(${f.severity})`))].join(' ') || 'none'

async function rendered(r: LocalRenderer, html: string): Promise<EvalFailure[]> {
  return renderFailures(await r.render(html))
}

async function planted(r: LocalRenderer, record: Record): Promise<void> {
  out('(e) planted defects')
  const c0 = readReference('conway_c0.html')
  const base = await rendered(r, c0)
  record('e0 clean C0 has no block from the new render checks', !only(base).some(f => f.severity === 'block'), summary(base))
  const ov = await rendered(r, P.plantOverlap(c0))
  record('e1 caption link over a giant word is caught as overlap', has(ov, 'overlap'), only(ov).filter(f => f.check === 'overlap').map(line).join(' | ').slice(0, 160))
  const fold = await rendered(r, P.plantArtBelowFold(c0))
  record('e2 hero art below the fold is caught as fold-empty', has(fold, 'fold-empty'), only(fold).filter(f => f.check === 'fold-empty').map(line).join(' | ').slice(0, 200))
  const small = await rendered(r, P.plantHeroPhoto(c0, 450))
  const big = await rendered(r, P.plantHeroPhoto(c0, 1200))
  record('e3 450px hero photo at 1440 is caught as photo-small', has(small, 'photo-small'), only(small).filter(f => f.check === 'photo-small').map(line).join(' | ').slice(0, 200))
  record('e3b a 1200px hero photo is not', !has(big, 'photo-small'), summary(big))
  const tail = await rendered(r, P.plantTail(c0))
  record('e4 600px empty tail is caught as tail-empty', has(tail, 'tail-empty'), only(tail).filter(f => f.check === 'tail-empty').map(line).join(' | ').slice(0, 160))
  const strip = await rendered(r, P.plantStrip(c0))
  record('e6 leftover black strip under the header is a strip warning', has(strip, 'strip', 'warn'), only(strip).filter(f => f.check === 'strip').map(line).join(' | ').slice(0, 160))
  const hier = await rendered(r, P.MINI_HIERARCHY)
  record('e7 small heading beside a 120px figure is a hierarchy warning', has(hier, 'hierarchy', 'warn'), only(hier).filter(f => f.check === 'hierarchy').map(line).join(' | ').slice(0, 160))
  const sparse = await rendered(r, P.MINI_SPARSE)
  record('e8 a first screen with one small line is fold-empty', has(sparse, 'fold-empty'), only(sparse).filter(f => f.check === 'fold-empty').map(line).join(' | ').slice(0, 160))
}

function filler(record: Record): void {
  out('(f) filler copy (static)')
  const facts = loadFacts('www.conwayelectric.com')
  const c0 = readReference('conway_c0.html')
  const rows = fillerFailures(P.plantFillerRows(c0), facts)
  record('f1 "in Albuquerque" at the end of six rows is a block', has(rows, 'filler'), rows.map(line).join(' | ').slice(0, 160))
  const once = fillerFailures(c0.replace('<main id="main">', `<main id="main">${P.FILLER_TWICE}`), facts)
  record('f2 one office-hours sentence is a warn', has(once, 'filler', 'warn') && !has(once, 'filler'), once.map(line).join(' | ').slice(0, 160))
  const twice = fillerFailures(c0.replace('<main id="main">', `<main id="main">${P.FILLER_TWICE}${P.FILLER_TWICE}`), facts)
  record('f3 the same filler sentence twice is a block', has(twice, 'filler'), twice.map(line).join(' | ').slice(0, 160))
  record('f4 conway_c0.html itself has no filler', fillerFailures(c0, facts).length === 0, fillerFailures(c0, facts).map(line).join(' | '))
  const anchors = c0.replace('<main id="main">', `<main id="main"><ul>${[1, 2, 3, 4, 5].map(i => `<li><a href="/p${i}">Service ${i} in Albuquerque</a></li>`).join('')}</ul>`)
  record('f5 the town inside each anchor text is not filler', !fillerFailures(anchors, facts).some(f => f.message.includes('albuquerque')), 'anchor text kept')
}

async function measured(r: LocalRenderer, record: Record, cx: QaContext, jx: QaContext, juanHtml: string): Promise<void> {
  out('(g) reference and trial pages, new checks only')
  const c0 = await runChecks(readReference('conway_c0.html'), cx)
  const v3 = await runChecks(juanHtml, jx)
  out(`  conway_c0.html: ${summary(c0)}`)
  out(`  index_v3.html: ${summary(v3)}`)
  for (const f of [...only(c0), ...only(v3)]) out(`    ${line(f)}`)
  record('g1 C0 and v3 have no block from the new checks', ![...c0, ...v3].some(f => NEW_CHECKS.test(f.check) && f.severity === 'block'), `c0 ${summary(c0)}; v3 ${summary(v3)}`)
  const want: Array<[string, Array<[string, EvalFailure['severity']]>]> = [
    ['www.conwayelectric.com', [['overlap', 'block'], ['fold-empty', 'block'], ['strip', 'warn'], ['hierarchy', 'warn'], ['filler', 'warn']]],
    ['www.trianglecrc.com', [['filler', 'block']]],
    ['www.stephen.photography', [['photo-small', 'block'], ['filler', 'block']]],
  ]
  for (const [host, checks] of want) {
    const t = P.trialCase(host)
    if (!t) { record(`g ${host}`, true, 'trial files not present, skipped'); continue }
    const fs = await runChecks(t.html, { facts: t.facts, ledger: t.ledger, brief: t.brief, renderer: r })
    only(fs).forEach(f => out(`    ${host}: ${line(f)}`))
    record(`g ${host} trial page fails ${checks.map(c => c[0]).join(', ')}`, checks.every(([c, s]) => has(fs, c, s)), `new checks: ${summary(fs)}`)
  }
}

// Card TT5: the same list rendered 3+ times. Static only, no renderer needed.
const TRIAL2 = join(__dirname, '..', '..', '..', 'research', 'pitch-pipeline', 'trial2')
const SHIPPED = ['www.trianglecrc.com', 'www.conwayelectric.com', 'www.lessencedayspa.com', 'www.stephen.photography']
const SERVICES = ['Drywall repair', 'Lime wash', 'Porches', 'Sheds']
const listOf = (xs: string[]): string => `<ul>${xs.map(x => `<li>${x}</li>`).join('')}</ul>`
const sectionsOf = (n: number): string => `<main>${Array.from({ length: n }, (_, i) => `<section><h2>Part ${i + 1}</h2>${listOf(SERVICES)}</section>`).join('')}</main>`

function repeated(record: Record): void {
  out('(h) repeated lists (static)')
  const crystal = repeatedListFailures(readFileSync(join(TRIAL2, 'crystalclearpainting.com.ai.html'), 'utf8'))
  record('h1 Crystal Clear ai.html (services list four times) fails repeated-list', has(crystal, 'repeated-list'), crystal.map(line).join(' | ').slice(0, 240))
  for (const host of SHIPPED) {
    const fs = repeatedListFailures(readFileSync(join(TRIAL2, `${host}.ai.html`), 'utf8'))
    record(`h2 ${host}.ai.html passes repeated-list`, !has(fs, 'repeated-list'), fs.map(line).join(' | ').slice(0, 200) || 'no repeated-list')
  }
  record('h3 one list in 3 sections fails', has(repeatedListFailures(sectionsOf(3)), 'repeated-list'), 'synthetic 4-item list x3')
  record('h4 one list in 2 sections passes', !has(repeatedListFailures(sectionsOf(2)), 'repeated-list'), 'synthetic 4-item list x2')
  const nav = `<header><nav>${listOf(['Services', 'Areas', 'Contact'])}</nav></header><main><p>Hello.</p></main><footer><nav>${listOf(['Services', 'Areas', 'Contact'])}</nav></footer>`
  record('h5 header nav repeated in footer passes', repeatedListFailures(nav).length === 0, 'header and footer nav')
  const sentence = (n: number): string => `<main>${Array.from({ length: n }, () => '<p>We do basements, bedrooms, bathrooms, hallways.</p>').join('')}</main>`
  record('h6 four terms in a sentence in 3 elements fails', has(repeatedListFailures(sentence(3)), 'repeated-list'), 'synthetic sentence x3')
  record('h7 the same sentence in 2 elements passes', !has(repeatedListFailures(sentence(2)), 'repeated-list'), 'synthetic sentence x2')
}

export async function moreChecks(r: LocalRenderer, record: Record, cx: QaContext, jx: QaContext, juanHtml: string): Promise<void> {
  await planted(r, record)
  filler(record)
  repeated(record)
  await measured(r, record, cx, jx, juanHtml)
}

async function main(): Promise<void> {
  const rows: Array<[string, boolean]> = []
  const record: Record = (name, ok, detail) => { rows.push([name, ok]); out(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`) }
  const r = new LocalRenderer()
  try {
    const juanHtml = readReference('index_v3.html')
    const { loadFacts: lf, JUAN_LEDGER, withPageReviews } = await import('../pitch/qa/checkFixtures')
    const cx: QaContext = { facts: loadFacts('www.conwayelectric.com'), ledger: CONWAY_LEDGER, brief: CONWAY_BRIEF, renderer: r }
    const jx: QaContext = { facts: withPageReviews(lf('juanandonlyplumber.com'), 'juanandonlyplumber.com', juanHtml), ledger: JUAN_LEDGER, renderer: r }
    await moreChecks(r, record, cx, jx, juanHtml)
  } finally { r.close() }
  const bad = rows.filter(x => !x[1])
  out(bad.length ? `\nRESULT: FAIL (${bad.length} of ${rows.length})` : `\nRESULT: PASS (${rows.length} checks)`)
  process.exit(bad.length ? 1 : 0)
}

if (require.main === module) main().catch((e: Error) => { out(`check crashed: ${e.stack ?? e.message}`); process.exit(2) })
