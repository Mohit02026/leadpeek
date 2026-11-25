import fs from 'node:fs'
import path from 'node:path'
import { clientFrom } from '../pitch/oneShot/loop'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { Facts } from '../pitch/types'
import { measurePage } from './loopMeasure'

// Measures a saved page against a saved test run's facts and anchors. No model call.
//   npx tsx src/scripts/measureSaved.ts <runDir> <page.html>
async function main(): Promise<void> {
  const [dir, page] = process.argv.slice(2)
  if (!dir || !page) { console.log('usage: measureSaved.ts <runDir> <page.html>'); process.exit(1) }
  const facts = Facts.parse(JSON.parse(fs.readFileSync(path.join(dir, 'facts.json'), 'utf8')))
  const anchors = JSON.parse(fs.readFileSync(path.join(dir, 'anchors.json'), 'utf8')) as Record<string, unknown>
  const r = new LocalRenderer()
  try {
    const m = await measurePage(fs.readFileSync(page, 'utf8'), facts, r, path.join(dir, 'work-measure'), clientFrom(facts, anchors).ctx)
    console.log(m.defects.length ? m.defects.map(d => `- [${d.code}] ${d.where}: ${d.detail}`).join('\n') : '(no defects measured)')
    console.log(`seo failures ${m.seoFailures}`)
  } finally { r.close() }
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
