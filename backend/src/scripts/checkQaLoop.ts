import type { EvalFailure } from '../pitch/types'
import { loop, LocalRenderer, runChecks, QaContext, Repair } from '../pitch/qaLoop'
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

async function unfixablePage(f: Fixtures): Promise<void> {
  out('(c) page the stub cannot fix')
  const lost = await loop(swap(f.conwayHtml, '</body>', '<script>throw new Error("fixture: unfixable")</script></body>'), f.cx, stubRepair)
  printTrail(lost.rounds)
  record('c unfixable page ends passed=false after exactly 3 rounds', !lost.passed && lost.repairRounds === 3, `passed=${lost.passed}, ${lost.repairRounds} repair rounds, ${lost.rounds.length} trail entries, blocks: ${summary(blocks(lost.failures))}`)
}

function fixtures(renderer: LocalRenderer): Fixtures {
  const conwayHtml = readReference('conway_c0.html')
  const juanHtml = readReference('index_v3.html')
  const juan = withPageReviews(loadFacts('juanandonlyplumber.com'), 'juanandonlyplumber.com', juanHtml)
  return {
    conwayHtml, juanHtml,
    cx: { facts: loadFacts('www.conwayelectric.com'), ledger: CONWAY_LEDGER, brief: CONWAY_BRIEF, knownUrls: crawlUrls('www.conwayelectric.com'), renderer },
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
