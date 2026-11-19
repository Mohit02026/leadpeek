import { combine, verdict } from '../pitch/judge'
import { JUDGE_SYSTEM, judgeSystem } from '../pitch/judge/prompt'
import { CHECKLIST, GATE_CHECKS } from '../pitch/judge/schema'
import type { JudgeReply, JudgeResult } from '../pitch/judge/schema'
import { better, judgeFailures, reviseByJudge } from '../pitch/judge/revise'

// Offline check of how judge answers become a verdict. No model.
//   npx ts-node --transpile-only src/scripts/checkJudge.ts
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const reply = (winner: 'A' | 'B' | 'tie', failIds: string[] = []): JudgeReply => ({
  items: CHECKLIST.map(c => ({ id: c.id, pass: !failIds.includes(c.id), why: 'looked at the shot' })),
  pairwise: { winner, reasons: ['the photo is used better'] },
  fixes: [{ region: 'hero, 1440 shot', change: 'raise the photo to full width and 70% height' }],
})

check(combine('ours', 'ours') === 'ours' && combine('theirs', 'theirs') === 'theirs', 'agreement in both orders stands')
check(combine('ours', 'tie') === 'ours' && combine('tie', 'theirs') === 'theirs', 'a tie yields to the other order')
check(combine('ours', 'theirs') === 'tie', 'a split decision is a tie (position bias)')

const win = verdict(reply('A'), reply('B'))
check(win.winner === 'ours' && win.passed === 16 && win.beats, 'wins both orders and passes every item: beats the original')
const lose = verdict(reply('B'), reply('A'))
check(lose.winner === 'theirs' && !lose.beats, 'loses both orders: does not beat the original')
const split = verdict(reply('A'), reply('A'))
check(split.winner === 'tie' && !split.beats, 'prefers the first page in both orders: a tie, not a win')
const weak = verdict(reply('A', ['hierarchy', 'rhythm']), reply('B'))
check(weak.winner === 'ours' && weak.passed === 14 && !weak.beats, 'wins but passes 14/16: below 90%, does not beat it')
check(weak.failed.map(f => f.id).join() === 'hierarchy,rhythm', 'failed items are listed by id')
const missing = verdict({ ...reply('A'), items: reply('A').items.slice(0, 10) }, reply('B'))
check(missing.passed === 10 && missing.failed.length === 6, 'an unanswered item counts as a fail')
check(win.fixes.length === 1, 'duplicate fix regions are merged')

// Creativity items are reported apart and never change the core score or the verdict.
{
  const flaw = verdict(reply('A', ['distinct', 'memorable']), reply('B'))
  check(flaw.passed === 16 && flaw.total === 16 && flaw.beats, 'failing the creativity items does not change the core 16 or the verdict')
  check(flaw.creative.passed === 1 && flaw.creative.total === 3 && flaw.creative.failed.map(x => x.id).join() === 'distinct,memorable', 'creativity items are counted and listed on their own')
}
// First-pass gate items are asked only when the gate is on, and are reported apart from the core and creative counts.
{
  const withGate = (fails: string[]) => ({ ...reply('A'), items: [...reply('A').items, ...GATE_CHECKS.map(g => ({ id: g.id, pass: !fails.includes(g.id), why: 'looked at the shot' }))] })
  const g = verdict(withGate(['logo-legible']), reply('B'))
  check(g.gate?.passed === 3 && g.gate?.total === 4 && g.gate.failed.map(x => x.id).join() === 'logo-legible', 'gate items are counted on their own')
  check(g.passed === 16 && g.total === 16 && g.beats, 'a failed gate item does not change the core 16 or the verdict')
  check(verdict(reply('A'), reply('B')).gate === undefined, 'with the gate off the result has no gate field')
  check(judgeSystem(true).includes('logo-legible') && !judgeSystem(false).includes('logo-legible') && JUDGE_SYSTEM === judgeSystem(), 'the gate items are in the prompt only when asked')
}
// The revision step: kept only when the judge likes it better and the QA rules still hold.
{
  const mk = (winner: 'ours' | 'theirs' | 'tie', passed: number): JudgeResult => ({ passed, total: 16, failed: [{ id: 'rhythm', why: 'voids around the testimonials' }], creative: { passed: 2, total: 3, failed: [] }, pairwise: [], winner, fixes: [{ region: 'testimonials', change: 'align the three quotes in one row' }], beats: winner === 'ours' && passed >= 15 })
  const stub = (after: JudgeResult, blocks = 0, edit = true) => ({
    repair: async (h: string) => (edit ? `${h}<!--revised-->` : h), blocks: async () => blocks, judge: async () => after,
  })
  const base = mk('ours', 12)
  const failures = judgeFailures(base)
  check(failures.length === 2 && failures[0].check === 'judge-rhythm' && failures[1].check === 'judge-fix', 'failed items and fixes become repair failures')
  check(better(mk('ours', 14), base) && !better(mk('ours', 12), base) && !better(mk('theirs', 16), base), 'a revision must pass more items and still win')
  check(better(mk('ours', 8), mk('tie', 12)), 'turning a tie into a win counts as better')
  void (async () => {
    const win = await reviseByJudge('<p>x</p>', base, stub(mk('ours', 15)))
    check(win.kept === 'revised' && win.html.includes('<!--revised-->') && win.after?.beats === true, 'a better revision replaces the page')
    const worse = await reviseByJudge('<p>x</p>', base, stub(mk('ours', 9)))
    check(worse.kept === 'original' && worse.html === '<p>x</p>', 'a worse revision is dropped')
    const broke = await reviseByJudge('<p>x</p>', base, stub(mk('ours', 16), 2))
    check(broke.kept === 'original' && broke.after === null && /broke 2 QA/.test(broke.note), 'a revision that breaks QA rules is dropped without judging')
    const same = await reviseByJudge('<p>x</p>', base, stub(mk('ours', 16), 0, false))
    check(same.kept === 'original' && /same page/.test(same.note), 'a repair that changes nothing is reported')
    const done = await reviseByJudge('<p>x</p>', mk('ours', 16), stub(mk('ours', 16)))
    check(done.kept === 'original' && /no revision/.test(done.note), 'a page that already beats the original is not revised')
    process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
    process.exit(bad === 0 ? 0 : 1)
  })()
}
