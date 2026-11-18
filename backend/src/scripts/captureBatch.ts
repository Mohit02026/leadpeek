import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { candidatesOf } from '../pitch/autoRefs/candidates'
import type { Candidate, IndexRecord } from '../pitch/autoRefs/candidates'
import { loadReferences } from '../pitch/director/library'

// Human-paced batch capture of reference sites for the auto library.
//   npx ts-node --transpile-only src/scripts/captureBatch.ts [--per-sector 25] [--general 30] [--limit 40] [--dry] [--hand] [--sector wellness]
// One site at a time, one page load each (captureReference.ts), a random 8-15s gap between sites,
// resumable (a site with a .measure.json is skipped), stops after 3 bot walls in a row. A bot wall
// is never bypassed, no login, no retries. --dry only writes queue.json.

const LIB = path.resolve(__dirname, '../../../research/pitch-pipeline/reference-library')
const HAND = process.argv.includes('--hand')
const OUT = path.join(LIB, 'auto', HAND ? 'validate' : 'capture')
const arg = (n: string, d: number): number => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? Number(process.argv[i + 1]) : d }
const log = (s: string): void => { process.stdout.write(`${s}\n`); fs.appendFileSync(path.join(LIB, 'auto', 'batch.log'), `${new Date().toISOString()} ${s}\n`) }
const sleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))
const hostOf = (u: string): string => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return '' } }

// --hand re-captures the hand-written references, to check the code-derived teardowns against them.
function queue(): Candidate[] {
  if (HAND) return loadReferences().map(r => ({ id: r.id, url: r.url, host: hostOf(r.url), text: r.name, sector: 'hand', prior: 12 }))
  const records = JSON.parse(fs.readFileSync(path.join(LIB, 'index.json'), 'utf8')) as IndexRecord[]
  const skip = new Set(loadReferences().map(r => hostOf(r.url)))
  const all = candidatesOf(records, { perSector: arg('per-sector', 25), general: arg('general', 30), skipHosts: skip })
  const only = process.argv.includes('--sector') ? process.argv[process.argv.indexOf('--sector') + 1] : null
  return only ? all.filter(x => x.sector === only) : all
}

// queue.json accumulates across runs (keyed by id), so buildAutoLibrary sees every captured site.
function saveQueue(q: Candidate[]): void {
  const file = path.join(LIB, 'auto', 'queue.json')
  const old = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Candidate[]) : []
  const merged = new Map(old.map(c => [c.id, c]))
  for (const c of q) merged.set(c.id, c)
  fs.writeFileSync(file, JSON.stringify([...merged.values()], null, 1))
}

async function main(): Promise<void> {
  fs.mkdirSync(OUT, { recursive: true })
  const q = queue()
  if (!HAND) saveQueue(q)
  log(`queue: ${q.length} sites`)
  if (process.argv.includes('--dry')) return
  const tsNode = require.resolve('ts-node/dist/bin.js')
  const script = path.join(__dirname, 'captureReference.ts')
  let done = 0, walls = 0
  for (const c of q) {
    if (done >= arg('limit', 40)) break
    if (fs.existsSync(path.join(OUT, `${c.id}.measure.json`))) continue
    const r = spawnSync(process.execPath, [tsNode, '--transpile-only', script, c.id, c.url, OUT], { encoding: 'utf8', timeout: 150_000 })
    done++
    walls = r.status === 3 ? walls + 1 : 0
    log(`${r.status === 0 ? 'ok     ' : r.status === 3 ? 'BLOCKED' : 'failed '} ${c.id} ${c.url}`)
    if (walls >= 3) { log('three bot walls in a row, stopping'); break }
    await sleep(8000 + Math.random() * 7000)
  }
  log(`batch finished, ${done} attempted`)
}

void main()
