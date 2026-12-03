import { z } from 'zod'
import { Finding } from '../types'
import type { Draft, Measured, Rule } from './types'
import { closedListings, differentBusinesses, duplicateProfiles, lookalikeDomainLinks } from './findingRules/names'
import { aiNotNaming, authorityWrongCity, cityMapPackMissing, gridRivalLeads, profileCategoryGap } from './findingRules/measured'
import { siteRules } from './findingRules/site'
import { profileSiteRules } from './findingRules/profileSite'
import { T } from './thresholds'

// Findings are derived by rules in a fixed order. Ids are 1..n in that order, so they depend only on
// the measured data. The order is also the tie-break of last resort for the "fix this today" pick:
// wrong data first (profiles and listings), then what people see (map, AI, grid), then the six site
// defects, then the profile against the site, then profile and link context.
const RULES: Rule[] = [
  duplicateProfiles, closedListings, differentBusinesses, lookalikeDomainLinks,
  cityMapPackMissing, aiNotNaming, gridRivalLeads,
  ...siteRules,
  ...profileSiteRules,
  profileCategoryGap, authorityWrongCity,
]

export function deriveFindings(m: Measured, focusId: string): Finding[] {
  const drafts: Draft[] = RULES.flatMap(rule => rule(m, focusId))
  return z.array(Finding).max(T.maxFindings).parse(drafts.slice(0, T.maxFindings).map((d, i) => ({ id: i + 1, ...d })))
}
