import fs from 'node:fs'
import path from 'node:path'
import { ReportData } from '../report/types'
import { validateNarrative } from '../report/narrative/validate'
import type { ReportBody } from '../report/narrative/corpus'
import { readCalls } from '../report/run/runStore'
import type { CallRecord } from '../report/run/runStore'

// Usage: npx ts-node --transpile-only src/scripts/checkTrace.ts <runDir>
// Card R3.3 c. Every measured datum carries a source {tool, query, at}. This checks that
// each one matches a saved call in calls.json: same tool, the query text found in the
// call's arguments, and a time not earlier than the call's start. It also recomputes
// the narrative validator over data.json (0 issues means every number and name in the
// text is in the data) and compares with the result the run saved.
// Exit 1 on an unmatched source or a narrative issue.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
interface Src { path: string; tool: string; query: string | null; at: string }

export function collectSources(node: unknown, at = 'data', found: Src[] = []): Src[] {
  if (Array.isArray(node)) node.forEach((v, i) => collectSources(v, `${at}[${i}]`, found))
  else if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>
    const s = o.source as Record<string, unknown> | null | undefined
    if (s && typeof s.tool === 'string' && typeof s.at === 'string') found.push({ path: at, tool: s.tool, query: typeof s.query === 'string' ? s.query : null, at: s.at })
    for (const [k, v] of Object.entries(o)) if (k !== 'source') collectSources(v, `${at}.${k}`, found)
  }
  return found
}

const argText = (c: CallRecord): string => JSON.stringify(c.args).toLowerCase()
const unescape = (s: string): string => s.replace(/\\"/g, '"')

export function matches(s: Src, calls: CallRecord[]): CallRecord | undefined {
  const at = Date.parse(s.at.length === 10 ? `${s.at}T23:59:59Z` : s.at)
  return calls.find(c => {
    if (c.tool !== s.tool || !c.ok) return false
    if (s.query && !unescape(argText(c)).includes(s.query.toLowerCase())) return false
    return at >= Date.parse(c.startedAt) - 2000
  })
}

function narrativeRecheck(dataDir: string, data: ReportData): { issues: number; saved: number | null } {
  const { narrative, ...body } = data
  const issues = validateNarrative(body as ReportBody, narrative).length
  const file = path.join(dataDir, 'narrative-validation.json')
  const saved = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as { issues: unknown[] }).issues.length : null
  return { issues, saved }
}

export function checkTrace(runDir: string, dataDir = runDir): number {
  const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'data.json'), 'utf8')) as unknown
  const data = ReportData.parse(raw)
  const calls = readCalls(runDir)
  const sources = collectSources(data)
  const missing = sources.filter(s => !matches(s, calls))
  const files = calls.filter(c => c.ok).filter(c => !fs.existsSync(path.join(runDir, c.file)))
  const byTool = new Map<string, number>()
  for (const s of sources) byTool.set(s.tool, (byTool.get(s.tool) ?? 0) + 1)
  out(`sources in data.json: ${sources.length} (${[...byTool].map(([t, n]) => `${t} ${n}`).join(', ')})`)
  out(`calls in calls.json: ${calls.length} (${calls.filter(c => c.local).length} local), raw files missing: ${files.length}`)
  out(`sources matched to a saved call: ${sources.length - missing.length} of ${sources.length}`)
  for (const m of missing.slice(0, 20)) out(`  UNMATCHED ${m.path}: ${m.tool} / ${m.query ?? '(no query)'} / ${m.at}`)
  const n = narrativeRecheck(dataDir, data)
  out(`narrative validator: ${n.issues} issues now${n.saved === null ? ' (no saved result)' : `, ${n.saved} in the run's saved result`}`)
  const bad = missing.length + files.length + n.issues
  out(bad ? `FAIL ${bad} problem(s)` : 'PASS every source traces to a saved call and the narrative has 0 validator issues')
  return bad ? 1 : 0
}

if (require.main === module) {
  const dir = process.argv[2]
  if (!dir) { out('usage: checkTrace.ts <runDir> [dataDir]'); process.exit(2) }
  process.exit(checkTrace(path.resolve(dir), process.argv[3] ? path.resolve(process.argv[3]) : undefined))
}
