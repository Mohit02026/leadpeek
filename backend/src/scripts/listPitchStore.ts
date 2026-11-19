import { listObjects } from '../lib/pitchStore'
import { getObject } from '../lib/pitchStore'

// Read-only look at the pitch bucket: keys and times under a prefix, plus the status line of each run record.
//   railway run npx tsx backend/src/scripts/listPitchStore.ts [prefix]
async function main(): Promise<void> {
  const prefix = process.argv[2] ?? ''
  const all = await listObjects(prefix)
  console.log(`${all.length} objects under "${prefix}"`)
  for (const o of all.slice(0, 60)) console.log(`${o.modified.toISOString()}  ${String(o.size).padStart(8)}  ${o.key}`)
  for (const o of all.filter(x => x.key.endsWith('run.json'))) {
    const r = JSON.parse((await getObject(o.key))!.toString('utf8')) as { host: string; status: string; error?: string; step?: string; modelUsd?: number }
    console.log(`${o.key}: ${r.host} ${r.status} step=${r.step ?? '-'} model=$${r.modelUsd ?? 0} ${r.error ?? ''}`)
  }
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
