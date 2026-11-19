import fs from 'node:fs'
import path from 'node:path'
import { HandoffPending } from '../ai/pitchJson'
import type { BrandAnchors } from '../pitch/brand/anchors'
import { makeConcept } from '../pitch/concept'
import type { ConceptVariant } from '../pitch/concept'
import type { RivalPattern } from '../pitch/concept/competitors/pattern'
import { libraryInteractions } from '../pitch/designDirector'
import { pickLayoutReference } from '../pitch/concept/layoutRef'
import { loadTrialInput } from '../pitch/trial/inputs'

// Writes the concept brief for one ingested client: Facts (with highlights) + brand anchors in, one Opus call,
// code validation, one repair round. Output: research/pitch-pipeline/concept/<host>.concept.json.
//   npx ts-node --transpile-only src/scripts/runConcept.ts <goldenHost> <captureId>     e.g. numaspa.com numaspa-com
// PITCH_CONCEPT_VARIANT=base|skill|full picks the prompt (default base): skill adds the pitch skill's design knowledge,
// full also adds the measured local rivals (scripts/captureCompetitors.ts must have run).
// Needs ANTHROPIC_API_KEY with PITCH_AI_MODE=live; set PITCH_MAX_USD.
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const [host, id] = process.argv.slice(2)
if (!host || !id) { out('usage: runConcept.ts <goldenHost> <captureId>'); process.exit(1) }

async function main(): Promise<void> {
  const root = path.resolve(__dirname, '../../../research/pitch-pipeline')
  const { facts } = loadTrialInput(host)
  const anchors = JSON.parse(fs.readFileSync(path.join(root, 'brand', `${id}.anchors.json`), 'utf8')) as BrandAnchors
  const variant = (process.env.PITCH_CONCEPT_VARIANT ?? 'base') as ConceptVariant
  const rivalFile = path.join(root, 'competitors', `${host}.json`)
  const rivals = variant === 'full' && fs.existsSync(rivalFile) ? (JSON.parse(fs.readFileSync(rivalFile, 'utf8')) as { rivals: RivalPattern[] }).rivals : []
  if (variant === 'full' && rivals.length === 0) throw new Error(`variant full needs measured rivals in ${rivalFile}`)
  out(`variant ${variant}${rivals.length ? `, ${rivals.length} rivals` : ''}`)
  const layout = variant === 'designer' ? pickLayoutReference(facts.business.trade, anchors, !!facts.photos.hero) : undefined
  if (layout) out(`layout reference (layout only): ${layout.name}`)
  const r = await makeConcept(facts, anchors, libraryInteractions(), {}, { variant, rivals, ...(layout ? { layout } : {}) })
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
  if (c.designRead) out(`design read: ${c.designRead.visualLanguage}; ${c.designRead.mode}; recipe ${c.designRead.recipe ?? 'none'}; dials ${Object.entries(c.designRead.dials).map(([k, v]) => `${k} ${v.value}`).join(', ')}`)
  for (const m of c.layoutMoves ?? []) out(`  layout move: ${m}`)
  if (c.memorableMoment) out(`memorable (${c.memorableSection}): ${c.memorableMoment}`)
  if (c.genericVersion) out(`generic version avoided: ${c.genericVersion}`)
  for (const d of c.differsFrom ?? []) out(`  differs from ${d.competitor} in ${d.dimensions.join(' + ')}: ${d.how}`)
  out(`signature: ${c.signature.join(', ') || 'none'}`)
  for (const d of c.departures) out(`  departure ${d.anchor}: ${d.reason}`)
  out(`written ${file}`)
}

main().catch(e => {
  if (e instanceof HandoffPending) { out('an AI answer is pending (set PITCH_AI_MODE=live and ANTHROPIC_API_KEY)'); process.exit(2) }
  out(`failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}`)
  process.exit(1)
})
