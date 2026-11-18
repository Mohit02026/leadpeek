import fs from 'node:fs'
import path from 'node:path'
import { HandoffPending } from '../ai/pitchJson'
import type { BrandAnchors } from '../pitch/brand/anchors'
import { makeConcept } from '../pitch/concept'
import { libraryInteractions } from '../pitch/designDirector'
import { loadTrialInput } from '../pitch/trial/inputs'

// Writes the concept brief for one ingested client: Facts (with highlights) + brand anchors in, one Opus call,
// code validation, one repair round. Output: research/pitch-pipeline/concept/<host>.concept.json.
//   npx ts-node --transpile-only src/scripts/runConcept.ts <goldenHost> <captureId>     e.g. numaspa.com numaspa-com
// Needs ANTHROPIC_API_KEY with PITCH_AI_MODE=live; set PITCH_MAX_USD.
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const [host, id] = process.argv.slice(2)
if (!host || !id) { out('usage: runConcept.ts <goldenHost> <captureId>'); process.exit(1) }

async function main(): Promise<void> {
  const root = path.resolve(__dirname, '../../../research/pitch-pipeline')
  const { facts } = loadTrialInput(host)
  const anchors = JSON.parse(fs.readFileSync(path.join(root, 'brand', `${id}.anchors.json`), 'utf8')) as BrandAnchors
  const r = await makeConcept(facts, anchors, libraryInteractions())
  fs.mkdirSync(path.join(root, 'concept'), { recursive: true })
  const file = path.join(root, 'concept', `${host}.concept.json`)
  fs.writeFileSync(file, JSON.stringify(r, null, 2))
  const c = r.concept
  out(`rounds ${r.rounds}, problems left: ${r.problems.length}`)
  for (const p of r.problems) out(`  problem: ${p}`)
  out(`impression: ${c.instantImpression}`)
  out(`concept: ${c.concept}`)
  out(`${c.quality} / ${c.energy} / ${c.tone.join(', ')}; ground ${c.ground}; accent ${c.accentUse}; ${c.typeCharacter} ${c.fontPair.join(' + ')}; wordmark ${c.wordmark}; hero ${c.heroArchetype}`)
  for (const s of c.sections) out(`  ${s.id} [${s.kind}] ${s.layoutFamily} photo=${s.photo ?? '-'} facts=${s.facts.join(',')}\n      ${s.purpose}`)
  out(`signature: ${c.signature.join(', ') || 'none'}`)
  for (const d of c.departures) out(`  departure ${d.anchor}: ${d.reason}`)
  out(`written ${file}`)
}

main().catch(e => {
  if (e instanceof HandoffPending) { out('an AI answer is pending (set PITCH_AI_MODE=live and ANTHROPIC_API_KEY)'); process.exit(2) }
  out(`failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`)
  process.exit(1)
})
