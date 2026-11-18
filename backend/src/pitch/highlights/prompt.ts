import type { CleanPage } from '../types'
import type { ExtractCtx } from '../extract/prompt'
import { renderPage } from '../extract/prompt'

// The highlights prompt: the second reading of a client's site, for the things a redesign sells with.
// Same grounding contract as the base extraction (verbatim quote from one block, url of that page),
// checked by validate.ts. An empty list is a correct answer.

const ROLE = `<role>
You read the cleaned text of one small business's website and pick out what a visitor would decide on: how long they have been trading, their credentials, the people behind the business, any offer for a first visit, and what sets them apart. Code checks every item against the page text and drops what it cannot prove, so a wrong item costs more than a missing one.
</role>`

const DEFINITIONS = `<definitions>
<brandName>The business's name as the site itself prints it in its header, logo text or heading, with the site's own capitalisation ("NUMA SPA", "Numa Spa"). Omit when the site only shows an image.</brandName>
<founded>The year the business opened or was established, when the site states it ("since 2013", "Established 1998", "founded in 2005"). value = the four-digit year only. Never work it out from "10 years of experience".</founded>
<credential>A licence, certification, accreditation, award, association membership or professional qualification the site states for the business or its practitioners ("Licensed estheticians", "Board certified", "Best of Hampton Roads 2024", "Member of the ABMP"). value = the credential as the site words it, 2 to 10 words.</credential>
<team>A named person the site presents as part of the business, with their role as printed ("Dr. Anna Lee, Medical Director", "Mia, Lead Esthetician"). value = { name, role }. Only people named by the site; never a customer or a reviewer.</team>
<offer>A first-visit or new-client offer, a free or complimentary consultation, a membership or package, financing, or a gift option the site states. value = the offer as the site words it, at most 14 words. Not a price list, not a button label.</offer>
<differentiator>A specific, checkable thing that sets this business apart, stated by the site: a named technology or product line, a number (years, treatments, clients), a policy, a facility feature, a specialisation. value = the claim as the site words it, 4 to 20 words. Not an adjective alone ("quality service", "best care", "friendly staff").</differentiator>
</definitions>`

const RULES = `<rules>
1. Use only the pages given. Never infer or fill from what is usual for the trade. Why: code verifies each item on the page, so an invented item is dropped and wastes a slot.
2. quote = text copied character for character from ONE block of the page named in url: same case, punctuation and spelling, nothing added, dropped or reordered, never joined across two blocks. Keep it to the line or sentence that states the fact. Why: the check is an exact substring match on a single block.
3. url = that page's url exactly as written in its PAGE line.
4. Every word of a value must appear in its quote. Why: this stops a label being swapped for a better-sounding one.
5. Prefer the clearest statement of each fact once. Do not list the same credential, person or claim twice.
6. Return at most 8 credentials, 8 team members, 4 offers and 6 differentiators, the most concrete first.
7. Skip navigation labels, buttons and calls to action, template filler, customer reviews, and anything about a different business.
8. Return empty arrays (and omit brandName and founded) for what the site does not state.
</rules>`

const FORMAT = `<output_format>
Return one JSON object, nothing else, with these properties:
brandName (optional): { value, quote, url }
founded (optional): { value: "2013", quote, url }
credentials: [{ value, quote, url }]
team: [{ value: { name, role }, quote, url }]
offers: [{ value, quote, url }]
differentiators: [{ value, quote, url }]
</output_format>`

export const HIGHLIGHTS_SYSTEM = [ROLE, DEFINITIONS, RULES, FORMAT].join('\n\n')

const TASK = `<task>
Extract the brand name, founding year, credentials, team, offers and differentiators of this business from the pages above, following the definitions, rules and output format in the system prompt. Return the JSON object only.
</task>`

export function buildHighlightsUser(pages: CleanPage[], ctx: ExtractCtx): string {
  const seen = new Set<string>()
  const usable = pages.filter(p => p.status === 'ok' || p.status === 'needs-js')
  const business = `<business>\nBusiness: ${ctx.name}\nTrade: ${ctx.trade}\nCity: ${ctx.city}\nPages: ${usable.length}\n</business>`
  return [`<pages>\n${usable.map(p => renderPage(p, seen)).join('\n\n')}\n</pages>`, business, TASK].join('\n\n')
}
