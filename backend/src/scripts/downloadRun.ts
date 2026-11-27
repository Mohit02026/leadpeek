import fs from 'node:fs'
import path from 'node:path'
import { getObject, listObjects } from '../lib/pitchStore'

// Copies one run from the pitch bucket to a local folder for inspection (read-only on the bucket).
//   railway run npx tsx backend/src/scripts/downloadRun.ts <runId> <host> <outDir>
async function main(): Promise<void> {
  const [id, host, out] = process.argv.slice(2)
  if (!id || !host || !out) { console.log('usage: downloadRun.ts <runId> <host> <outDir>'); process.exit(1) }
  fs.mkdirSync(out, { recursive: true })
  const keys = [...(await listObjects(`runs/${id}/`)), ...(await listObjects(`pages/${id}/`)), ...(await listObjects(`inputs/${host}/`))].map(o => o.key)
  for (const k of keys) {
    const b = await getObject(k)
    if (!b) continue
    const file = path.join(out, k.replace(/\//g, '__'))
    fs.writeFileSync(file, b)
    console.log(`${String(b.length).padStart(9)}  ${path.basename(file)}`)
  }
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
