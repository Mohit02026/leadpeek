import { buildCorpus } from '../report/narrative/corpus'
import type { ReportBody } from '../report/narrative/corpus'
import { slotLimits } from '../report/narrative/budget'
import { fallbackNarrative } from '../report/narrative/fallback'
import { unknownWords } from '../report/narrative/gate'
import { NARRATIVE_SYSTEM, narrativeUser } from '../report/narrative/prompt'
import { slotLines } from '../report/narrative/slots'
import { validateNarrative } from '../report/narrative/validate'
import { NO_BOOKING_LINK_NOTE } from '../report/types'
import type { Narrative } from '../report/types'
import { clone, glowBody, padText, withAudit, withCards } from './checkHardening9Kit'

// Usage: npx tsx src/scripts/checkHardening9Prompt.ts
// The slot table the model reads lists the per-page maximums, the checker enforces the same numbers, the template wording meets
// them, and the prompt says what the checker does (plain words, the volumes line, the booking slot, "N of M").

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
process.env.REPORT_VOCAB_GATE = 'enforce'

const rowOf = (user: string, slot: string): string => user.split('\n').find(l => l.startsWith(`${slot} |`)) ?? ''
const maxIn = (row: string): number => Number(/\| max (\d+) \|/.exec(row)?.[1] ?? NaN)
const issuesAt = (body: ReportBody, n: Narrative, slot: string): string[] => validateNarrative(body, n).filter(i => i.slot === slot).map(i => i.reason)
const withCard = (n: Narrative, text: string): Narrative => { const c = clone(n); c.otherNames.cards[0].text = text; return c }

function tableChecks(base: ReportBody): void {
  out('\n== the slot table lists the maximums for this page')
  const six = withAudit(withCards(base, 6, 'long'))
  const three = withAudit(withCards(base, 3, 'long'))
  const cards = 'otherNames.cards[].text'
  const limit = slotLimits(six)[cards]
  check(limit !== undefined && limit < 280, `six cards: the per-card limit is below the schema's 280 (${limit})`)
  check(maxIn(rowOf(narrativeUser(six), cards)) === limit, `six cards: the table the model reads shows max ${limit} (${rowOf(narrativeUser(six), cards)})`)
  check(maxIn(rowOf(narrativeUser(three), cards)) === 280, 'three cards: the table still shows max 280')
  check(slotLines(six).some(l => l.startsWith(`${cards} |`) && l.includes(`max ${limit}`)), 'slotLines(report) carries the limit')
  check(slotLines().some(l => l.startsWith(`${cards} |`) && l.includes('max 280')), 'slotLines() with no report is the schema table')
  const more = slotLimits(withAudit(withCards(base, 6, 'short')))[cards]
  check(more > limit, `shorter names leave room for more text (${more} against ${limit})`)
  const t = narrativeUser(six)
  check(maxIn(rowOf(t, 'website.headline')) === 28 && maxIn(rowOf(t, 'website.defects.<key>.title')) === 26, 'page 9: the headline and the defect titles are listed as one line each')
  const open = narrativeUser(base)
  check(maxIn(rowOf(open, 'website.headline')) === 44 && maxIn(rowOf(open, 'website.defects.<key>.title')) === 38 && maxIn(rowOf(open, 'website.defects.<key>.body')) === 210, 'page 9 without the audit band: two-line headline and titles, four-line bodies (still below the schema)')
  check(maxIn(rowOf(t, 'otherNames.whyBody')) < 440 && maxIn(rowOf(t, 'otherNames.whyHeadline')) < 120, 'page 5 panel slots are listed below the schema maximums for six cards')
  check(maxIn(rowOf(narrativeUser(three), 'otherNames.whyBody')) === 440, 'page 5 panel keeps its schema maximum for three cards')
}

function checkerChecks(base: ReportBody): void {
  out('\n== the checker enforces the same numbers')
  const six = withAudit(withCards(base, 6, 'long'))
  const tpl = fallbackNarrative(six)
  const max = slotLimits(six)['otherNames.cards[].text']
  const at = padText(max)
  check(issuesAt(six, withCard(tpl, `${at}x`), 'otherNames.cards[0].text').some(r => /over length: \d+ characters, the limit is \d+/.test(r)), `a card of ${max + 1} characters is rejected with the limit named`)
  check(!issuesAt(six, withCard(tpl, at), 'otherNames.cards[0].text').some(r => /over length/.test(r)), `a card of ${max} characters passes the length check`)
  const three = withAudit(withCards(base, 3, 'long'))
  const long = padText(max + 60)
  check(!issuesAt(three, withCard(fallbackNarrative(three), long), 'otherNames.cards[0].text').some(r => /over length/.test(r)), 'the same text on a three-card page is within its limit')
  const head = clone(tpl)
  head.website.headline = 'Two of the six checks found a problem'
  check(issuesAt(six, head, 'website.headline').some(r => /over length/.test(r)), 'a page 9 headline over one line is rejected')
  const title = clone(tpl)
  title.website.defects.localPhone.title = 'Your site shows a different phone number'
  check(issuesAt(six, title, 'website.defects.localPhone.title').some(r => /over length/.test(r)), 'a page 9 defect title over one line is rejected')
}

