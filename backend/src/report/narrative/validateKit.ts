import { slotPattern } from './budget'
import type { ReportBody } from './corpus'
import type { NarrativeIssue } from './validate'
import { isOk } from '../types'
import type { Narrative } from '../types'

// Kit prompt rule 18. The kit gives sentence counts, not characters, so each
// cap is the longest of the accepted samples for that slot (the Newtown
// narrative, the Spec golden narrative and the template fallback) plus a
// quarter, rounded up to 10. The samples all pass, so the cap only cuts text
// longer than anything already accepted. Layout limits stay in budget.ts.
export const KIT_CAPS: Readonly<Record<string, number>> = {
  'cover.intro': 400,
  'summary.doorsText': 120,
  'summary.aiText': 160,
  'summary.fixTitle': 70,
  'summary.working': 325,
  'summary.notWorking': 310,
  'grids.captions[].text': 150,
  'otherNames.intro': 250,
  'otherNames.cards[].text': 210,
  'profiles.intro': 230,
  'profiles.yourProfiles': 300,
  'backlinks.authorityText': 180,
  'backlinks.lookalikeText': 160,
  'backlinks.whatYouHave': 240,
  'backlinks.whatsNext': 220,
  'aiCheck.intro': 200,
  'aiCheck.focusSummary': 280,
  'website.intro': 270,
  'website.defects.<key>.body': 260,
  'plan.intro': 170,
  'plan.steps[].detail': 290,
  'plan.protect': 200,
  'measurements.riskText': 130,
  'measurements.needsFromYou': 250,
  'nextStep.body': 340,
}

// Rule 18: a slot over its cap is cut, so say the length and the cap rather than a generic limit.
export function kitLengthIssues(found: Array<[string, string]>, already: NarrativeIssue[]): NarrativeIssue[] {
  const flagged = new Set(already.map(i => i.slot))
  return found.flatMap(([slot, t]) => {
    const max = KIT_CAPS[slotPattern(slot)]
    return max !== undefined && t.length > max && !flagged.has(slot)
      ? [{ slot, reason: `over the length cap for this slot: ${t.length} characters, the cap is ${max}; say less` }]
      : []
  })
}

// Rule 15: a grid with sparse points (under three results at the point) may carry a trend claim only with a word that says the evidence is weak.
const WEAK = /\b(sparse\w*|thin|once|single|one time|one sighting|few results|fewer results|limited results|in 1 of)\b/i
const TREND = /\b(always|consistently|never|every (?:point|search|time|one)|trend\w*|steadily|dominat\w*|keeps|at all)\b/i

export function weakEvidenceIssues(n: Narrative, r: ReportBody): NarrativeIssue[] {
  const grids = r.grids
  if (!isOk(grids)) return []
  return n.grids.captions.flatMap((cap, i) => {
    const grid = grids.grids.find(g => g.locationId === cap.locationId)
    if (!grid?.sparsePoints) return []
    const weak = WEAK.test(`${cap.text} ${n.grids.closing}`)
    return TREND.test(cap.text) && !weak
      ? [{ slot: `grids.captions[${i}].text`, reason: `grid ${grid.locationId} has ${grid.sparsePoints} sparse point(s), so a firm trend needs weak-evidence wording such as "sparse" or "thin"` }]
      : []
  })
}

// Rule 17: a text block that names links or directories never describes a surge; the data holds no change over time.
const LINKS = /\b(backlinks?|director(?:y|ies)|linking sites?|linking domains?|links? (?:to|from)|link to you|links you)\b/i
const SURGE = /\b(spik\w*|surg\w*|jump\w*|sudden\w*)\b/i

export function directorySurgeIssues(found: Array<[string, string]>): NarrativeIssue[] {
  return found.flatMap(([slot, t]) =>
    LINKS.test(t) && SURGE.test(t)
      ? [{ slot, reason: 'says a surge, spike or jump in links or directories; the data shows no change over time, so describe the links as they stand' }]
      : [])
}
