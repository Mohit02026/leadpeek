import { DEFECT_FINDING, findingText } from '../report/narrative/fallbackFindings'
import { otherNamesText } from '../report/narrative/fallbackPages'
import type { ReportBody } from '../report/narrative/corpus'
import { isOk } from '../report/types'
import type { Finding } from '../report/types'
import { clone, glowBody } from './checkHardening9Kit'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkKitWording.ts </dev/null
// Offline. The template wording for the location-page phone defect and the lookalike domain, on the saved Glow data
// with the counts and years written in by the script. No network, no model call.

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

// A copy of the body with the local-phone defect found and its counts set.
function withPhoneCounts(b: ReportBody, shown: number, pages: number): ReportBody {
  const c = clone(b)
  if (!isOk(c.website)) throw new Error('fixture website is not ok')
  const d = c.website.defects.localPhone
  if (!d.evidence) throw new Error('fixture has no localPhone evidence')
  c.website.defects.localPhone = { ...d, status: 'found', evidence: { ...d.evidence, pagesWithLocalPhones: shown, pagesChecked: pages } }
  return c
}

// A copy of the body with the lookalike domain's links and first-seen year set (null year = not in the data).
function withLookalike(b: ReportBody, links: number, since: number | null): ReportBody {
  const c = clone(b)
  if (!isOk(c.backlinks) || !c.backlinks.lookalikeDomain) throw new Error('fixture has no lookalike domain')
  c.backlinks.lookalikeDomain = { ...c.backlinks.lookalikeDomain, links, since }
  return c
}

const BANNED_OLD = /appear on|Those local numbers|linked to your site|times since|time since/

function phoneChecks(base: ReportBody): void {
  out('-- location-page phone wording')
  const none = DEFECT_FINDING.localPhone(withPhoneCounts(base, 0, 60))?.body ?? ''
  check(none.includes('Your location pages do not show the Google profile number (0 of 60 pages checked show it).'), 'no page shows the profile number: "do not show ... (0 of 60 pages checked show it)"')
  check(!BANNED_OLD.test(none), 'the old "appear on" wording is gone')
  const some = DEFECT_FINDING.localPhone(withPhoneCounts(base, 3, 60))?.body ?? ''
  check(some.includes('Your location pages show the Google profile number on only 3 of 60 pages checked.'), 'some pages show it: "on only 3 of 60 pages checked"')
  check(!some.includes('do not show'), 'a page that shows the number is not described as "do not show"')
  const big = DEFECT_FINDING.localPhone(withPhoneCounts(base, 0, 1240))?.body ?? ''
  check(big.includes('(0 of 1,240 pages checked show it).'), 'counts over a thousand are grouped, as elsewhere in the report')
}

function lookalikeChecks(base: ReportBody): void {
  out('-- lookalike domain wording')
  const dated = withLookalike(base, 3, 2026)
  const finding: Finding = { id: 1, kind: 'lookalike-domain-links', severity: 'info', locationId: null, evidence: [{ path: 'backlinks.lookalikeDomain' }] }
  const t = findingText(dated, finding)?.body ?? ''
  check(t.includes('has 3 links to your site, first seen in 2026.'), 'finding body: "has 3 links to your site, first seen in 2026"')
  check(!BANNED_OLD.test(t), 'finding body: no "linked to your site" or "times since"')
  const undated = withLookalike(base, 3, null)
  const u = findingText(undated, finding)?.body ?? ''
  check(u.includes('has 3 links to your site.') && !u.includes('first seen'), 'no first-seen year in the data: "has 3 links to your site."')
  const one = findingText(withLookalike(base, 1, null), finding)?.body ?? ''
  check(one.includes('has 1 link to your site.'), 'one link reads singular')
  const look = isOk(dated.backlinks) ? dated.backlinks.lookalikeDomain : null
  const card = isOk(dated.otherNames) && look ? dated.otherNames.items.find(i => i.id === look.itemId) : undefined
  if (!card || !look) throw new Error('fixture has no other-name item for the lookalike domain')
  const text = otherNamesText(dated).cards.find(c => c.id === card.id)?.text ?? ''
  check(text.includes(`${look.domain} has 3 links to your site, first seen in 2026.`), 'page 5 card: the same wording')
  check(!BANNED_OLD.test(text), 'page 5 card: no "linked to your site" or "times since"')
  const cardUndated = otherNamesText(withLookalike(base, 3, null)).cards.find(c => c.id === card.id)?.text ?? ''
  check(cardUndated.includes(`${look.domain} has 3 links to your site.`), 'page 5 card without a year: "has 3 links to your site."')
}

function main(): void {
  const base = glowBody()
  phoneChecks(base)
  lookalikeChecks(base)
  out(fails.length ? `${fails.length} FAIL` : 'all checks pass')
  process.exit(fails.length ? 1 : 0)
}

main()
