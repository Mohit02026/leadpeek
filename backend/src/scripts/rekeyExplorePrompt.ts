import 'dotenv/config'
import { Pool } from 'pg'
import { callKey } from '../report/run/runStore'

// One-time copy: every saved explore_prompt answer is stored again under the label callKey now builds (no highlightBrand).
// The originals stay. When two rows collapse to one label the newest is kept. Dry run unless --apply is passed.
//   DATABASE_URL=<db> ts-node --transpile-only src/scripts/rekeyExplorePrompt.ts [--apply]
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

interface Row { key: string; response: unknown; bytes: number | null; created_at: Date }

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply')
  const pool = new Pool({ connectionString: process.env.DATABASE_URL })
  const rows = (await pool.query<Row>("SELECT key, response, bytes, created_at FROM seo_call_cache WHERE tool = 'explore_prompt' ORDER BY created_at DESC")).rows
  const seen = new Set<string>()
  let copied = 0, same = 0, existed = 0, collapsed = 0
  for (const r of rows) {
    const args = JSON.parse(r.key.slice('explore_prompt|'.length)) as Record<string, unknown>
    const next = callKey('explore_prompt', args)
    if (next === r.key) { same++; continue }
    if (seen.has(next)) { collapsed++; continue }
    seen.add(next)
    if (!apply) { copied++; continue }
    const done = await pool.query("INSERT INTO seo_call_cache (key, tool, response, bytes, created_at) VALUES ($1, 'explore_prompt', $2::jsonb, $3, $4) ON CONFLICT (key) DO NOTHING", [next, JSON.stringify(r.response), r.bytes, r.created_at])
    if (done.rowCount === 1) copied++; else existed++
  }
  out(`${apply ? 'applied' : 'dry run'}: ${rows.length} rows, ${copied} ${apply ? 'copied' : 'to copy'}, ${same} already new, ${existed} already present, ${collapsed} older duplicates skipped`)
  if (apply) {
    const miss = rows.filter(r => !seen.has(callKey('explore_prompt', JSON.parse(r.key.slice('explore_prompt|'.length)) as Record<string, unknown>)) && callKey('explore_prompt', JSON.parse(r.key.slice('explore_prompt|'.length)) as Record<string, unknown>) !== r.key)
    out(`unmatched after apply: ${miss.length}`)
  }
  await pool.end()
}

main().catch(e => { out(`failed: ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
