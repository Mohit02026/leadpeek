import { answeredType } from '../services/seoRunStore'
import type { ReviewAnswer } from '../report/run/reviewStep'

// Usage: npx tsx src/scripts/checkAnsweredType.ts   (run from backend/)
// Offline. Which business type the report lists once the admin has answered the review question.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const withCategories = (...categories: string[][]) => ({ google: categories.map(c => ({ title: 'Sample Business', categories: c })) })

function main(): number {
  const plastic = withCategories(['Plastic surgeon', 'Hair transplantation clinic'])
  const typed: ReviewAnswer = { choice: 'typed', type: 'Med spa', services: [] }

  check(answeredType(plastic, typed) === 'Med spa', 'typed: the typed type is stored', String(answeredType(plastic, typed)))
  check(answeredType(plastic, { choice: 'typed', type: '  Med spa \t', services: [] }) === 'Med spa', 'typed with surrounding spaces: trimmed')
  check(answeredType(plastic, { choice: 'google' }) === 'Plastic surgeon', "google: the first category of the first entry", String(answeredType(plastic, { choice: 'google' })))
  check(answeredType(withCategories([]), { choice: 'google' }) === null, 'google with no categories: row left unchanged')
  check(answeredType({ google: [] }, { choice: 'google' }) === null, 'google with no profile at all: row left unchanged')
  check(answeredType(plastic, { choice: 'cancel' }) === null, 'cancel: row left unchanged')

  return failures ? 1 : 0
}

out('The business type the report lists after the review answer')
const code = main()
out(code ? `\nFAIL ${failures} check(s)` : '\nPASS')
process.exit(code)