function templateChecks(base: ReportBody): void {
  out('\n== the template wording meets the limits and the checker')
  const cases: Array<[string, ReportBody]> = [['Glow data', base]]
  for (const n of [4, 5, 6]) for (const names of ['short', 'long', 'huge'] as const) cases.push([`${n} ${names}-named cards`, withAudit(withCards(base, n, names))])
  for (const [label, body] of cases) {
    const issues = validateNarrative(body, fallbackNarrative(body))
    check(issues.length === 0, `${label}: template wording has no issue${issues.length ? ` (${issues.slice(0, 2).map(i => `${i.slot}: ${i.reason}`).join(' | ')})` : ''}`)
  }
}

function bookingChecks(base: ReportBody): void {
  out('\n== a site with no booking link: the slot is still required and a neutral line passes')
  const body = clone(base) as unknown as { website: { defects: Record<string, unknown> } }
  body.website.defects.brokenBooking = { status: 'unchecked', evidence: null, source: null, note: NO_BOOKING_LINK_NOTE }
  const r = body as unknown as ReportBody
  const n = fallbackNarrative(r)
  n.website.defects.brokenBooking = { eyebrow: 'Your website', title: 'Not checked', body: 'No check ran.' }
  check(validateNarrative(r, n).filter(i => i.slot.startsWith('website.defects.brokenBooking')).length === 0, 'the neutral line the prompt asks for passes the checker')
  const missing = clone(n) as unknown as { website: { defects: Record<string, unknown> } }
  delete missing.website.defects.brokenBooking
  check(validateNarrative(r, missing as unknown as Narrative).length > 0, 'the slot cannot be left out (the schema requires it)')
}

function promptChecks(base: ReportBody): void {
  out('\n== the prompt says what the checker does')
  const rules = narrativeUser(base).split('<rules>')[1] ?? ''
  const rule = (n: number): string => rules.split('\n').filter(l => l.startsWith(`${n}. `))[0] ?? ''
  const block = (n: number): string => { const at = rules.indexOf(`\n${n}. `); const end = rules.indexOf(`\n${n + 1}. `); return rules.slice(at, end < 0 ? undefined : end) }
  check(/plain English/i.test(rules) && /technical (word|term)/i.test(rules) && /appears? in <data>/i.test(rules), '(a) plain words: a technical word only when it is in <data>')
  const corpus = buildCorpus(base)
  check(unknownWords('A placeholder page was found.', corpus).includes('placeholder') && /placeholder/.test(rules), '(a) the example word in the prompt really is one the checker rejects')
  check(/volumes/i.test(block(8)) && /code writes/i.test(block(8)), '(b) rule 8 says there is no slot for volumes and code writes that line')
  check(/brokenBooking|booking-link slot|booking slot/i.test(block(9)) && /renderer (will )?drop/i.test(block(9)), '(c) rule 9 tells the model to write one short neutral line in the booking slot that the renderer drops')
  check(/counted/.test(block(2)) && /rows times columns|grid size|points on the grid/i.test(block(2)), '(d) rule 2 says which "N of M" are allowed for grids (counted, not the grid size)')
  check(rule(2).length > 0 && rule(8).length > 0 && rule(9).length > 0, 'the rules keep their numbers')
  const grid = clone(base) as unknown as { grids: { grids: Array<{ counted: number; top3: number; cells: unknown[][] }> } }
  const g = grid.grids.grids[0]
  g.counted = 20
  g.top3 = 3
  const points = g.cells.length * (g.cells[0]?.length ?? 0)
  const gb = grid as unknown as ReportBody
  const tn = fallbackNarrative(gb)
  const caption = (text: string): string[] => issuesAt(gb, { ...tn, grids: { ...tn.grids, closing: text } }, 'grids.closing')
  check(caption(`Top 3 at 3 of ${points} points.`).some(r => new RegExp(`3 of ${points}`).test(r)), `the checker rejects "3 of ${points}" when the grid counted 20 of its ${points} cells`)
  check(caption('Top 3 at 3 of 20 points.').length === 0, 'and accepts "3 of 20" (top3 and counted)')
  check(NARRATIVE_SYSTEM.includes('<examples>'), 'the system prompt is unchanged in shape')
}

function main(): void {
  const base = glowBody()
  tableChecks(base)
  checkerChecks(base)
  templateChecks(base)
  bookingChecks(base)
  promptChecks(base)
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(f => `  - ${f}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

try { main() } catch (e) { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) }
