import { z } from 'zod'
import { Cover, RunMeta, Summary } from './types/meta'
import { Grids, Standing } from './types/rankings'
import { Backlinks, OtherNames, Profiles, Volumes } from './types/presence'
import { AiCheck } from './types/ai'
import { Website } from './types/website'
import { Finding, Measurements, Plan } from './types/plan'
import { Narrative } from './types/narrative'
import { StaticContent } from './types/static'

// The single contract for the 13-page SEO report. Collectors fill the measured
// sections, code derives the tallies and findings, the narrative stage fills
// `narrative`, and one renderer draws every page from this object.
// Page map: 1 cover+meta, 2 summary, 3 standing, 4 grids, 5 otherNames,
// 6 profiles, 7 backlinks+volumes, 8 aiCheck, 9 website, 10 plan+findings,
// 11 measurements+staticContent, 12 staticContent.proof, 13 meta+narrative.nextStep.

export const ReportData = z.object({
  schemaVersion: z.literal(1),
  meta: RunMeta,
  cover: Cover,
  summary: Summary,
  standing: Standing,
  grids: Grids,
  otherNames: OtherNames,
  profiles: Profiles,
  backlinks: Backlinks,
  volumes: Volumes,
  aiCheck: AiCheck,
  website: Website,
  findings: z.array(Finding).max(40),
  plan: Plan,
  measurements: Measurements,
  narrative: Narrative,
  staticContent: StaticContent,
}).strict()
export type ReportData = z.infer<typeof ReportData>

export * from './types/common'
export * from './types/meta'
export * from './types/rankings'
export * from './types/presence'
export * from './types/ai'
export * from './types/website'
export * from './types/plan'
export * from './types/narrative'
export * from './types/static'
