import fs from 'node:fs'
import path from 'node:path'
import { gradeAll } from '../pitch/golden/grade'
import { GOLDEN_DIR, listFixtures } from '../pitch/golden/fixtures'
import { differences, regressions, table, toBaseline } from '../pitch/golden/report'
import type { Regression } from '../pitch/golden/report'
import { STAGES } from '../pitch/golden/stages'
import type { Stage } from '../pitch/golden/stages'
import { readTruth } from '../pitch/golden/truth'
import { Baseline } from '../pitch/golden/types'
import type { Fixture, HostResult, LastRun } from '../pitch/golden/types'

// Usage: npx ts-node --transpile-only src/scripts/goldenRun.ts [--update-baseline] [--host <substring>] [--stage <name>]
// Runs every registered stage offline over research/pitch-pipeline/golden/<host>/,
// grades each field C/P/W/M/N against expected.json, writes golden/last-run.json
// and diffs the grades with golden/baseline.json. Exit 1 when any grade got worse.

const out = (s: string) => process.stdout.write(`${s}\n`)
const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined }

async function runStage(name: string, run: Stage['run'], fixtures: Fixture[]): Promise<Record<string, HostResult>> {
  const rows: Record<string, HostResult> = {}
  for (const fx of fixtures) {
    const output = await run(fx)
    const grades = gradeAll(output, readTruth(fx.expected.truth))
    rows[fx.host] = { label: fx.label, grades, reportGrades: fx.expected.grades, values: { ...output } }
  }
  out(`\n## Stage: ${name}\n\n${table(rows)}`)
  return rows
}

function readBaseline(file: string): Baseline | null {
  return fs.existsSync(file) ? Baseline.parse(JSON.parse(fs.readFileSync(file, 'utf8'))) : null
}

function checkBaseline(file: string, stages: Record<string, Record<string, HostResult>>, update: boolean): Regression[] {
  const fresh = toBaseline(stages)
  const base = readBaseline(file)
  if (update || !base) {
    fs.writeFileSync(file, JSON.stringify(fresh, null, 2))
    out(update ? `\nbaseline updated: ${file}` : `\nno baseline found; wrote ${file} from this run (first run, nothing to diff)`)
    return []
  }
  const found = Object.entries(stages).flatMap(([stage, rows]) => (base.stages[stage] ? regressions(stage, rows, base.stages[stage]) : []))
  const added = Object.keys(stages).filter(s => !base.stages[s])
  if (added.length) {
    fs.writeFileSync(file, JSON.stringify({ stages: { ...base.stages, ...Object.fromEntries(added.map(s => [s, fresh.stages[s]])) } }, null, 2))
    out(`\nbaseline had no entry for stage(s) ${added.join(', ')}; added from this run`)
  }
  return found
}

async function main(): Promise<number> {
  const listing = listFixtures(arg('--host'))
  for (const s of listing.skipped) out(`skipped ${s.host}: ${s.reason}`)
  for (const s of listing.invalid) out(`INVALID fixture ${s.host}: ${s.reason}`)
  if (listing.invalid.length) return 2
  if (!listing.fixtures.length) { out(`no fixtures with expected.json under ${GOLDEN_DIR}`); return 2 }
  const only = arg('--stage')
  const stages: Record<string, Record<string, HostResult>> = {}
  for (const st of STAGES.filter(s => !only || s.name === only)) stages[st.name] = await runStage(st.name, st.run, listing.fixtures)
  const last: LastRun = { ranAt: new Date().toISOString(), stages }
  fs.writeFileSync(path.join(GOLDEN_DIR, 'last-run.json'), JSON.stringify(last, null, 2))
  for (const [stage, rows] of Object.entries(stages)) {
    const diff = differences(rows)
    out(`\nDifferences from the grades in expected.json (${stage}): ${diff.length ? '' : 'none'}${diff.map(d => `\n  ${d}`).join('')}`)
  }
  const bad = checkBaseline(path.join(GOLDEN_DIR, 'baseline.json'), stages, process.argv.includes('--update-baseline'))
  for (const r of bad) out(`REGRESSION ${r.stage} ${r.host} ${r.field}: ${r.was} -> ${r.now}`)
  if (!bad.length) out('\nno grade worse than baseline')
  return bad.length ? 1 : 0
}

main().then(code => process.exit(code)).catch(err => { process.stderr.write(`${(err as Error).stack ?? err}\n`); process.exit(2) })
