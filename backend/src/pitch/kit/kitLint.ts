import { z } from 'zod'
import type { ParsedPage } from './page'
import { parsePage } from './page'
import { fontFamilies, fontSizeCount, tokensOnly } from './lintType'
import { phoneEdgeRule, sectionPadding, textEdge } from './lintLayout'
import { unstyledList } from './lintLists'
import { gradientScrim, textOverPhoto } from './lintPhoto'

// Card C1: the kit's fixed constraints, checked from a page's HTML and CSS.
// Each rule is exported on its own so the QA loop (C5) can report per rule.

export const LintFailure = z.object({ rule: z.string(), message: z.string(), selector: z.string().optional() }).strict()
export type LintFailure = z.infer<typeof LintFailure>

export type KitRule = (page: ParsedPage) => LintFailure[]

export { parsePage, fontSizeCount, fontFamilies, tokensOnly, sectionPadding, textEdge, gradientScrim, textOverPhoto, phoneEdgeRule, unstyledList }

export const KIT_RULES: Record<string, KitRule> = {
  'font-size-count': fontSizeCount,
  'font-families': fontFamilies,
  'text-edge': textEdge,
  'section-padding': sectionPadding,
  'tokens-only': tokensOnly,
  'phone-edge': phoneEdgeRule,
  'unstyled-list': unstyledList,
  'gradient-scrim': gradientScrim,
  'text-over-photo': textOverPhoto,
}

export function kitLint(html: string): LintFailure[] {
  const page = parsePage(z.string().parse(html))
  return Object.values(KIT_RULES).flatMap(rule => rule(page))
}
