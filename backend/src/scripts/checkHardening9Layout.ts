import { expectedPageCount, pageOrder, renderReport } from '../report/render'
import { pageIssues } from '../report/render/inspect'
import type { PageIssue } from '../report/render/inspect'
import { fitLayout, layoutNote } from '../report/render/layoutFallback'
import { drawReport } from '../report/render/layoutPdf'
import { pdfPageCount } from '../report/render/pdf'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { slotLimits } from '../report/narrative/budget'
import { makePdf } from '../services/seoRunRender'
import type { Narrative, ReportData } from '../report/types'
import { asData, atTheLimits, clone, glowBody, padText, withAudit, withCards } from './checkHardening9Kit'

// Usage: npx tsx src/scripts/checkHardening9Layout.ts
// 1. The layout fallback, with a fake measurement: only the pages that overflow take the template wording, one second render at
//    most, the better render is kept, a page that still fails is kept with a note.
// 2. The same on a real headless Chrome render: a six-card page 5 written at the old schema maximums overflows; before, the PDF
//    shipped it; now that page is swapped, rendered once more, and has no problems.
// 3. The per-page budgets: six cards (long and short names) and page 9 written exactly to their limits render with no problems.
// Runs a LOCAL headless Chrome on local HTML only (--no-chrome skips parts 2 and 3).

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
const has = (d: ReportData, s: string): boolean => renderReport(d).html.includes(s)
const section = <K extends keyof Narrative>(d: ReportData, k: K): string => JSON.stringify(d.narrative[k])

// The fake measurement reports a problem on a page when the page's marker text is in the document. The markers name a page by its
// identity (5 = other names, 9 = website, 12 = fixed text); the measurement reports where that page sits in the report.
const posIn = (order: number[], logical: number): number => order.indexOf(logical) + 1
const MARKS: Array<[string, number]> = [['MARK-FIVE', 5], ['MARK-NINE', 9], ['MARK-DATA-NINE', 9], ['MARK-TWELVE', 12]]
function fake(order: number[]): { measure: (html: string) => Promise<PageIssue[]>; calls: () => number } {
  let n = 0
  return {
    calls: () => n,
    measure: async html => { n++; return MARKS.filter(([m]) => html.includes(m)).map(([, page]) => ({ page: posIn(order, page), kind: 'vertical', detail: 'content bottom 1100px, footer top 972px' })) },
  }
}

const templated = (body: ReportBody): ReportData => asData(body, fallbackNarrative(body))
function marked(d: ReportData, marks: { five?: boolean; nine?: boolean; differ?: boolean; dataNine?: boolean; twelve?: boolean }): ReportData {
  const c = clone(d)
  if (marks.five) c.narrative.otherNames.intro = 'MARK-FIVE written text'
  if (marks.nine) c.narrative.website.intro = 'MARK-NINE written text'
  if (marks.differ) c.narrative.website.intro = 'Written text that is not the template wording.'
  if (marks.dataNine) c.meta.company.name = `${c.meta.company.name} MARK-DATA-NINE`
  if (marks.twelve) c.meta.company.name = `${c.meta.company.name} MARK-TWELVE`
  return c
}

