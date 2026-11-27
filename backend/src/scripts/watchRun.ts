import { getObject } from '../lib/pitchStore'

// Follows one run record in the pitch bucket and prints each change until it is done or failed (read-only).
//   railway run npx tsx backend/src/scripts/watchRun.ts <runId> [maxMinutes]
interface Rec { host: string; status: string; step?: string; steps?: Array<{ key: string; startedAt: string; endedAt?: string; detail?: string }>; error?: string; modelUsd?: number; apifyUsd?: number; defectsFinal?: string[]; seoFailures?: number; version?: number }

async function main(): Promise<void> {
  const id = process.argv[2]
  const until = Date.now() + (Number(process.argv[3]) || 20) * 60_000
  if (!id) { console.log('usage: watchRun.ts <runId> [maxMinutes]'); process.exit(1) }
  let last = ''
  while (Date.now() < until) {
    const b = (await getObject(`runs/${id}/run.json`)) ?? (await getObject(`pages/${id}/run.json`))
    if (b) {
      const r = JSON.parse(b.toString('utf8')) as Rec
      const line = `${r.status} step=${r.step ?? '-'} ${(r.steps ?? []).map(s => `${s.key}${s.endedAt ? `(${Math.round((Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 1000)}s)` : '(running)'}`).join(' ')}`
      if (line !== last) { console.log(new Date().toISOString().slice(11, 19), line); last = line }
      for (const s of r.steps ?? []) if (s.detail && !last.includes(s.detail)) { /* details printed once at the end */ }
      if (r.status === 'done' || r.status === 'failed') {
        for (const s of r.steps ?? []) console.log(`  ${s.key}: ${s.detail ?? ''}`)
        console.log(`RESULT ${r.status} host=${r.host} version=${r.version ?? '-'} model=$${r.modelUsd ?? 0} apify=$${r.apifyUsd ?? 0} seoFailures=${r.seoFailures ?? '-'} defects=${JSON.stringify(r.defectsFinal ?? [])} ${r.error ? `error=${r.error}` : ''}`)
        return
      }
    }
    await new Promise(res => setTimeout(res, 10_000))
  }
  console.log('stopped watching: time limit')
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
