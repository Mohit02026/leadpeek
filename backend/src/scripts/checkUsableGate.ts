import { usable } from '../report/run/callCache'

// Usage: npx tsx src/scripts/checkUsableGate.ts
// The answer gate must turn a missing or malformed stored answer into a plain "not usable", never a TypeError.

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }

const CACHED_AT = '2026-11-20T00:00:00.000Z'
const VALID = { result: { text: '', structured: { keywords: [{ keyword: 'a', search_volume: 1 }] } }, cachedAt: CACHED_AT }
const TOOL = 'get_keyword_metrics'

function rejectsWithoutThrowing(label: string, hit: unknown): void {
  let verdict: boolean | 'threw' = 'threw'
  try { verdict = usable(TOOL, hit) } catch { verdict = 'threw' }
  check(verdict === false, `${label} is rejected as not usable (no TypeError)`)
}

rejectsWithoutThrowing('a null answer', null)
rejectsWithoutThrowing('an undefined answer', undefined)
rejectsWithoutThrowing('an empty object', {})
rejectsWithoutThrowing('an array', [VALID])
rejectsWithoutThrowing('a string', 'answer')
rejectsWithoutThrowing('a row with a null result', { result: null, cachedAt: CACHED_AT })
rejectsWithoutThrowing('a row with an undefined result', { cachedAt: CACHED_AT })
rejectsWithoutThrowing('a row whose result is an array', { result: [], cachedAt: CACHED_AT })
rejectsWithoutThrowing('a row without a date', { result: VALID.result })
check(usable(TOOL, VALID), 'a valid answer is still usable')
check(!usable(TOOL, { ...VALID, cachedAt: 'not a date' }), 'a valid answer with an unreadable date is still rejected')

process.stdout.write(fails.length ? `\nFAIL ${fails.length}: ${fails.join('; ')}\n` : '\nPASS all checks\n')
process.exit(fails.length ? 1 : 0)
