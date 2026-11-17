import { readFileSync } from 'fs'
import { resolve } from 'path'
import { ReportData } from '../report/types'
import { crossChecks } from '../report/checks'

// Usage: npx ts-node --transpile-only src/scripts/validateReport.ts [file.json]
// Parses a JSON file against ReportData, then runs the cross-field checks in
// report/checks.ts. Prints every issue with its path. Exit 1 on any failure.
// A top-level "_notes" key is documentation for humans and is dropped first.

const DEFAULT_FILE = '../research/seo-report/golden/glow/expected.json'
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

function load(file: string): unknown {
  const raw: unknown = JSON.parse(readFileSync(resolve(file), 'utf8'))
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('the file must hold one JSON object')
  const { _notes: _dropped, ...rest } = raw as Record<string, unknown>
  return rest
}

function main(): number {
  const file = process.argv[2] ?? DEFAULT_FILE
  let data: unknown
  try { data = load(file) } catch (e) { out(`FAIL cannot read ${file}: ${e instanceof Error ? e.message : String(e)}`); return 1 }
  const parsed = ReportData.safeParse(data)
  if (!parsed.success) {
    parsed.error.issues.forEach(i => out(`schema  ${i.path.join('.') || '(root)'}: ${i.message}`))
    out(`FAIL ${parsed.error.issues.length} schema issue(s) in ${file}`)
    return 1
  }
  const issues = crossChecks(parsed.data)
  issues.forEach(i => out(`check   ${i}`))
  out(issues.length ? `FAIL ${issues.length} consistency issue(s) in ${file}` : `PASS ${file} parses as ReportData and is consistent`)
  return issues.length ? 1 : 0
}

process.exit(main())