async function fakeCases(body: ReportBody): Promise<void> {
  out('\n== layout fallback with a fake measurement')
  const base = templated(body)
  const order = pageOrder(base)
  const at = (logical: number): number => posIn(order, logical)
  const clean = fake(order)
  const a = await fitLayout(base, clean)
  check(clean.calls() === 1 && a.swapped.length === 0 && a.data === base, 'a clean render is measured once and left alone')
  const five = fake(order)
  const written = marked(base, { five: true })
  const b = await fitLayout(written, five)
  check(five.calls() === 2, `an overflowing page costs exactly one more render (${five.calls()} measurements)`)
  check(b.swapped.join() === String(at(5)) && b.problems.length === 0 && b.remaining.length === 0, 'page 5 is swapped and the second render is clean')
  check(section(b.data, 'otherNames') === section(base, 'otherNames') && !has(b.data, 'MARK-FIVE'), 'page 5 now holds the template wording')
  const others = (Object.keys(base.narrative) as Array<keyof Narrative>).filter(k => k !== 'otherNames')
  check(others.every(k => section(b.data, k) === section(written, k)), 'the text of every other page is untouched')
  const stuck = fake(order)
  const c = await fitLayout(marked(base, { dataNine: true }), stuck)
  check(stuck.calls() === 1 && c.tried.length === 0, 'a page whose overflow is not in a narrative slot (here a page 9 marker in the data) already holds the template wording: no second render')
  const both = fake(order)
  const d = await fitLayout(marked(base, { five: true, nine: true, dataNine: true }), both)
  check(both.calls() === 2, `two overflowing pages still cost one more render (${both.calls()})`)
  check(d.swapped.join() === [at(5), at(9)].sort((x, y) => x - y).join() && d.remaining.join() === String(at(9)), 'page 5 is fixed, page 9 still fails (its marker is in the data) and is kept')
  check(layoutNote(d) !== null && new RegExp(`Pages ${Math.min(at(5), at(9))} and ${Math.max(at(5), at(9))}`).test(layoutNote(d) ?? '') && new RegExp(`Page ${at(9)} still runs past the footer`).test(layoutNote(d) ?? ''), `the note names the swapped and the remaining pages (${layoutNote(d)})`)
  const fixed = layoutNote(b)
  check(fixed !== null && new RegExp(`Page ${at(5)}`).test(fixed) && !/still/.test(fixed), `a fixed page is noted without a warning (${fixed})`)
  check(layoutNote(a) === null, 'a clean layout has no note')
  const same = fake(order)
  const e = await fitLayout(marked(base, { differ: true, dataNine: true }), same)
  check(same.calls() === 2 && e.swapped.length === 0 && e.tried.join() === String(at(9)) && e.remaining.join() === String(at(9)), 'a swap that does not reduce the problems is not kept (the written text stays) and is not tried again')
  const fixedNote = layoutNote(e)
  check(fixedNote !== null && new RegExp(`Page ${at(9)} still runs past the footer`).test(fixedNote), `the note still flags the page (${fixedNote})`)
  const none = fake(order)
  const f = await fitLayout(marked(base, { twelve: true }), none)
  check(none.calls() === 1 && f.remaining.join() === String(at(12)) && f.swapped.length === 0, 'page 12 holds no narrative text: nothing to swap, no second render, flagged in the note')
  const quiet = await drawReport(written, { available: () => false })
  check(quiet.status === 'unavailable' && quiet.pdf === null && quiet.data === written, 'with no Chrome the PDF is unavailable and the data is as it was')
  const pages: Buffer[] = []
  const g = fake(order)
  const drawn = await drawReport(written, { available: () => true, measure: g.measure, print: async html => { const b = Buffer.from(`/Type /Page ${html.length}`); pages.push(b); return b } })
  check(pages.length === 1 && g.calls() === 2 && drawn.swapped.join() === String(at(5)), 'drawReport prints once, after the layout is settled')
}

// Real render -----------------------------------------------------------------------------------------------------

const countingMeasure = (): { measure: (html: string) => Promise<PageIssue[]>; calls: () => number } => {
  let n = 0
  return { calls: () => n, measure: html => { n++; return pageIssues(html) } }
}
const problemsOn = (issues: PageIssue[], page: number): PageIssue[] => issues.filter(i => i.page === page)

// Page 5 at the schema's old maximums (280 a card, 120 and 440 in the panel): six cards do not fit.
function oldMaximums(body: ReportBody): ReportData {
  const n = fallbackNarrative(body)
  n.otherNames.cards = n.otherNames.cards.map(c => ({ ...c, text: padText(280) }))
  n.otherNames.whyHeadline = padText(120)
  n.otherNames.whyBody = padText(440)
  return asData(body, n)
}

