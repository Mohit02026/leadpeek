import { auditIssues } from '../pitch/build/audit'
import { loadTrialInput } from '../pitch/trial/inputs'

// Offline check of the builder's grounding audit on Numa Spa's facts: numbers, links and phone numbers must trace
// to Facts; plain wording and composites found anywhere in Facts do not cost a rebuild round. No model.
//   npx ts-node --transpile-only src/scripts/checkAudit.ts
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const input = loadTrialInput('numaspa.com')
const run = (text: string, key: string): string[] => auditIssues([{ text, key }], input.facts, input.ledger)

check(run('(757) 800-0756', 'phone').length === 0, 'the real phone number passes')
check(run('(757) 111-2222', 'phone').length === 1, 'a phone number that is not in Facts fails')
check(run('9,999 treatments', 'highlights.differentiators').length === 1, 'an invented number fails')
check(run('622 Google reviews', 'reviewCount').length === 0, 'a real number in a sentence passes under its key')
check(run('Average rating on Google', 'rating').length === 0, 'a plain label is not worth a rebuild round')
check(run('Med spa in Newport News', 'trade, business.city').length === 0, 'plain wording cited to two keys passes')
check(run('"Dr Kenneth Ortiz" / "Medical Director"', 'highlights.team#0').length === 0, 'a name and role cited together pass when both are in Facts')
check(run('Trading since 2013', 'highlights.founded').length === 0, 'the founding line passes')
check(run('We offer complimentary consults', 'highlights.offers#0').length === 0, 'an offer sentence passes')
check(run('https://numaspa.com/prp/', 'client_urls').length === 0, 'a client url passes')
check(run('https://evil.example/x', 'client_urls').length === 1, 'a link that is not a client url fails')
check(run('Treatments at Numa Spa, Newport News', 'business.name').length === 0, 'a heading containing the cited name passes')

process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
