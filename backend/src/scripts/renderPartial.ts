import fs from 'node:fs'
import path from 'node:path'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { validateData } from '../report/run/assemble'
import { renderFiles } from '../report/run/output'

// Usage: npx ts-node --transpile-only src/scripts/renderPartial.ts <runDir>
// A PREVIEW of a run that is waiting for its narrative: takes data.partial.json, fills the
// narrative with the template (fallback) sentences and renders into <runDir>/preview-fallback/.
// It is not the deliverable: the real report is written by --resume once an answer exists.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }

async function main(): Promise<number> {
  const runDir = path.resolve(process.argv[2] ?? '')
  const partial = JSON.parse(fs.readFileSync(path.join(runDir, 'data.partial.json'), 'utf8')) as { data: ReportBody }
  const checked = validateData({ ...partial.data, narrative: fallbackNarrative(partial.data) })
  if (!checked.ok) { checked.issues.forEach(i => out(`INVALID ${i}`)); return 1 }
  const dir = path.join(runDir, 'preview-fallback')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(checked.data, null, 2))
  const r = await renderFiles(checked.data, dir)
  out(`preview written to ${dir}: ${r.pdfPages} PDF pages, ${r.problems.length} layout problems`)
  r.problems.forEach(p => out(`  ${p}`))
  return 0
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
