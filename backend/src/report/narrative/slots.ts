import { toJsonSchema } from '../../ai/pitchJsonSchema'
import { DEFECT_KEYS, Narrative, isOk } from '../types'
import { slotLimits } from './budget'
import type { ReportBody } from './corpus'

// The slot list the prompt shows and the validator checks against. Lengths come
// from the Narrative schema itself, so a change there reaches the prompt.

export interface ExpectedKeys {
  captions: string[]
  cards: string[]
  verdicts: Array<{ questionId: string; assistant: string }>
  steps: string[]
}

// The renderer pairs list items by these keys, in this order. An unavailable section expects no items.
export function expectedKeys(r: ReportBody): ExpectedKeys {
  return {
    captions: isOk(r.grids) ? r.grids.grids.map(g => g.locationId) : [],
    cards: isOk(r.otherNames) ? r.otherNames.items.map(i => i.id) : [],
    verdicts: isOk(r.aiCheck) ? r.aiCheck.answers.map(a => ({ questionId: a.questionId, assistant: a.assistant })) : [],
    steps: r.plan.steps.map(s => s.key),
  }
}

const PURPOSE: Readonly<Record<string, string>> = {
  'cover.headline': 'cover line 1: the biggest true number, short',
  'cover.accent': 'cover line 2, set in the accent colour: the one finding that matters most',
  'cover.intro': 'what we did, in one breath, then what the reader gets',
  'summary.headline': 'one line that holds the good and the bad',
  'summary.doorsText': 'stat card 1: how the client ranks searching from their own doors',
  'summary.cityText': 'stat card 2: city map packs, with the share of searches the focus city holds',
  'summary.aiText': 'stat card 3: what the AI assistants answered for the focus city',
  'summary.fixTitle': 'title of the "fix this today" finding (the finding in <fix_today>)',
  'summary.fixBody': 'what we found, why it matters, what to do, with the ownership hedge if another listing is named',
  'summary.working': 'what already works, from the data',
  'summary.notWorking': 'what does not, from the data',
  'standing.headline': 'page 3 headline',
  'standing.callout': 'page 3 callout: where the city searches are and where the client is missing',
  'grids.headline': 'page 4 headline: the search and the number of points around each door',
  'grids.captions[].text': 'one caption per grid, in <expected> order: top 3 count, spacing, who wins most points',
  'grids.closing': 'page 4 closing paragraph',
  'otherNames.headline': 'page 5 headline',
  'otherNames.intro': 'why one consistent name, address and phone matters, and how many other names we found',
  'otherNames.cards[].text': 'one card per other name, in <expected> order, from that item\'s fields only',
  'otherNames.whyHeadline': 'a question a customer would type, using the brand search from the data',
  'otherNames.whyBody': 'what Google and AI see when names disagree, with the ownership hedge',
  'profiles.headline': 'page 6 headline',
  'profiles.intro': 'how the map ranks, and which profile has the most one-star reviews',
  'profiles.yourProfiles': 'claimed, categories and phones per profile',
  'profiles.whatWeWouldDo': 'profile work we would do, no promises',
  'backlinks.headline': 'page 7 headline',
  'backlinks.authorityText': 'referring sites, total links and the authority score',
  'backlinks.lookalikeText': 'links from the lookalike domain as a count, with the year first seen when the data has it (e.g. "has 3 links to your site, first seen in 2026"), with the ownership hedge; or that none were found',
  'backlinks.whatYouHave': 'directories that already link, from the data',
  'backlinks.whatsNext': 'where new links should point, with no bought links',
  'aiCheck.headline': 'page 8 headline: how many answers name the client',
  'aiCheck.intro': 'which assistants and which questions',
  'aiCheck.verdicts[].text': 'one verdict per answer, in <expected> order: named, position, picked instead, source',
  'aiCheck.focusSummary': 'what the focus-city answers said and cited',
  'aiCheck.whyTitle': 'short title for what the pattern shows',
  'aiCheck.whyBody': 'why one city worked or did not, from the cited sources',
  'website.headline': 'page 9 headline',
  'website.intro': 'pages fetched, how many checks, what is good',
  'website.defects.<key>.eyebrow': 'where the check looked, 2 to 5 words',
  'website.defects.<key>.title': 'the finding named in a short phrase (for a clear check: that it is fine)',
  'website.defects.<key>.body': 'what we checked and found, with the numbers and paths; for status clear or unchecked say so plainly',
  'plan.headline': 'page 10 headline',
  'plan.intro': 'why the order matters',
  'plan.steps[].title': 'one step title per <plan> step, same order',
  'plan.steps[].detail': 'what we do in that step, about its cited findings only',
  'plan.protect': 'what we leave alone because it already works',
  'measurements.riskTitle': 'tile title about risk to the client',
  'measurements.riskText': 'what we will not do',
  'measurements.needsFromYou': 'access and history we need from the client',
  'profileChecks.siteMismatch.headline': 'page 9 row: the profile address or phone differs from the homepage (short)',
  'profileChecks.siteMismatch.body': 'the profile value and the homepage value, from the data, no conclusion about who is right',
  'profileChecks.siteMismatch.fix': 'the fix line: make the address or phone the same on the site and on Google',
  'profileChecks.siteHours.headline': 'page 9 row: Google has no opening hours but the homepage prints them (short)',
  'profileChecks.siteHours.body': 'the homepage shows hours and the Google profile has none',
  'profileChecks.siteHours.fix': 'the fix line: add the opening hours to the Google profile',
  'nextStep.headline': 'page 13 headline line 1',
  'nextStep.accent': 'page 13 headline line 2, accent colour',
  'nextStep.body': 'what happens next',
}

interface Node { type?: string; maxLength?: number; properties?: Record<string, Node>; items?: Node }

function lines(node: Node, path: string, out: string[]): void {
  if (node.type === 'object' && node.properties) {
    for (const [k, v] of Object.entries(node.properties)) lines(v, path ? `${path}.${k}` : k, out)
  } else if (node.type === 'array' && node.items) {
    lines(node.items, `${path}[]`, out)
  } else if (node.type === 'string' && node.maxLength) {
    out.push(`${path} | max ${node.maxLength}`)
  }
}

const IDENTITY = /(?:locationId|questionId|assistant|\.id|\.key)\b/

// With a report, the maximums are the ones for its page (budget.ts): fewer characters where the layout holds less.
export function slotLines(report?: ReportBody): string[] {
  const tight = report ? slotLimits(report) : {}
  const out: string[] = []
  lines(toJsonSchema(Narrative) as Node, '', out)
  const seen = new Set<string>()
  const rows: string[] = []
  for (const l of out) {
    const [raw, max] = l.split(' | ')
    if (IDENTITY.test(raw)) continue
    const path = raw.replace(/website\.defects\.\w+\./, 'website.defects.<key>.')
    if (seen.has(path)) continue
    seen.add(path)
    rows.push(`${path} | ${tight[path] !== undefined ? `max ${tight[path]}` : max} | ${PURPOSE[path] ?? ''}`)
  }
  return rows
}

export const DEFECT_KEY_LIST: readonly string[] = DEFECT_KEYS
