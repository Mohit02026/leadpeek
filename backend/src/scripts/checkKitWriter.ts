import { readFileSync } from 'fs'
import { Narrative, isOk } from '../report/types'
import type { ReportBody } from '../report/narrative/corpus'
import { validateNarrative } from '../report/narrative/validate'
import { KIT_CAPS } from '../report/narrative/validateKit'
import { EXCHANGE_FOUR } from '../report/static/exchangeFour'

// Usage: cd "D:/lead peek/backend" && ../node_modules/.bin/ts-node --transpile-only src/scripts/checkKitWriter.ts </dev/null
// Kit prompt rules 15, 17 and 18 in the validator, offline. The accepted Newtown
// narrative (debug/prod-sync/w1/narrative-handoff) is rebuilt from its request's
// <data> block and must still validate with no issues. Each rule then gets a passing
// and a failing fixture, cut from that same data so only the rule under test changes.

const HANDOFF = 'D:/lead peek/debug/prod-sync/w1/narrative-handoff/'
const NEWTOWN = 'bd2506f0a9b08c96f233660b5ce50fb8603aa73af2c4610dd462080a1dab466e'

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const results: Array<{ name: string; ok: boolean }> = []
const record = (name: string, ok: boolean, note = ''): void => { results.push({ name, ok }); out(`${ok ? 'ok  ' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}`) }
const show = (issues: Array<{ slot: string; reason: string }>): string => issues.map(i => `${i.slot}: ${i.reason}`).join(' | ')

interface Fixture { body: ReportBody; narrative: Narrative }

function loadNewtown(): Fixture {
  const req = JSON.parse(readFileSync(`${HANDOFF}${NEWTOWN}.request.json`, 'utf8')) as { user: string }
  const dataText = /<data>\n([\s\S]*?)\n<\/data>/.exec(req.user)?.[1]
  if (!dataText) throw new Error('the Newtown request holds no <data> block')
  const data = JSON.parse(dataText) as Record<string, unknown>
  const body = { ...data, staticContent: EXCHANGE_FOUR } as unknown as ReportBody
  const narrative = Narrative.parse(JSON.parse(readFileSync(`${HANDOFF}${NEWTOWN}.response.json`, 'utf8')))
  return { body, narrative }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

// Plain, common words, so the vocabulary gate has nothing to flag and the length is the only issue.
const FILLER = 'Your desk stays clear and the phone rings more when people can find you. '
function filler(n: number): string {
  let t = ''
  while (t.length < n) t += FILLER
  return `${t.slice(0, n).replace(/\s+\S*$/, '').trimEnd()}.`
}

function wholeSentences(n: number): string {
  let t = ''
  while (t.length <= n) t += FILLER
  return t.trim()
}

function withText(f: Fixture, section: keyof Narrative, key: string, text: string): Fixture {
  const n = clone(f.narrative)
  const block = n[section] as unknown as Record<string, string>
  block[key] = text
  return { body: f.body, narrative: n }
}

function lengthChecks(base: Fixture): void {
  const cap = KIT_CAPS['summary.working']
  const over = withText(base, 'summary', 'working', filler(cap + 40))
  const at = withText(base, 'summary', 'working', filler(cap))
  const overIssues = validateNarrative(over.body, over.narrative).filter(i => i.slot === 'summary.working' && i.reason.includes('length cap'))
  record('18 fail: a slot over its cap is flagged with the length and the cap', overIssues.length === 1 && overIssues[0].reason.includes(`the cap is ${cap}`), show(overIssues))
  const atIssues = validateNarrative(at.body, at.narrative).filter(i => i.reason.includes('length cap'))
  record('18 pass: a slot at its cap is not flagged', atIssues.length === 0, show(atIssues))
  // Whole sentences, so the text stays under the schema's own maximum and only the kit cap is exceeded.
  const protect = withText(base, 'plan', 'protect', wholeSentences(KIT_CAPS['plan.protect'] + 1))
  record('18 fail: a second slot over its cap is flagged too', validateNarrative(protect.body, protect.narrative).some(i => i.slot === 'plan.protect' && i.reason.includes('the cap is 200')))
}

// The Newtown grid with a chosen count of sparse points (a synthetic value on real data).
function gridBody(base: ReportBody, sparse: number): ReportBody {
  const b = clone(base)
  if (isOk(b.grids)) for (const g of b.grids.grids) if (g.locationId === 'warminster') g.sparsePoints = sparse
  return b
}

function weakChecks(base: Fixture): void {
  const trend = 'Top 3 at 15 of 15 points, and you always win the top spot.'
  const bare = 'Across 1 grid we count 15 points and you are in the top 3 at all 15.'
  const sparseBody = gridBody(base.body, 2)
  const badNarr = clone(base.narrative)
  badNarr.grids.captions[0].text = trend
  badNarr.grids.closing = bare
  const bad = validateNarrative(sparseBody, badNarr).filter(i => i.slot === 'grids.captions[0].text' && i.reason.includes('weak-evidence'))
  record('15 fail: a trend claim on a sparse grid without weak-evidence wording is flagged', bad.length === 1, show(bad))

  const goodNarr = clone(badNarr)
  goodNarr.grids.closing = '2 points came back sparse, so read the trend with care.'
  const good = validateNarrative(sparseBody, goodNarr).filter(i => i.reason.includes('weak-evidence'))
  record('15 pass: the same trend passes once the closing says the points are sparse', good.length === 0, show(good))

  const denseIssues = validateNarrative(gridBody(base.body, 0), badNarr).filter(i => i.reason.includes('weak-evidence'))
  record('15 pass: a grid with no sparse points needs no weak-evidence wording', denseIssues.length === 0, show(denseIssues))
}

function directoryChecks(base: Fixture): void {
  const dirs = 'Directories that already link to you include homeadvisor.com, superpages.com, yellowpages.com and bbb.org.'
  const spike = withText(base, 'backlinks', 'whatYouHave', `${dirs} Their links spiked recently.`)
  const spikeIssues = validateNarrative(spike.body, spike.narrative).filter(i => i.slot === 'backlinks.whatYouHave' && i.reason.includes('surge, spike'))
  record('17 fail: a spike in directory links is flagged', spikeIssues.length === 1, show(spikeIssues))
  const surge = withText(base, 'backlinks', 'authorityText', '175 websites link to you, 422 links in all, for a domain authority score of 25. Backlinks surged this year.')
  const surgeIssues = validateNarrative(surge.body, surge.narrative).filter(i => i.reason.includes('surge, spike'))
  record('17 fail: a surge in backlinks is flagged', surgeIssues.length === 1, show(surgeIssues))
  const rankings = withText(base, 'backlinks', 'whatsNext', 'Point new links at the page for your main city. Your rankings jumped suddenly, so keep going.')
  const rankIssues = validateNarrative(rankings.body, rankings.narrative).filter(i => i.reason.includes('surge, spike'))
  record('17 pass: a jump in rankings, in a sentence without links, is not flagged', rankIssues.length === 0, show(rankIssues))
}

function newtownCheck(f: Fixture): void {
  const issues = validateNarrative(f.body, f.narrative)
  record('accepted Newtown narrative still validates with 0 issues', issues.length === 0, issues.length ? show(issues) : 'data rebuilt from its request')
}

function main(): number {
  const base = loadNewtown()
  newtownCheck(base)
  lengthChecks(base)
  weakChecks(base)
  directoryChecks(base)
  const failed = results.filter(r => !r.ok)
  out(`\n${results.length - failed.length}/${results.length} ok`)
  return failed.length ? 1 : 0
}

process.exit(main())
