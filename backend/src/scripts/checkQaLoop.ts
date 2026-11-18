import type { EvalFailure, TrailEntry } from '../pitch/types'
import { loop, LocalRenderer, runChecks, QaContext, Repair } from '../pitch/qaLoop'
import { evalStatic, EvalResult, TIER_LIMITS } from '../lib/pitchEval'
import { RUBRIC } from '../ai/pitchRubric'
import { withSeoBlock } from '../pitch/seo/head'
import { renderFailures } from '../pitch/qa/renderChecks'
import { ledgerTable } from '../pitch/qa/ledger'
import { moreChecks } from './checkQaMore'
import { CONWAY_BRIEF, CONWAY_LEDGER, JUAN_LEDGER, crawlUrls, loadFacts, readReference, withPageReviews } from '../pitch/qa/checkFixtures'

// Usage: npx ts-node --transpile-only src/scripts/checkQaLoop.ts
// Card C5 check: (a) the two reference pages pass, (b) a deliberately broken page is
// repaired within 3 rounds by a scripted stub, (c) a page the stub cannot fix ends
// passed=false after exactly 3 rounds, (d) the form test tells a handled form from a
// native submit. Needs installed Chrome (CHROME_PATH or the Windows default). Exit 1 on any FAIL.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const rows: Array<[string, boolean, string]> = []
const record = (name: string, ok: boolean, detail: string): void => { rows.push([name, ok, detail]); out(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`) }

const blocks = (fs: EvalFailure[]): EvalFailure[] => fs.filter(f => f.severity === 'block')
function summary(fs: EvalFailure[]): string {
  const by = new Map<string, number>()
  for (const f of fs) by.set(`${f.check}${f.severity === 'warn' ? '(warn)' : ''}`, (by.get(`${f.check}${f.severity === 'warn' ? '(warn)' : ''}`) ?? 0) + 1)
  return [...by].map(([k, n]) => `${k}x${n}`).join(' ') || 'none'
}

// ---- (b) the broken page and the scripted repair stub ----
const swap = (html: string, from: string, to: string): string => {
  if (!html.includes(from)) throw new Error(`fixture text not found: ${from.slice(0, 40)}`)
  return html.replace(from, to)
}

function breakPage(html: string): string {
  let h = swap(html, '</style>', '.wide{width:520px;height:8px;background:var(--ink)}\n</style>')
  h = swap(h, '<main id="main">', '<main id="main">\n<div class="wide" data-fixture="overflow"></div>')
  h = swap(h, '--muted: #55544E', '--muted: #B9B7AE')
  h = swap(h, '<h1 id="h1"><span>Electricians</span><span>in Albuquerque,</span><span>Rio Rancho</span><span>&amp; Bernalillo</span></h1>', '<h1 id="h1"><span>Electrical work</span><span>done properly</span></h1>')
  return swap(h, '>See what we do</a>', '>See what we do →</a>')
}

type Fix = (html: string, fs: EvalFailure[]) => string
const stripArrow: Fix = h => h.replace(/\s*→/g, '')
const FIXES: Record<string, Fix> = {
  'tell-chrome': stripArrow, 'tell-arrow': stripArrow,
  'ledger-evidence': h => h.replace(/<h1 id="h1">[\s\S]*?<\/h1>/, '<h1 id="h1"><span>Electricians</span><span>in Albuquerque,</span><span>Rio Rancho</span><span>&amp; Bernalillo</span></h1>'),
  contrast: h => h.replace(/--muted: #[0-9A-Fa-f]{6}/, '--muted: #3A3935'),
  overflow: (h, fs) => {
    const cls = /\.([\w-]+)/.exec(fs.find(f => f.check === 'overflow')?.selector ?? '')?.[1]
    return cls ? h.replace(new RegExp(`\\.${cls}\\s*\\{[^}]*\\}`), `.${cls}{max-width:100%;height:8px}`) : h
  },
}

// Scripted stand-in for the AI builder: two distinct fixes per round, keyed on check ids.
const stubRepair: Repair = async (html, failures, round) => {
  const todo = [...new Set(blocks(failures).map(f => f.check))].map(c => FIXES[c]).filter((f, i, all): f is Fix => !!f && all.indexOf(f) === i).slice(0, 2)
  out(`  stub round ${round}: applying ${todo.length} fix(es) for ${[...new Set(blocks(failures).map(f => f.check))].join(', ')}`)
  return todo.reduce((h, fix) => fix(h, failures), html)
}

function printTrail(rounds: Array<{ message: string; data?: Record<string, unknown> }>): void {
  for (const r of rounds) out(`  TrailEntry ${r.message} | counts ${JSON.stringify(r.data?.counts)} | ${r.data?.ms}ms`)
}

// ---- (d) forms ----
const GOOD_FORM = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>f</title></head><body><form id="f" novalidate>
<label for="n">Name</label><input id="n" name="name" required><label for="e">Email</label><input id="e" name="email" type="email" required>
<button type="submit">Send</button><p id="msg" role="status"></p></form>
<script>f.addEventListener('submit',function(ev){ev.preventDefault();var bad=[].slice.call(f.elements).filter(function(x){return x.required&&!x.value})[0];
if(bad){msg.textContent='Please fill in '+bad.name;bad.focus();return}msg.textContent='Thanks, we will call you.'})</script></body></html>`
const BAD_FORM = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>f</title></head><body><form action="/thanks" method="get">
<label for="n">Name</label><input id="n" name="name"><button type="submit">Send</button></form></body></html>`

async function formCheck(r: LocalRenderer): Promise<void> {
  const good = await r.render(GOOD_FORM)
  const bad = await r.render(BAD_FORM)
  record('d1 handled form passes the form test', good.forms.length === 1 && good.forms[0].problems.length === 0, JSON.stringify(good.forms))
  record('d2 native-submit form is flagged', renderFailures(bad).some(f => f.check === 'form'), JSON.stringify(bad.forms))
}

interface Fixtures { conwayHtml: string; juanHtml: string; cx: QaContext; jx: QaContext }

async function referencePages(f: Fixtures): Promise<void> {
  out('(a) reference pages')
  for (const [name, html, ctx] of [['conway_c0.html', f.conwayHtml, f.cx], ['index_v3.html', f.juanHtml, f.jx]] as const) {
    const fs = await runChecks(html, ctx)
    record(`a ${name} has no block failures`, blocks(fs).length === 0, `${blocks(fs).length} block; all: ${summary(fs)}`)
    blocks(fs).forEach(x => out(`    BLOCK ${x.check} ${x.width ?? ''} ${x.scheme ?? ''} ${x.selector ?? ''}: ${x.message}`))
    out(`  Part E (${name}):`)
    ledgerTable(html, ctx.facts, ctx.ledger).forEach(e => out(`    row ${e.row.id} ${e.verified ? 'OK     ' : 'MISSING'} ${[...e.evidence, ...e.missing].join(' | ').slice(0, 150)}`))
  }
  record('a conway page carries the "Not the live site" label', /not the live site/i.test(f.conwayHtml), 'footer text')
}

async function brokenPage(f: Fixtures): Promise<void> {
  out('(b) broken page, scripted repair')
  const res = await loop(breakPage(f.conwayHtml), f.cx, stubRepair)
  printTrail(res.rounds)
  const first = res.rounds[0].data?.counts as Record<string, number>
  record('b broken page fails the four planted defects', ['overflow', 'contrast', 'ledger-evidence', 'tell-arrow'].every(c => first[c] > 0), `round 0 counts: ${JSON.stringify(first)}`)
  record('b repaired within 3 rounds', res.passed && res.repairRounds <= 3, `passed=${res.passed} after ${res.repairRounds} repair round(s), best round ${res.bestRound}`)
}

// ---- (t) tier copy and section floors (card TT6) ----
// Synthetic pages: `words` plain words split over `sections` <section> blocks, no headings.
const sample = (words: number, sections = 4): string => {
  const per = Math.floor(words / sections)
  const parts = Array.from({ length: sections }, (_, i) => {
    const n = per + (i === 0 ? words % sections : 0)
    return `<section><p>${Array.from({ length: n }, () => 'alpha').join(' ')}</p></section>`
  })
  return `<!doctype html><html lang="en"><head><title>x</title></head><body>${parts.join('')}</body></html>`
}
const pick = (rs: EvalResult[], id: string): EvalResult => rs.find(r => r.id === id) ?? { id, ok: false, detail: 'missing' }

function tierFloor(): void {
  out('(t) tier copy and section floors (TT6)')
  const c130 = evalStatic(sample(130), undefined, { tier: 'C' })
  record('t1 tier C: 130 words and 4 sections pass copy and sections', pick(c130, 'copy').ok && pick(c130, 'sections').ok, `${pick(c130, 'copy').detail}; ${pick(c130, 'sections').detail}`)
  const c100 = evalStatic(sample(100), undefined, { tier: 'C' })
  record('t2 tier C: 100 words fails copy against the 120 minimum', !pick(c100, 'copy').ok && pick(c100, 'copy').detail.includes(`min ${TIER_LIMITS.C.words}`), pick(c100, 'copy').detail)
  const b200 = evalStatic(sample(200), undefined, { tier: 'B' })
  record('t3 tier B: 200 words still fails copy against 250', !pick(b200, 'copy').ok && pick(b200, 'copy').detail.includes(`min ${TIER_LIMITS.B.words}`), pick(b200, 'copy').detail)
  const a300 = evalStatic(sample(300, 6), undefined, { tier: 'A' })
  const a400 = evalStatic(sample(400, 6), undefined, { tier: 'A' })
  record('t4 tier A unchanged: 300 words fails, 400 words and 6 sections pass', !pick(a300, 'copy').ok && pick(a400, 'copy').ok && pick(a400, 'sections').ok, `${pick(a300, 'copy').detail}; ${pick(a400, 'copy').detail}`)
  const c3 = evalStatic(sample(130, 3), undefined, { tier: 'C' })
  record('t5 tier C: 3 sections fail the 4-section minimum', !pick(c3, 'sections').ok && pick(c3, 'sections').detail.includes(`min ${TIER_LIMITS.C.sections}`), pick(c3, 'sections').detail)
  const titles = Object.fromEntries(RUBRIC.map(c => [c.id, c.title]))
  const quotes = (t: string, nums: number[]): boolean => nums.every(n => t.includes(`${n}`))
  const literal = TIER_LIMITS.A.words === 350 && TIER_LIMITS.B.words === 250 && TIER_LIMITS.C.words === 120 && TIER_LIMITS.C.sections === 4
  record('t6 rubric text quotes the TIER_LIMITS values and the limits are 350/250/120', literal && quotes(titles.copy, [350, 250, 120]) && quotes(titles.sections, [6, 4]), `${titles.copy} | ${titles.sections}`)
}

// The loop logs the copy floor for tier C pages only; a tier B page logs nothing.
async function tierTrailCheck(f: Fixtures): Promise<void> {
  const trailOf = async (tier: 'B' | 'C'): Promise<TrailEntry[]> => {
    const trail: TrailEntry[] = []
    await loop(sample(130), { ...f.cx, brief: { ...CONWAY_BRIEF, tier } }, async h => h, { maxRounds: 0, onTrail: e => trail.push(e) })
    return trail
  }
  const c = (await trailOf('C')).filter(e => e.kind === 'decision' && e.message === `tier C: copy floor ${TIER_LIMITS.C.words} words`)
  record('t7 tier C page logs "tier C: copy floor 120 words" in the trail', c.length === 1, `${c.length} entr${c.length === 1 ? 'y' : 'ies'}`)
  const b = (await trailOf('B')).filter(e => e.message.startsWith('tier C'))
  record('t8 tier B page logs no tier C entry', b.length === 0, `${b.length} entries`)
}

async function unfixablePage(f: Fixtures): Promise<void> {
  out('(c) page the stub cannot fix')
  const lost = await loop(swap(f.conwayHtml, '</body>', '<script>throw new Error("fixture: unfixable")</script></body>'), f.cx, stubRepair)
  printTrail(lost.rounds)
  record('c unfixable page ends passed=false after exactly 3 rounds', !lost.passed && lost.repairRounds === 3, `passed=${lost.passed}, ${lost.repairRounds} repair rounds, ${lost.rounds.length} trail entries, blocks: ${summary(blocks(lost.failures))}`)
}

function fixtures(renderer: LocalRenderer): Fixtures {
  const conwayFacts = loadFacts('www.conwayelectric.com')
  const juanRaw = readReference('index_v3.html')
  const juan = withPageReviews(loadFacts('juanandonlyplumber.com'), 'juanandonlyplumber.com', juanRaw)
  // The hand-built pages predate the code-written SEO head; give them the standard block.
  const conwayHtml = withSeoBlock(readReference('conway_c0.html'), conwayFacts)
  const juanHtml = withSeoBlock(juanRaw, juan)
  return {
    conwayHtml, juanHtml,
    cx: { facts: conwayFacts, ledger: CONWAY_LEDGER, brief: CONWAY_BRIEF, knownUrls: crawlUrls('www.conwayelectric.com'), renderer },
    jx: { facts: juan, ledger: JUAN_LEDGER, knownUrls: crawlUrls('juanandonlyplumber.com'), renderer },
  }
}

async function main(): Promise<void> {
  const renderer = new LocalRenderer()
  try {
    const f = fixtures(renderer)
    await referencePages(f)
    await brokenPage(f)
    await unfixablePage(f)
    tierFloor()
    await tierTrailCheck(f)
    out('(d) form test')
    await formCheck(renderer)
    out('(e to g) new layout, filler and trial checks (checkQaMore.ts, card R4)')
    await moreChecks(renderer, record, f.cx, f.jx, f.juanHtml)
  } finally {
    renderer.close()
  }
  const bad = rows.filter(r => !r[1])
  out(`\n${'check'.padEnd(64)}result`)
  rows.forEach(r => out(`${r[0].slice(0, 62).padEnd(64)}${r[1] ? 'PASS' : 'FAIL'}`))
  out(bad.length ? `\nRESULT: FAIL (${bad.length} of ${rows.length})` : `\nRESULT: PASS (${rows.length} checks)`)
  process.exit(bad.length ? 1 : 0)
}

main().catch((e: Error) => { out(`check crashed: ${e.stack ?? e.message}`); process.exit(2) })
