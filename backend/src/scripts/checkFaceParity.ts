import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { faceCover } from '../pitch/qa/faceCover'

// Parity of the Node face detector against the Python reference on saved screenshot pairs.
//   npx tsx src/scripts/checkFaceParity.ts   (needs tools/face/.venv, local only)
const ROOT = path.resolve(__dirname, '../../..')
const DIR = path.join(ROOT, 'tools/face/work')
const PY = path.join(ROOT, 'tools/face/.venv/Scripts/python.exe')
const SCRIPT = path.join(ROOT, 'tools/face/faceCover.py')
type Any = Record<string, any>

async function main(): Promise<void> {
  const pairs = fs.readdirSync(DIR).filter(f => f.endsWith('-normal.png')).map(f => f.replace('-normal.png', ''))
  let bad = 0
  for (const p of pairs) {
    const a = path.join(DIR, `${p}-normal.png`), b = path.join(DIR, `${p}-imgonly.png`)
    const py = JSON.parse(execFileSync(PY, [SCRIPT, a, b], { encoding: 'utf8' })) as Any
    const nd = (await faceCover(fs.readFileSync(a), fs.readFileSync(b))) as Any
    const d = (k: string): number => Math.abs((nd[k] ?? 0) - (py[k] ?? 0))
    const faceCount = `${nd.faces?.length}/${py.faces?.length}`
    const ok = faceCount.split('/')[0] === faceCount.split('/')[1] && d('photoFrac') < 0.002 && d('coverOfPhoto') < 0.002 && d('salCovered') < 0.02 && d('maxFaceCoveredPadded') < 0.03
    if (!ok) bad++
    console.log(`${ok ? 'ok ' : 'DIFF'} ${p.padEnd(18)} faces ${faceCount} photoFrac ${nd.photoFrac}/${py.photoFrac} cover ${nd.coverOfPhoto}/${py.coverOfPhoto} sal ${nd.salCovered}/${py.salCovered} maxFacePad ${nd.maxFaceCoveredPadded}/${py.maxFaceCoveredPadded}`)
  }
  console.log(`${pairs.length - bad}/${pairs.length} pairs match (node/python)`)
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
