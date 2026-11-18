import fs from 'node:fs'
import path from 'node:path'
import type { Candidate } from '../pitch/autoRefs/candidates'
import { deriveTeardown } from '../pitch/autoRefs/derive'
import { Measure } from '../pitch/autoRefs/measureTypes'
import { photoCoverage } from '../pitch/autoRefs/pixels'

// Turns the captured measurements into code-derived Teardown files, no model involved.
//   npx ts-node --transpile-only src/scripts/buildAutoLibrary.ts [outDir]
// Reads reference-library/auto/queue.json and auto/capture/<id>.measure.json, writes one
// <id>.json per usable site (default outDir: reference-library/auto/teardowns) and a report.

const AUTO = path.resolve(__dirname, '../../../research/pitch-pipeline/reference-library/auto')
const outDir = process.argv[2] ? path.resolve(process.argv[2]) : path.join(AUTO, 'teardowns')

function main(): void {
  const queue = JSON.parse(fs.readFileSync(path.join(AUTO, 'queue.json'), 'utf8')) as Candidate[]
  fs.mkdirSync(outDir, { recursive: true })
  const reasons: Record<string, number> = {}
  let made = 0, missing = 0
  for (const c of queue) {
    const file = path.join(AUTO, 'capture', `${c.id}.measure.json`)
    if (!fs.existsSync(file)) { missing++; continue }
    const m = Measure.parse(JSON.parse(fs.readFileSync(file, 'utf8')))
    const png = path.join(AUTO, 'capture', `${c.id}.png`)
    const photo = fs.existsSync(png) ? photoCoverage(fs.readFileSync(png)) : undefined
    const r = deriveTeardown(m, { id: c.id, name: m.title || c.host, text: c.text, prior: c.prior, screenshot: `research/pitch-pipeline/reference-library/auto/capture/${c.id}.png`, photo })
    if (!r.teardown) { reasons[r.reason ?? 'unknown'] = (reasons[r.reason ?? 'unknown'] ?? 0) + 1; continue }
    fs.writeFileSync(path.join(outDir, `${c.id}.json`), JSON.stringify(r.teardown, null, 2))
    made++
  }
  process.stdout.write(`${made} teardowns written to ${outDir}; ${missing} not captured yet; not usable: ${JSON.stringify(reasons)}\n`)
}

main()
