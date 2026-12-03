import { shareOf } from '../report/narrative/fallbackKit'
import { authority } from '../report/derive/ledgerSite'
import type { ReportBody } from '../report/narrative/corpus'
import { isOk } from '../report/types'
import { clone, glowBody } from './checkHardening9Kit'

// Usage: cd backend && ../node_modules/.bin/ts-node --transpile-only src/scripts/checkShareWording.ts </dev/null
// Offline. A single-location report always has the focus holding every measured search, so the share sentence and
// the ledger's "where X% of measured searches are" clause must drop out at 100%, and stay when the share is below it.
// Exit 1 on any failure.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failures = 0
const check = (ok: boolean, what: string): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'}  ${what}`) }

function withShare(b: ReportBody, focusVolume: number, measuredTotal: number, focusPct: number): ReportBody {
  const c = clone(b)
  if (!isOk(c.backlinks) || !isOk(c.volumes)) throw new Error('fixture backlinks or volumes not ok')
  c.volumes.share = { focusLocationId: c.meta.locations[0].id, focusVolume, measuredTotal, focusPct }
  return c
}

function shareChecks(): void {
  out('-- shareOf')
  check(shareOf('Houston', { focusVolume: 500, measuredTotal: 500 }) === '', 'focus equal to total returns an empty share line')
  check(shareOf('Houston', { focusVolume: 600, measuredTotal: 500 }) === '', 'focus above total returns an empty share line')
  check(shareOf('Houston', { focusVolume: 0, measuredTotal: 0 }) === '', 'focus 0 and total 0 returns an empty share line')
  const part = shareOf('Houston', { focusVolume: 300, measuredTotal: 500 })
  check(part === 'Houston is 300 of the 500 monthly searches we could measure.', `focus below total keeps the "X of the Y" sentence (got "${part}")`)
}

function authorityChecks(base: ReportBody): void {
  out('-- ledger authority finding')
  const whole = authority(withShare(base, 500, 500, 100))
  if (!whole) throw new Error('authority returned no draft at 100%')
  check(!whole.finding.includes('100%'), 'finding at 100% has no "100%"')
  check(!whole.finding.includes('of measured searches'), 'finding at 100% has no "of measured searches" clause')
  const place = base.meta.locations[0].label
  check(whole.finding.includes(` but ${place} is not winning`), `finding at 100% reads as a sentence (got "${whole.finding}")`)
  check(!whole.evidence.includes('measured monthly searches'), 'evidence at 100% drops the "N of N" search count')
  const part = authority(withShare(base, 310, 500, 62))
  if (!part) throw new Error('authority returned no draft at 62%')
  check(part.finding.includes('62%'), 'finding at 62% keeps "62%"')
  check(part.evidence.includes('310 of 500 measured monthly searches'), 'evidence at 62% keeps "310 of 500 measured monthly searches"')
}

function main(): void {
  shareChecks()
  authorityChecks(glowBody())
  out(failures ? `${failures} failure(s)` : 'all share wording checks passed')
  process.exitCode = failures ? 1 : 0
}

main()
