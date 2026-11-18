import { combine, verdict } from '../pitch/judge'
import { CHECKLIST } from '../pitch/judge/schema'
import type { JudgeReply } from '../pitch/judge/schema'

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

process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
