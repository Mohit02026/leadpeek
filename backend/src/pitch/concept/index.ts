import { json } from '../../ai/pitchJson'
import type { JsonOptions } from '../../ai/pitchJson'
import type { BrandAnchors } from '../brand/anchors'
import type { Facts } from '../types'
import { CONCEPT_SYSTEM, buildConceptUser } from './prompt'
import { ConceptBrief } from './schema'
import { validateConcept } from './validate'

// Step C: one Opus call writes the concept brief; code validates it; one repair round feeds the problems back.
// A brief that still fails is returned with its problems so the caller can stop, never silently shipped.

export interface InteractionMenu { id: string; suits: string[]; description: string }
export interface ConceptResult { concept: ConceptBrief; problems: string[]; rounds: number }

export async function makeConcept(facts: Facts, anchors: BrandAnchors, interactions: InteractionMenu[], opts: JsonOptions = {}): Promise<ConceptResult> {
  const ctx = { facts, anchors, interactions: interactions.map(i => i.id) }
  const user = buildConceptUser(facts, anchors, interactions)
  let concept = await json('concept', CONCEPT_SYSTEM, user, ConceptBrief, [], opts)
  let problems = validateConcept(concept, ctx)
  if (!problems.length) return { concept, problems, rounds: 1 }
  const again = `${user}\n\n<previous_attempt>\n${JSON.stringify(concept)}\n</previous_attempt>\n\n<problems>\nThe code rejected the previous attempt for these reasons. Return a corrected full JSON object that fixes every one and keeps what was fine:\n${problems.map(p => `- ${p}`).join('\n')}\n</problems>`
  concept = await json('concept', CONCEPT_SYSTEM, again, ConceptBrief, [], opts)
  problems = validateConcept(concept, ctx)
  return { concept, problems, rounds: 2 }
}

export { ConceptBrief } from './schema'
export { validateConcept } from './validate'
export type { ConceptContext } from './validate'
