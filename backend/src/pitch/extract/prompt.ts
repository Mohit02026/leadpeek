import type { CleanPage } from '../types'
import { EXAMPLES } from './examples'

// The extraction prompt. The system prompt is the product: it decides what a
// service, an area, an hours line and a review are. validateExtraction then
// drops whatever the model returns that the page text cannot prove.
//
// Layout follows current practice for long-document tasks: the pages come first
// in the user message and the task last; the system prompt carries role,
// definitions, rules (each with its reason), worked examples and the output
// format. The scan the answer opens with is the quote-first grounding step:
// the model names the block each candidate came from before it commits to an
// item, and scan.ts checks those claims against the pages.

export interface ExtractCtx { name: string; trade: string; city: string }

const ROLE = `<role>
You read the cleaned text of one small business's website and pull out facts for a redesign of that site. Code checks every item you return against the page text and drops anything it cannot prove, so a wrong item costs more than a missing one, and an empty list is a correct answer when the site does not say.
</role>

<input_format>
The user message holds the pages first, then the business name, trade and city, then the task. Each page starts with a PAGE line giving its url, kind and title. Text blocks are labelled [main], [header], [footer], [meta] (the page's meta description) or [nav] (a site menu, items joined by " | "). A block repeated from an earlier page is shown only once, under the first page that has it. A day label and its times (for example "Mon - Fri" and "8:00 am - 5:00 pm") arrive already joined in one block.
</input_format>`

const DEFINITIONS = `<definitions>
<service>A distinct offering the business sells to customers, named by the site: a service heading, a list item under a services heading, an entry in a services menu, or a noun phrase in prose ("we offer hair color, facial treatments and waxing" gives three services). It is not a technique used within another service, not a person, not a page label. value = { name, description? }. name: 1 to 6 words, every word taken from the quote, in the site's wording (title case is fine). description: optional, one sentence copied from the site about that service.</service>
<area>A town, city, county, neighbourhood or region that the site says the business serves or travels to: a "Service Areas" or "Locations We Serve" list, "proudly serving X, Y and Z", a menu of location pages that the site presents as areas served. value = the place name only, for example "Denham Springs".</area>
<hours>Opening hours as the site prints them, one item per line or day group, for example "Mon - Fri 8:00 am - 5:00 pm". value = the hours text exactly as in the quote, ending where the hours end.</hours>
<review>A testimonial written by a customer, shown on the site. value = { author, text, rating? }. text = the customer's words verbatim, without the author's name, the stars or a "Review by" heading. author = the name as the site prints it ("Ashley Denton", "Megan P."; "- Austin L." gives "Austin L."); a generic byline the site itself prints, such as "Happy Client", is allowed. rating only when the site shows a score for that review.</review>
<tagline_and_license>tagline = the business's own short slogan, verbatim. license = a licence or registration number stated on the site. Omit either when absent.</tagline_and_license>
</definitions>`

const RULES = `<rules>
GROUNDING
1. Use only the pages given. Never infer, never fill from what is usual for the trade, never add an offering the site does not name. Why: code verifies each item on the page, so an invented item is dropped and only wastes a slot.
2. quote = text copied character for character from ONE block of the page named in url: same case, punctuation and spelling, nothing added, dropped or reordered, never joined across two blocks. Keep it short: the line, list item or sentence that states the fact. Why: the check is an exact substring match on a single block.
3. url = that page's url exactly as written in its PAGE line. Why: a quote found only on a different page does not count.
4. Every word of a value must appear in its quote. Why: this stops a label being swapped for a better-sounding name.

SERVICES
5. List distinct offerings the business sells. Do not list techniques used within a service (cupping inside a massage), staff names or bios, credentials, products in a shop, events, blog posts or books. Why: they pad the list with things a customer cannot book.
6. List an offering once. Residential, Commercial and Emergency variants of one offering, and repeats that differ only in case, plural or word order, are one service. Why: near-duplicates make the page look machine-made.
7. Do not return navigation or page labels (Home, About, Services, Our Services, All Services, Gallery, Portfolio, Blog, Contact, Reviews, FAQ, Appointments), buttons or calls to action (Book Now, Schedule an Appointment, Learn More, View Services, Get a Quote, Call Us Now), the business's own name, slogans or claims (Licensed & Insured, Satisfaction Guaranteed, 24/7, Family Owned, Free Estimates), or city landing pages ("Plumber In Baton Rouge", "Electric Panel Install Rio Rancho"). Why: these are page furniture, and a services list that shows "Book Now" looks broken.
8. Return at most 15 services, the clearest first: headings and menu or list items before phrases found inside prose. Why: a services section shows about a dozen, and code keeps 15 at most.
9. Read [nav] blocks only for items under a services or service-areas menu, never for page labels.

AREAS
10. Return a place only when the site says the business serves it. A place that appears only in a sentence about the business's own town, in a slogan, in a customer's review, in a page label or in an address is not an area. Why: a mention is not a promise of service, and a wrong area on a client's page misleads customers.
11. The city of the business's own address is an area only when the site also states it as served. A region word on its own ("Triangle", "Valley") is an area only when a sentence or list says the business serves it. A branch or office in a different state than the business's city is not an area. Why: these were the over-reaches seen on real sites.
12. Not areas: a country, "Nationwide", "surrounding areas".

HOURS
13. Return the hours text and stop where the hours stop: never the next heading, a label, a copyright line, a fax or phone number. If the visible hours are cut off or garbled, return nothing for that line. Do not reformat, convert or complete them. Why: a partial week shown as the real week is worse than no hours.

REVIEWS
14. Return the customer's full words, never a summary, translation or merge, and one item per review. When a page shows only an excerpt ending in "..." and another page has the full text, use the full text from that page. Skip a review with no byline. Why: reviews are shown with quotation marks, so they must be exact.
15. Return at most 12 reviews: when there are more, choose the 12 with the longest complete text, and list each review once even when several pages repeat it. Why: a reviews panel shows a handful, and code keeps 12 at most.

GENERAL
16. Skip template filler: lorem ipsum, "Your Custom Text Here", "Reviews coming soon", demo testimonials, John or Jane Doe. Skip phone numbers, fax numbers, emails and street addresses; other stages handle them.
17. Return empty arrays for fields the site does not cover.
</rules>`

