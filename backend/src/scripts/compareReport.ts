import fs from 'node:fs'
import path from 'node:path'
import { ReportData } from '../report/types'
import { compareReports, toMarkdown } from '../report/run/compare'

// Usage: npx ts-node --transpile-only src/scripts/compareReport.ts <runDir/data.json> <expected.json>
// Card R3.3 b. Section by section comparison of a run with the Spec data; writes
// compare.md next to data.json and prints the headline.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }

function load(file: string): ReportData {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  delete raw._notes
  return ReportData.parse(raw)
}

function main(): number {
  const [dataFile, expectedFile] = process.argv.slice(2)
  if (!dataFile || !expectedFile) { out('usage: compareReport.ts <data.json> <expected.json>'); return 2 }
  const rows = compareReports(load(dataFile), load(expectedFile))
  const file = path.join(path.dirname(path.resolve(dataFile)), 'compare.md')
  fs.writeFileSync(file, toMarkdown(rows, `Comparison with the Spec: ${path.basename(path.dirname(path.resolve(dataFile)))}`))
  const n = (l: string): number => rows.filter(r => r.level === l).length
  out(`${rows.length} checks: ${n('same')} same, ${n('info')} info, ${n('diff')} structure differences, ${n('must-explain')} to explain`)
  for (const r of rows.filter(x => x.level === 'diff' || x.level === 'must-explain')) out(`  ${r.level.toUpperCase()} ${r.section} / ${r.item}: this run ${r.actual} | Spec ${r.expected}`)
  out(`written ${file}`)
  return 0
}

if (require.main === module) process.exit(main())
