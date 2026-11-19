import fs from 'node:fs'
import path from 'node:path'
import { captureId } from '../pitch/concept/load'
import { loadTrialInput } from '../pitch/trial/inputs'
import { saveInputs } from '../services/pitchOneShot'

// Uploads one client's prepared inputs (merged facts and brand anchors) to the pitch bucket so the server job can run it.
// Run with the service's variables injected:   railway run npx tsx src/scripts/uploadPitchInputs.ts <host>
const ROOT = path.resolve(__dirname, '../../..')

async function main(): Promise<void> {
  const host = process.argv[2]
  if (!host) { console.log('usage: uploadPitchInputs.ts <host>'); process.exit(1) }
  const { facts } = loadTrialInput(host)
  const anchors: unknown = JSON.parse(fs.readFileSync(path.join(ROOT, 'research/pitch-pipeline/brand', `${captureId(host)}.anchors.json`), 'utf8'))
  await saveInputs(host, facts, anchors)
  console.log(`uploaded inputs/${host}/facts.json and anchors.json`)
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
