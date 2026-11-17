// What "usable" means for a generated page, taken from the pitch-page-designer
// skill (modern-bar, anti-ai-qa, reference-teardown). Each criterion says who
// checks it. A page is only "usable" when every `must` criterion passes AND a
// person has signed off the look: scripts and AI reviewers cannot judge taste.

import { TIER_LIMITS } from '../lib/pitchEval'

export type Checker = 'auto' | 'render' | 'reviewer' | 'human'

// The client facts the 'content-depth' criterion can look for. A page can only
// show a fact it was given: Conway Electric has services, phone and hours but no
// rating, reviews or usable address, so 3 of 3 is a full score for it.
// evalStatic(html, available) takes the keys the page was GIVEN (the QA loop
// derives them from Facts in pitch/qa/context.ts). Omitted, the original rule
// applies unchanged: at least 5 of all 6. With a list, the page must show
// min(5, available.length) of those; an empty list passes. With a list, service
// and address detection also accept hand-written markup (a headed services
// section of 3+ items, "Street, City, ST 12345") instead of only tokens and
// class="row" lists, because finished pages are not built on the template.
export const FACT_KEYS = ['services', 'rating', 'reviews', 'address', 'phone', 'hours'] as const
export type FactKey = (typeof FACT_KEYS)[number]

export interface Criterion {
  id: string
  title: string
  checker: Checker
  must: boolean
  source: string
}

export const RUBRIC: Criterion[] = [
  // Richness: a page with little on it cannot read as a studio page
  // Tier-aware (evalStatic opts.tier); the numbers come from TIER_LIMITS in lib/pitchEval.ts.
  { id: 'sections', title: `At least ${TIER_LIMITS.A.sections} distinct content sections (tier B: ${TIER_LIMITS.B.sections}, tier C: ${TIER_LIMITS.C.sections})`, checker: 'auto', must: true, source: 'modern-bar: section rhythm' },
  { id: 'copy', title: `At least ${TIER_LIMITS.A.words} words of real copy outside the tokens (tier B: ${TIER_LIMITS.B.words}, tier C: ${TIER_LIMITS.C.words})`, checker: 'auto', must: true, source: 'modern-bar: busy vs empty' },
  { id: 'media', title: 'The hero carries media (image, video or art-directed SVG), not type alone', checker: 'auto', must: true, source: 'modern-bar: media-led heroes' },
  // Tier A/B briefs assign one library interaction (the assembler injects its script and CSS).
  // Tier C needs none (evalStatic opts.tier).
  { id: 'interaction', title: 'At least one signature interaction written in script, plus CSS motion (tier C: not required)', checker: 'auto', must: true, source: 'modern-bar: purposeful motion' },
  { id: 'content-depth', title: 'Uses the client facts it has (services, rating, reviews, address)', checker: 'auto', must: true, source: 'seo-gap-ledger: real content' },
  // Craft
  { id: 'type-scale', title: 'Hero type at least 5x body size', checker: 'auto', must: true, source: 'anti-ai-qa: weak hierarchy' },
  { id: 'type-families', title: 'At most 2 font families', checker: 'auto', must: true, source: 'anti-ai-qa: craft bugs' },
  { id: 'palette', title: 'At most 12 distinct colours defined', checker: 'auto', must: false, source: 'anti-ai-qa: colours outside the system' },
  // AI tells
  { id: 'tell-centered', title: 'No centred hero with two buttons', checker: 'auto', must: true, source: 'anti-ai-qa: layout tells' },
  { id: 'tell-cards', title: 'No row of identical three-up cards', checker: 'auto', must: true, source: 'anti-ai-qa: cardification' },
  { id: 'tell-chrome', title: 'No eyebrow-caps, 01/02/03 markers, arrows on links or emoji icons', checker: 'auto', must: true, source: 'anti-ai-qa: template chrome' },
  { id: 'tell-gradient', title: 'No more than two gradients and no glow/aurora backgrounds', checker: 'auto', must: true, source: 'anti-ai-qa: visual tells' },
  { id: 'tell-skeleton', title: 'Sections do not follow the generic skeleton', checker: 'auto', must: true, source: 'anti-ai-qa part C' },
  // Rendered checks
  { id: 'overflow', title: 'No horizontal scroll at any width from 320px to 1920px', checker: 'render', must: true, source: 'anti-ai-qa part A' },
  { id: 'tap', title: 'Tap targets at least 44px', checker: 'render', must: true, source: 'anti-ai-qa part A' },
  { id: 'contrast', title: 'Text contrast at least 4.5:1 (measured)', checker: 'render', must: true, source: 'anti-ai-qa part A' },
  { id: 'fold', title: 'The H1 is visible above the fold on desktop and phone', checker: 'render', must: true, source: 'modern-bar: three-second test' },
  // People
  { id: 'reference', title: 'Built from a reference the user approved, with a teardown and section map', checker: 'human', must: true, source: 'SKILL: the one rule that matters most' },
  { id: 'look', title: 'Visual sign-off on the rendered page', checker: 'human', must: true, source: 'SKILL: the user judges the look' },
]
