import { readFileSync } from 'fs'
import { Facts } from '../pitch/types'

// Usage: npx ts-node --transpile-only src/scripts/validateFacts.ts <facts.json...>
// Exits non-zero when any file does not parse against the Facts schema.
function check(path: string): boolean {
  const parsed = Facts.safeParse(JSON.parse(readFileSync(path, 'utf8')))
  if (parsed.success) { process.stdout.write(`ok   ${path}\n`); return true }
  const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')
  process.stdout.write(`FAIL ${path}\n${issues}\n`)
  return false
}

const results = process.argv.slice(2).map(check)
process.exit(results.length > 0 && results.every(Boolean) ? 0 : 1)
