import dotenv from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import { costOf } from '../ai/pitchSpend'
import { modelFor, resetUsage, usage } from '../ai/provider'
import { crossChecks } from '../report/checks'
import type { ReportBody } from '../report/narrative/corpus'
import { NARRATIVE_SYSTEM, narrativeUser } from '../report/narrative/prompt'
import { STAGE, writeNarrative } from '../report/narrative/stage'
import { validateNarrative, vocabMode, vocabWarnings } from '../report/narrative/validate'
import { writeArtifacts } from '../report/render/artifacts'
import { ReportData } from '../report/types'

// Writes a report's narrative with the model from a saved report's measured data. No OpenSEO call and no collection: the data file is
// read as it is (a stored report, or one you edited to try other businesses and words). Only the narrative model call costs money.
//   npx tsx src/scripts/narrativeLocal.ts <report.json> <outDir>                       dry run: prompt size and the highest possible cost
//   npx tsx src/scripts/narrativeLocal.ts <report.json> <outDir> --live --cap 1.50     the real call (at most 2: one write, one repair)
//   add  --gate enforce|warn|off  to set the vocabulary gate for this run (default warn: unknown words are listed, not enforced)
// Writes narrative.json, narrative-trail.json (validator issues, vocabulary warnings, the call trail), and the rendered report.

dotenv.config({ path: path.resolve(__dirname, '../../.env') })
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const flag = (n: string): string | null => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] ?? '' : null }

function estimate(body: ReportBody): { inputTokens: number; maxUsd: number } {
  const chars = NARRATIVE_SYSTEM.length + narrativeUser(body).length
  const inputTokens = Math.round(chars / 3.5)
  const one = costOf({ model: modelFor(STAGE), inputTokens, outputTokens: 9000 })
  const two = costOf({ model: modelFor(STAGE), inputTokens: inputTokens * 2 + 9000, outputTokens: 9000 })
  return { inputTokens, maxUsd: one + two }
}

async function main(): Promise<number> {
  const [file, dir] = process.argv.slice(2).filter(a => !a.startsWith('--'))
  if (!file || !dir) { out('usage: narrativeLocal.ts <report.json> <outDir> [--live --cap <usd>] [--gate enforce|warn|off]'); return 1 }
  const gate = flag('--gate')
  if (gate) process.env.REPORT_VOCAB_GATE = gate
  const raw = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as Record<string, unknown>
  delete raw._notes
  const parsed = ReportData.safeParse(raw)
  if (!parsed.success) { parsed.error.issues.slice(0, 8).forEach(i => out(`schema  ${i.path.join('.') || '(root)'}: ${i.message}`)); return 1 }
  const { narrative: _old, ...body } = parsed.data
  const est = estimate(body as ReportBody)
  out(`model ${modelFor(STAGE)}; prompt about ${est.inputTokens.toLocaleString('en-US')} input tokens; gate ${vocabMode()}`)
  out(`highest possible cost (write plus one repair, 9,000 output tokens each): about $${est.maxUsd.toFixed(2)}`)
  if (!process.argv.includes('--live')) { out('dry run: no call made. Add --live --cap <usd> to run it.'); return 0 }
  const cap = Number(flag('--cap'))
  if (!(cap > 0)) { out('refusing to call the model without --cap <usd> (a spend limit for this run)'); return 1 }
  process.env.PITCH_MAX_USD = String(cap)
  resetUsage()
  const res = await writeNarrative(body as ReportBody, { json: { mode: 'live' } })
  const issues = validateNarrative(body as ReportBody, res.narrative)
  const warnings = vocabMode() === 'warn' ? vocabWarnings(body as ReportBody, res.narrative) : []
  const spent = usage().filter(u => !u.cached).reduce((s, u) => s + costOf(u), 0)
  fs.mkdirSync(path.resolve(dir), { recursive: true })
  fs.writeFileSync(path.join(dir, 'narrative.json'), JSON.stringify(res.narrative, null, 1))
  fs.writeFileSync(path.join(dir, 'narrative-trail.json'), JSON.stringify({ issues, vocabWarnings: warnings, trail: res.narrativeTrail, usdSpent: Number(spent.toFixed(4)) }, null, 1))
  out(`calls: ${usage().filter(u => !u.cached).length}; spent $${spent.toFixed(3)}; validator issues left: ${issues.length}; vocabulary warnings: ${warnings.length}`)
  res.narrativeTrail.forEach(t => out(`  ${t.kind}${t.slot ? ` ${t.slot}` : ''}: ${t.message}`.slice(0, 200)))
  warnings.forEach(w => out(`  vocab ${w.slot}: ${w.reason}`.slice(0, 200)))
  const full = { ...body, narrative: res.narrative } as ReportData
  crossChecks(full).forEach(m => out(`  WARN check ${m}`))
  const r = await writeArtifacts(full, path.resolve(dir))
  out(`rendered ${r.pdfPages} pages to ${r.dir}${r.issues.length ? `; ${r.issues.length} overflow issue(s)` : ''}`)
  return 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
