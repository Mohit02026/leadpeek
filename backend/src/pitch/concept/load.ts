import fs from 'node:fs'
import path from 'node:path'
import { Measure } from '../autoRefs/measureTypes'
import type { BrandAnchors } from '../brand/anchors'
import type { Facts, DesignBrief, LedgerRowSchema, Teardown } from '../types'
import type { z } from 'zod'
import { brandId, brandTeardown } from './brandTeardown'
import { ConceptBrief } from './schema'
import { conceptToBrief } from './toBrief'
import type { InteractionSpec } from './toBrief'

// Reads what the concept route needs from research/pitch-pipeline (brand capture, anchors, saved concept brief)
// and returns the DesignBrief and the brand teardown the builder consumes.

const ROOT = path.resolve(__dirname, '../../../../research/pitch-pipeline')
export const captureId = (host: string): string => host.replace(/^www\./, '').replace(/\./g, '-')
const read = (p: string): unknown => JSON.parse(fs.readFileSync(p, 'utf8'))

export interface ConceptRoute { brief: DesignBrief; teardown: Teardown; concept: ConceptBrief; anchors: BrandAnchors }

export function loadConceptRoute(host: string, facts: Facts, ledger: Array<z.infer<typeof LedgerRowSchema>>, interactions: InteractionSpec[], opts: { lockedType?: boolean } = {}): ConceptRoute {
  const id = captureId(host)
  const anchors = read(path.join(ROOT, 'brand', `${id}.anchors.json`)) as BrandAnchors
  const concept = ConceptBrief.parse((read(path.join(ROOT, 'concept', `${host}.concept.json`)) as { concept: unknown }).concept)
  const mFile = path.join(ROOT, 'brand', `${id}.measure.json`)
  const measure = fs.existsSync(mFile) ? Measure.parse(read(mFile)) : null
  const teardown = brandTeardown(measure, anchors, concept, {
    host, name: facts.business.name.value, url: facts.business.url, text: '', screenshot: `research/pitch-pipeline/brand/${id}.png`, at: new Date().toISOString().slice(0, 10),
  })
  const brief = conceptToBrief({ concept, facts, anchors, brandId: brandId(host), ledger, interactions, ...(opts.lockedType ? { lockedType: true } : {}) })
  return { brief, teardown, concept, anchors }
}