async function realCases(base: ReportBody): Promise<void> {
  out('\n== real Chrome render: a six-card page 5 at the old maximums')
  const body = withCards(base, 6, 'short')
  const data = oldMaximums(body)
  const at5 = posIn(pageOrder(data), 5)
  const total = expectedPageCount(data)
  const before = await pageIssues(renderReport(data).html)
  check(problemsOn(before, at5).some(i => i.kind === 'vertical'), `the overflow is reported by the measurement (${problemsOn(before, at5).map(i => `page ${i.page} ${i.kind}: ${i.detail}`).join(' | ')})`)
  const legacy = await makePdf(data)
  check(legacy.status === 'ready' && legacy.note === null && pdfPageCount(legacy.pdf ?? Buffer.alloc(0)) === total, `before: the old PDF path delivers that report as it is, ${total} pages, with no note`)

  const counted = countingMeasure()
  const drawn = await drawReport(data, { measure: counted.measure })
  check(drawn.status === 'ready' && drawn.note === null && pdfPageCount(drawn.pdf ?? Buffer.alloc(0)) === total, `after: the PDF is ready with ${total} pages`)
  check(drawn.swapped.join() === String(at5) && drawn.remaining.length === 0, `after: page 5 is swapped and nothing remains (swapped ${drawn.swapped.join()}, remaining ${drawn.remaining.join() || 'none'})`)
  check(counted.calls() === 2, `after: exactly one re-render (${counted.calls()} measurements)`)
  const again = await pageIssues(renderReport(drawn.data).html)
  check(again.length === 0, `after: the stored report renders with 0 problems (${again.slice(0, 2).map(i => `page ${i.page} ${i.kind}`).join(', ')})`)
  check(section(drawn.data, 'otherNames') === JSON.stringify(fallbackNarrative(body).otherNames), 'after: page 5 holds the template wording for its cards')
  const rest = (Object.keys(data.narrative) as Array<keyof Narrative>).filter(k => k !== 'otherNames')
  check(rest.every(k => section(drawn.data, k) === section(data, k)), 'after: every other page keeps its text')
  check(typeof drawn.layoutNote === 'string' && new RegExp(`Page ${at5}`).test(drawn.layoutNote), `after: the note says page ${at5} uses the template wording (${drawn.layoutNote})`)

  out('\n== a page that still fails after the swap (page 9 stopped early with a reason longer than the page)')
  const long = clone(withAudit(base)) as unknown as { website: { sitemap: { stoppedEarly?: { reason: string } } } }
  long.website.sitemap.stoppedEarly = { reason: `the crawl was stopped by the site ${padText(2200)}` }
  const stuckBody = long as unknown as ReportBody
  const stuckData = asData(stuckBody, atTheLimits(stuckBody))
  const at9 = posIn(pageOrder(stuckData), 9)
  const c2 = countingMeasure()
  const stuck = await drawReport(stuckData, { measure: c2.measure })
  check(stuck.status === 'ready' && stuck.note === null && pdfPageCount(stuck.pdf ?? Buffer.alloc(0)) === expectedPageCount(stuckData), 'a page that cannot be fixed still gives a PDF with every page')
  check(stuck.remaining.includes(at9) && new RegExp(`Page ${at9} still runs past the footer`).test(stuck.layoutNote ?? ''), `the note flags the website page (${stuck.layoutNote})`)
  check(c2.calls() <= 2, `never more than one re-render (${c2.calls()} measurements)`)

  out('\n== a clean report is measured once')
  const c3 = countingMeasure()
  const clean = await drawReport(templated(base), { measure: c3.measure })
  check(clean.status === 'ready' && clean.layoutNote === null && c3.calls() === 1, `a clean report: one measurement, no note (${c3.calls()}, ${clean.layoutNote})`)
}

async function budgetCases(base: ReportBody): Promise<void> {
  out('\n== per-page budgets: every budgeted slot written exactly to its limit')
  const cases: Array<[string, ReportBody]> = []
  for (const names of ['short', 'long'] as const) for (const n of [4, 5, 6]) cases.push([`${n} ${names}-named cards`, withAudit(withCards(base, n, names))])
  cases.push(['6 short-named cards, no audit band', withCards(base, 6, 'short')], ['3 long-named cards', withAudit(withCards(base, 3, 'long'))], ['4 cards with 68-character names', withAudit(withCards(base, 4, 'huge'))])
  for (const [label, body] of cases) {
    const limits = slotLimits(body)
    const issues = await pageIssues(renderReport(asData(body, atTheLimits(body))).html)
    const bad = issues.filter(i => i.page === 5 || i.page === 9)
    check(bad.length === 0 && issues.length === 0, `${label} (card limit ${limits['otherNames.cards[].text'] ?? 'schema'}): 0 problems${issues.length ? `: ${issues.slice(0, 3).map(i => `page ${i.page} ${i.kind} ${i.detail}`).join(' | ')}` : ''}`)
  }
}

async function main(): Promise<void> {
  const base = glowBody()
  await fakeCases(withCards(base, 6, 'short'))
  if (!process.argv.includes('--no-chrome')) { await realCases(base); await budgetCases(base) }
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(f => `  - ${f}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
