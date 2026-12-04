import { PLAIN_UNEXPECTED, clientReason, isRawEngineError } from '../report/run/clientReason'

// Usage: npx tsx src/scripts/checkClientReason.ts
// Offline: raw JavaScript engine messages become one plain sentence in report text; our own provider and validation
// sentences pass through unchanged. Exits 1 on any failure.

const fails: string[] = []
const check = (ok: boolean, what: string): void => {
  if (!ok) fails.push(what)
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`)
}

const RAW = [
  "Cannot read properties of undefined (reading 'structured')",
  "undefined is not an object (evaluating 'res.items.map')",
  'res.rows.find is not a function',
  'value is not iterable',
  'Unexpected token < in JSON at position 0',
  'Error: boom at parse (/app/dist/report/x.js:12:5)',
  'got [object Object] instead of a string',
  "ReferenceError: foo is not defined",
  'Maximum call stack size exceeded',
]

const OURS = [
  'the audit could not be collected (not stored for this domain)',
  'the call cap (20) was reached before this could be collected.',
  'timed out at 10:30:00 on the provider side',
  'no result for "dentist near me"',
  '"best plumber": quota exceeded for today',
]

for (const msg of RAW) check(isRawEngineError(msg) && clientReason(msg) === PLAIN_UNEXPECTED, `raw engine text is replaced: ${msg.slice(0, 50)}`)
for (const msg of OURS) check(!isRawEngineError(msg) && clientReason(msg) === msg, `our own sentence is kept: ${msg.slice(0, 50)}`)
check(clientReason('') === '', 'an empty message stays empty')

if (fails.length) { process.stdout.write(`\n${fails.length} failed\n`); process.exit(1) }
process.stdout.write('\nall passed\n')