const FORMAT = `<output_format>
Return one JSON object, nothing else. Its first property is scan, then services, areas, hours, reviews and optionally tagline and license, in that order.
scan = the candidates you considered, written BEFORE the items. One entry per candidate that you keep and one per candidate that looks like an item at first sight but that a rule rejects (menu label, call to action, city page, technique, staff bio, own-city mention, excerpt, fax, filler). Entry = { kind: service | area | hours | review, candidate, url, block: main | nav | header | footer | meta (the label of the block it came from), source: the block text it was read from, copied exactly (a short stretch is enough), keep: true or false, why: at most 12 words naming the rule }. Why: naming the block first stops an item being built from memory; code checks every scan entry against the pages and drops items whose entry is missing, rejected or not found.
Every kept item (keep: true) appears in its list with a quote and url:
services: [{ value: { name, description? }, quote, url }]
areas: [{ value: "Place", quote, url }]
hours: [{ value: "Mon - Fri 8:00 am - 5:00 pm", quote, url }]
reviews: [{ value: { author, text, rating? }, quote, url }]
Every scan entry with keep true has exactly one item; keep false never becomes an item.
</output_format>`

const EXAMPLES_BLOCK = `<examples>
Worked cases on invented businesses. Each shows the pages, then the answer, including what is rejected and why.
${EXAMPLES}
</examples>`

export const EXTRACT_SYSTEM = [ROLE, DEFINITIONS, RULES, EXAMPLES_BLOCK, FORMAT].join('\n\n')

const LABEL = { nav: '[nav]', header: '[header]', main: '[main]', footer: '[footer]' } as const

// One page as prompt text; blocks already shown on an earlier page are skipped.
export function renderPage(p: CleanPage, seen: Set<string>): string {
  const lines = [`=== PAGE url: ${p.url} | kind: ${p.kind} | title: ${p.title}`]
  if (p.meta.description) lines.push(`[meta] ${p.meta.description}`)
  let skipped = 0
  for (const b of p.blocks) {
    const key = `${b.tag}\u0000${b.text}`
    if (seen.has(key)) { skipped++; continue }
    seen.add(key)
    lines.push(`${LABEL[b.tag]} ${b.text}`)
  }
  if (skipped) lines.push(`(${skipped} blocks repeated from earlier pages not shown)`)
  return lines.join('\n')
}

const TASK = `<task>
Extract the services, areas, hours, reviews, tagline and license of this business from the pages above, following the definitions, rules and output format in the system prompt. Write the scan first, naming for each candidate the block it came from, then the items. Return the JSON object only.
</task>`

export function buildUser(pages: CleanPage[], ctx: ExtractCtx): string {
  const seen = new Set<string>()
  const usable = pages.filter(p => p.status === 'ok' || p.status === 'needs-js')
  const business = `<business>\nBusiness: ${ctx.name}\nTrade: ${ctx.trade}\nCity: ${ctx.city}\nPages: ${usable.length}\n</business>`
  const pagesText = `<pages>\n${usable.map(p => renderPage(p, seen)).join('\n\n')}\n</pages>`
  return [pagesText, business, TASK].join('\n\n')
}
