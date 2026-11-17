import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { OpenSeoError, openSeoSession } from '../services/openseo'
import type { PitchMode } from '../ai/provider'
import { parseRunConfig, runFolderName } from '../report/run/config'
import type { RunConfig } from '../report/run/config'
import { creditsFromCalls, formatPlan, planRun } from '../report/run/estimate'
import { selectProject } from '../report/run/project'
import { runReport } from '../report/run/runReport'
import { loadStored } from '../report/run/runStore'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { isOk } from '../report/types'
import type { ReportData } from '../report/types'
import type { RunOutcome } from '../report/run/types'

// Usage:
//   npx ts-node --transpile-only src/scripts/runReport.ts --config <file.json>                         dry run: call plan and estimate, no spend
//   npx ts-node --transpile-only src/scripts/runReport.ts --config <file.json> --live --max-calls N [--out dir]
//   npx ts-node --transpile-only src/scripts/runReport.ts --resume <runDir> [--live --max-calls N]    replay saved responses; live only for what is missing
// Card R3.2. A live run writes report.pdf, report.html, data.json, calls.json, raw/ and p1..p13.png
// to research/seo-report/runs/<company>-<date>/. The narrative uses PITCH_AI_MODE (default handoff):
// when its request file is written and no answer exists yet, the run stops, saves data.partial.json
// and prints the request path. It never answers the request itself.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const RUNS = path.resolve(__dirname, '../../../research/seo-report/runs')

interface Args { config?: string; live: boolean; maxCalls?: number; out?: string; resume?: string }

function parseArgs(argv: string[]): Args {
  const a: Args = { live: false }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    if (k === '--live') a.live = true
    else if (k === '--config') a.config = argv[++i]
    else if (k === '--max-calls') a.maxCalls = Number(argv[++i])
    else if (k === '--out') a.out = argv[++i]
    else if (k === '--resume') a.resume = argv[++i]
    else throw new Error(`unknown argument ${k}`)
  }
  if (a.maxCalls !== undefined && (!Number.isInteger(a.maxCalls) || a.maxCalls < 1)) throw new Error('--max-calls must be a positive whole number')
  if (a.live && a.maxCalls === undefined) throw new Error('--live needs --max-calls N: a live run without a cap is not allowed')
  return a
}

const readConfig = (file: string): RunConfig => parseRunConfig(JSON.parse(fs.readFileSync(file, 'utf8')) as unknown)

// One HTTP/2 connection for the run. If the gateway drops it, the next call opens a fresh one (the failed call itself is not resent here).
async function liveTransport(): Promise<{ transport: Transport; close: () => void }> {
  let s = await openSeoSession()
  const transport: Transport = async (tool, args) => {
    try { return await s.callStructured(tool, args) } catch (e) {
      if (e instanceof OpenSeoError && /unreachable|unreadable/.test(e.message)) { s.close(); s = await openSeoSession() }
      throw e
    }
  }
  return { transport, close: () => s.close() }
}

function narrativeMode(): PitchMode {
  const m = process.env.PITCH_AI_MODE
  return m === 'live' || m === 'record' || m === 'replay' || m === 'handoff' ? m : 'handoff'
}

function printSections(d: ReportData): void {
  const names = ['standing', 'grids', 'otherNames', 'profiles', 'backlinks', 'volumes', 'aiCheck', 'website'] as const
  for (const n of names) {
    const s = d[n]
    out(`  ${n.padEnd(11)} ${isOk(s) ? 'ok' : `unavailable: ${s.reason}`}`)
  }
  out(`  findings ${d.findings.length}, plan steps ${d.plan.steps.length}, caveats ${d.meta.caveats.length}`)
}

function printCost(session: RunSession, config: RunConfig, maxCalls: number | null): void {
  const plan = planRun(config, maxCalls)
  const counts = session.countsByTool()
  const planned = new Map<string, number>()
  for (const s of plan.steps) planned.set(s.tool, (planned.get(s.tool) ?? 0) + s.calls)
  out(`Calls used: ${session.spent()} of a cap of ${session.maxCalls} (planned about ${plan.totalCalls})`)
  for (const [tool, n] of Object.entries(counts)) out(`  ${tool.padEnd(26)} ${String(n).padStart(3)} used, ${planned.get(tool) ?? 0} planned`)
  const used = creditsFromCalls(session.calls())
  out(`Credits implied by the calls made (stated prices only): about ${used.stated}; planned ${plan.creditsStated}. Not stated: ${used.notStated.join(', ') || 'none'}.`)
  out('Cost is estimated only: OpenSEO reports no usage or balance for this deployment.')
}

function report(r: RunOutcome, session: RunSession, config: RunConfig, maxCalls: number | null): number {
  out(`\nResult: ${r.status}   folder: ${r.runDir}`)
  r.warnings.slice(0, 30).forEach(w => out(`  note: ${w}`))
  if (r.status === 'complete') { printSections(r.data); r.issues.forEach(i => out(`  RENDER PROBLEM ${i}`)) }
  if (r.status === 'narrative-pending') out(`NARRATIVE REQUEST WRITTEN, waiting for an answer.\n  request:  ${r.requestPath}\n  response: ${r.responsePath}\n  Resume with: --resume ${r.runDir}`)
  if (r.status === 'invalid') r.issues.forEach(i => out(`  INVALID ${i}`))
  if (r.status === 'failed') out(`  FAILED ${r.reason}`)
  printCost(session, config, maxCalls)
  return r.status === 'complete' || r.status === 'narrative-pending' ? 0 : 1
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2))
  const runDir = args.resume ? path.resolve(args.resume) : path.resolve(args.out ?? path.join(RUNS, 'pending'))
  const config = readConfig(args.resume ? (args.config ?? path.join(runDir, 'config.json')) : (args.config ?? ''))
  if (!args.resume && !args.config) throw new Error('--config <file> is required')
  if (!args.live && !args.resume) { formatPlan(planRun(config, args.maxCalls ?? null)).forEach(out); out('\nDry run only: no call was made. Add --live --max-calls N to spend.'); return 0 }
  const date = new Date().toISOString().slice(0, 10)
  const dir = args.resume || args.out ? runDir : path.join(RUNS, runFolderName(config, date))
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config, null, 2))
  const stored = loadStored(dir)
  const live = args.live ? await liveTransport() : null
  const cap = args.maxCalls ?? Math.max(stored.filter(s => !s.record.local).length, 1)
  const session = new RunSession({ runDir: dir, transport: live?.transport ?? null, projectId: null, maxCalls: cap, stored })
  try {
    await selectProject(session)
    const result = await runReport(config, { session, runDir: dir, narrative: { mode: narrativeMode() }, onProgress: p => out(`[${p.stage}] ${p.state} ${p.detail}`.trim()) })
    return report(result, session, config, args.maxCalls ?? null)
  } finally { live?.close() }
}

main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
