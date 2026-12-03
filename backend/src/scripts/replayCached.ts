import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { validateData } from '../report/run/assemble'
import { freshable } from '../report/run/callCache'
import { parseRunConfig } from '../report/run/config'
import { selectProject } from '../report/run/project'
import { runReport } from '../report/run/runReport'
import { RunSession } from '../report/run/session'
import { openSeoSession, resilientOpen } from '../services/openseo'
import type { OpenSeoResult } from '../services/openseo'
import { pgCallCache } from '../services/callCacheStore'
import { drawReport } from '../report/render/layoutPdf'

// Replays a report from the stored call cache only: no OpenSEO call, no Apify run. A call that is not stored fails and is listed,
// so the output shows exactly which calls the current code would still have to buy.
//   DATABASE_URL=<local db with the cache> ts-node --transpile-only src/scripts/replayCached.ts <config.json> <outDir>
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

async function main(): Promise<void> {
  const [configFile, dir] = process.argv.slice(2)
  if (!configFile || !dir) throw new Error('usage: replayCached.ts <config.json> <outDir>')
  process.env.WEBSITE_FETCH = 'apify'
  process.env.APIFY_API_TOKEN = 'offline-dummy'
  process.env.APIFY_API_TOKEN1 = 'offline-dummy'
  const config = parseRunConfig(JSON.parse(fs.readFileSync(configFile, 'utf8')) as unknown)
  fs.mkdirSync(dir, { recursive: true })
  const cache = freshable(pgCallCache(), { on: false })
  const missing: string[] = []
  // LIVE_MAX=N buys the missing calls too, at most N; the answers are stored in the cache as in a normal run.
  const LIVE_MAX = Number(process.env.LIVE_MAX ?? 0)
  const FREE = new Set(['list_projects', 'list_site_audits', 'get_audit_status', 'get_audit_pages', 'get_audit_issues', 'search_serp_locations'])
  const conn = await resilientOpen(openSeoSession)
  const transport = async (tool: string, args: Record<string, unknown>): Promise<OpenSeoResult> => {
    if (FREE.has(tool) || LIVE_MAX > 0) return conn.call(tool, args)
    missing.push(`${tool} ${JSON.stringify(args).slice(0, 200)}`); throw new Error('not stored (cache-only replay)') }
  const session = new RunSession({ runDir: dir, transport, projectId: null, maxCalls: LIVE_MAX > 0 ? LIVE_MAX : 200, stored: [], cache })
  await selectProject(session)
  const r = await runReport(config, { session, runDir: dir, skipRender: true, narrative: { mode: 'handoff' }, apifyCache: cache, onProgress: p => out(`[${p.stage}] ${p.state} ${p.detail}`.trim()) })
  out(`\nstatus: ${r.status}`)
  let data = r.status === 'complete' ? r.data : null
  if (r.status === 'narrative-pending') {
    const partial = JSON.parse(fs.readFileSync(path.join(dir, 'data.partial.json'), 'utf8')) as { data: ReportBody }
    const checked = validateData({ ...partial.data, narrative: fallbackNarrative(partial.data) })
    data = checked.ok ? checked.data : null
    if (!checked.ok) out(`template narrative invalid: ${JSON.stringify(checked).slice(0, 400)}`)
  }
  if (data) {
    const made = await drawReport(data)
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(made.data, null, 2))
    if (made.pdf) fs.writeFileSync(path.join(dir, 'report.pdf'), made.pdf)
    out(`findings: ${made.data.findings.map(f => f.kind).join(', ')}`)
  }
  out(`\nnot stored (${missing.length}):`)
  missing.forEach(m => out(`  ${m}`))
  conn.close()
  process.exit(0)
}
main().catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
