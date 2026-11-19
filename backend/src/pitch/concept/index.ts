import { json } from '../../ai/pitchJson'
import type { JsonOptions } from '../../ai/pitchJson'
import type { BrandAnchors } from '../brand/anchors'
import type { Facts, Teardown } from '../types'
import { sectorOfTrade } from '../autoRefs/trades'
import type { RivalPattern } from './competitors/pattern'
import { buildConceptUser, conceptSystem } from './prompt'
import type { ConceptVariant } from './prompt'
import { ConceptBrief } from './schema'
import { validateConcept } from './validate'

// Step C: one Opus call writes the concept brief; code validates it; one repair round feeds the problems back.
// A brief that still fails is returned with its problems so the caller can stop, never silently shipped.

export interface InteractionMenu { id: string; suits: string[]; description: string }
export interface ConceptResult { concept: ConceptBrief; problems: string[]; rounds: number }

export interface ConceptOptions { variant?: ConceptVariant; rivals?: RivalPattern[]; layout?: Teardown }

export async function makeConcept(facts: Facts, anchors: BrandAnchors, interactions: InteractionMenu[], opts: JsonOptions = {}, more: ConceptOptions = {}): Promise<ConceptResult> {
  const variant = more.variant ?? 'base'
  const rivals = more.rivals ?? []
  const CONCEPT_SYSTEM = conceptSystem(variant)
  const ctx = { facts, anchors, interactions: interactions.map(i => i.id), design: { variant, sector: sectorOfTrade(facts.business.trade), rivals } }
  const user = buildConceptUser(facts, anchors, interactions, { variant, rivals, ...(more.layout ? { layout: more.layout } : {}) })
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
export type { ConceptVariant } from './prompt'
