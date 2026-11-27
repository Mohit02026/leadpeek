import fs from 'node:fs'
import path from 'node:path'
import { pickDirection, pickReferences, traitsOf } from '../pitch/oneShot/directions'
import { clientFrom, prompt3 } from '../pitch/oneShot/loop'
import { Facts } from '../pitch/types'

// Offline check (no model call): the direction and references each saved client gets for versions 0 to 3, and that the prompt no
// longer carries the old example list or the fixed six references.
//   npx tsx src/scripts/checkDirections.ts <runDir> [<runDir> ...]   (each holds facts.json and anchors.json)
function main(): void {
  const dirs = process.argv.slice(2)
  if (!dirs.length) { console.log('usage: checkDirections.ts <runDir> [...]'); process.exit(1) }
  let bad = 0
  for (const dir of dirs) {
    const facts = Facts.parse(JSON.parse(fs.readFileSync(path.join(dir, 'facts.json'), 'utf8')))
    const anchors = JSON.parse(fs.readFileSync(path.join(dir, 'anchors.json'), 'utf8')) as Record<string, unknown>
    const t = traitsOf(anchors)
    console.log(`\n${facts.business.name.value}  ground=${t.ground} type=${t.type} vivid=${t.vivid}`)
    for (let v = 0; v < 4; v++) {
      const seed = `${facts.business.domain}:${v}`
      console.log(`  version ${v + 1}: ${pickDirection(t, seed).name.padEnd(20)} refs: ${pickReferences(seed).map(r => String(r.name).split(' (')[0]).join(', ')}`)
    }
    const prompt = prompt3(clientFrom(facts, anchors), '# dna placeholder')
    const stale = /for example oversized type|signature moments/.test(prompt)
    const dirLine = /DIRECTION FOR THIS PAGE: /.test(prompt)
    console.log(`  prompt ${prompt.length} chars; old example list ${stale ? 'STILL PRESENT' : 'gone'}; direction line ${dirLine ? 'present' : 'MISSING'}`)
    if (stale || !dirLine) bad++
  }
  console.log(bad ? `\n${bad} problem(s)` : '\nok')
  if (bad) process.exit(1)
}
main()
