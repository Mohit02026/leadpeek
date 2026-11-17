import type { DesignBrief, EvalFailure, Facts } from '../types'
import { BUILDER_SYSTEM } from '../build/systemPrompt'
import { addressView, clientUrls, doNotSay, phoneDisplay, phoneHref, photos } from '../build/facts'
import type { LedgerRow } from '../build/types'

// Prompts of the 'repair' stage (cards C7, R4): the measure-fix loop (C5) hands the whole
// assembled page and its failures to the strong model, which answers with literal
// find/replace edits. The builder's rules still hold; only the output changes.

const RULES = `<rules>
R1. Edit only what a failure names, and make one change per failure. WHY: every extra edit is a new way to break a check that passes today, and the loop keeps the best version it has seen, so a small safe repair beats a large risky one.
R2. Never touch the design tokens block (:root and its dark-scheme twin), the JSON-LD script, the interaction scripts (shown as comments), the concept label or the skip link. WHY: code owns them and rejects any edit that touches them. Change appearance with CSS rules that start with the block's #id, and change content inside the block's markup.
R3. Every rule of the builder above still applies to what you write: tokens only, var(--size-N) only, no new colours, no horizontal padding on sections, one text edge, verbatim facts. WHY: the kit lint runs again on your result.
R4. Never invent copy. When a fix needs words, use only values from FACTS (name, trade, city, phone, email, address, hours, rating, reviewCount, services, areas, reviews, tagline), written as they appear there. If a failure cannot be fixed without inventing a fact, leave it and say so in notes. WHY: nothing unproven may reach the page.
R5. Each find is an exact substring of the CURRENT PAGE as shown and occurs exactly once (include the selector or a unique attribute). Edits apply in order, each to the result of the previous one. WHY: an edit whose find text is missing or repeated is dropped, and the failure stays.
R6. Reply JSON only: {"edits": [{"find": "...", "replace": "..."}], "notes": "..."}. Notes: one line per failure saying what you changed, or why you left it.
</rules>`

const RECIPES = `<recipes>
Per failure kind. Check ids are in square brackets in the failure list.
- [contrast] move the text to the right token for its ground (rule 26: --muted only on --bg, bands use --on-band-N, panels --on-surface). Do not change token values.
- [tap] min-height: 44px and min-width: 44px on the named control.
- [overflow] minmax(0, 1fr) on the grid track, overflow-wrap: anywhere on the text, or a narrower phone layout.
- [fold] the H1 must be fully inside the first screen at the width named: reduce the hero's top padding or step the headline down one var(--size-N).
- [ledger-evidence], missing section, missing heading (for example an H3 per service): add it inside the right block using FACTS only.
- [overlap] two pieces of text intersect. Restructure with grid and gap instead of absolute offsets or negative margins: put the second piece after the first in normal flow with at least 24px of space (display: grid; row-gap: 24px on their container). WHY: a negative margin or an offset that works at one width collides at another.
- [fold-empty] the first screen is empty or the main visual starts below or mostly below the fold. Bring the visual into the first screen: put it beside the headline in a grid, or place it before the text block, or step the headline down one size and cut the hero's top padding so at least 40% of the visual's height shows. Resize the media with max-height: min(60vh, 560px) rather than hiding it.
- [photo-small] the hero photo is narrower than the screen asks for (60% of a 1440 screen, 80% of a phone, 40% inside a split). Enlarge the media container (width: 100% of the content width, or a wider grid track) and keep the focal crop: object-fit: cover with the object-position already on the image.
- [tail-empty] empty space after the footer. Remove the min-height, margin-bottom or padding-bottom that creates it (on the last section, the footer or main) and any empty spacer element. Do not add a background to hide it.
- [hierarchy] a section heading is small next to a display-size figure. Raise the heading to var(--size-4) or var(--size-5), or lower the figure one size, so the heading is at least 1.25 times the body size.
- [filler] a phrase repeated at the end of every row, or a sentence that says nothing ("Call the office during office hours"). Delete the repeated element from all rows. If an SEO ledger row asks for the town in the link text, write it once inside each anchor's own text ("Wedding Photography in Richmond") and drop the separate repeated element. Delete a filler sentence, or replace it with one FACTS value (hours, phone, address).
- [repeated-list] the same list (or the same four comma-separated terms in a sentence) is shown 3 or more times. Keep one copy in the section where it belongs (usually the services section) and delete the other copies (for example in the hero or the contact table). Do not reword the copies to make them differ: delete them.
- [strip] a nearly empty full-width band under the header. Delete the band's markup. If it holds the phone link, keep that link in the header only.
- [vision-overlap], [vision-empty], [vision-scale], [vision-crop]: a reviewer looked at screenshots and named a region and a selector hint. Treat the hint as a pointer, find the element in the page, and apply the recipe of the matching kind above.
</recipes>`

const EXAMPLES = `<examples>
<example>
Failure: [contrast] text contrast 2.9:1 on p.note (selector p.note) at 390/1440px light+dark
Page: #proof { background: var(--band-1); color: var(--on-band-1); } #proof .note { color: var(--muted); }
Reply: {"edits":[{"find":"#proof .note { color: var(--muted); }","replace":"#proof .note { color: var(--on-band-2); }"}],"notes":"contrast: .note sits on a band, so it takes the band's secondary token instead of --muted"}
</example>
<example>
Failure: [overlap] text overlaps text: h3#svc-lighting.word and a.text-link intersect by 107x4px at 1024/1180/1440/1920px
Page: #services .caption { margin-top: -0.12em; display: flex; gap: 16px; }
Reply: {"edits":[{"find":"#services .caption { margin-top: -0.12em; display: flex; gap: 16px; }","replace":"#services .caption { margin-top: 24px; display: flex; flex-wrap: wrap; gap: 16px; }"}],"notes":"overlap: the caption row follows the word in normal flow with 24px of space instead of a negative margin"}
</example>
<example>
Failure: [ledger-evidence] row 2: headings: one H1, H2 per section, H3 per service (no H3 found)
Page: <li><a class="row" href="https://example.com/wedding/"><span class="name">Wedding Photography</span></a></li> ... #services .name { font-weight: 700; }
Reply: {"edits":[{"find":"<span class=\\"name\\">Wedding Photography</span>","replace":"<h3 class=\\"name\\">Wedding Photography</h3>"},{"find":"#services .name { font-weight: 700; }","replace":"#services .name { font-weight: 700; margin: 0; font-size: inherit; line-height: inherit; }"}],"notes":"H3 per service: the service name is now an h3, reset so it looks the same; the other rows are not in the shown failure and are left"}
</example>
</examples>`

export const REPAIR_SYSTEM = `${BUILDER_SYSTEM}

<repair_mode>
This section replaces OUTPUT above. You now receive a whole assembled page that failed automatic checks, not one block. Fix every listed failure with the smallest set of edits that keeps the design: same composition, same reference moves, same copy unless the copy is what failed.
</repair_mode>

${RULES}

${RECIPES}

${EXAMPLES}`

const j = (v: unknown): string => JSON.stringify(v, null, 1)

function factsView(f: Facts): string {
  const addr = addressView(f)
  return j({
    name: f.business.name.value, trade: f.business.trade, city: f.business.city,
    phone: { display: phoneDisplay(f), href: phoneHref(f) }, email: f.email?.value ?? null,
    address: addr ? { display: addr.display, disputed: addr.disputed } : null,
    hours: f.hours.map(h => h.value), rating: f.rating?.value ?? null, reviewCount: f.reviewCount?.value ?? null,
    services: f.services.map(s => ({ name: s.value.name, url: s.value.url ?? null })), areas: f.areas.map(a => a.value),
    reviews: f.reviews.map(r => ({ author: r.value.author, text: r.value.text })), tagline: f.tagline?.value ?? null,
    photos: photos(f).map(p => ({ role: p.role, url: p.url, alt: p.alt })),
  })
}

// Warnings the repair should still act on while it is editing; the rest (resource and font load, SEO nits) are not worth an edit.
const ACTIONABLE_WARN = /^(hierarchy|filler|strip|fold-empty|vision-(overlap|empty|scale|crop))$/

// Same failure at many widths or both schemes = one line.
function linesOf(failures: EvalFailure[]): string[] {
  const groups = new Map<string, { f: EvalFailure; widths: Set<number>; schemes: Set<string> }>()
  for (const f of failures) {
    const key = `${f.check}|${f.selector ?? ''}|${f.message.replace(/ at \d+px/, '')}`
    const g = groups.get(key) ?? { f, widths: new Set<number>(), schemes: new Set<string>() }
    if (f.width) g.widths.add(f.width)
    if (f.scheme) g.schemes.add(f.scheme)
    groups.set(key, g)
  }
  return [...groups.values()].slice(0, 40).map(({ f, widths, schemes }) => {
    const at = widths.size ? ` at ${[...widths].sort((a, b) => a - b).join('/')}px` : ''
    return `[${f.check}] ${f.message}${f.selector ? ` (selector ${f.selector})` : ''}${at}${schemes.size ? ` ${[...schemes].join('+')}` : ''}`
  })
}

export const failureLines = (failures: EvalFailure[]): string[] => linesOf(failures.filter(x => x.severity === 'block'))
export const warningLines = (failures: EvalFailure[]): string[] => linesOf(failures.filter(x => x.severity === 'warn' && ACTIONABLE_WARN.test(x.check)))

// Scripts are code-owned and long; the model sees a marker instead.
export function displayHtml(html: string): string {
  return html
    .replace(/(<script[^>]*application\/ld\+json[^>]*>)[\s\S]*?(<\/script>)/gi, '$1/* JSON-LD from Facts, code-owned */$2')
    .replace(/(<script>)[\s\S]*?(<\/script>)/gi, '$1/* interaction scripts, code-owned */$2')
}

export interface RepairCtx { facts: Facts; brief: DesignBrief; ledger: LedgerRow[] }

export function repairUser(c: RepairCtx, html: string, failures: EvalFailure[], round: number): string {
  const b = c.brief
  return `TASK
Repair round ${round} of 3. Fix the failures below on the current page.

PAGE
Business: ${c.facts.business.name.value} (${c.facts.business.trade}, ${c.facts.business.city}). Tier ${b.tier}.
Hero pattern: ${b.heroPattern}
Section order: ${b.sections.map(s => `${s.id} (${s.kind}, ${s.referenceId}: ${s.referenceMove})`).join(' > ')}

FAILURES (block)
${failureLines(failures).map(l => `- ${l}`).join('\n') || '(none)'}

ALSO FIX IF AN EDIT IS ALREADY NEEDED NEARBY (warnings)
${warningLines(failures).map(l => `- ${l}`).join('\n') || '(none)'}

LEDGER (On-page rows the page must carry)
${c.ledger.filter(l => l.scope === 'On-page').map(l => `#${l.id} fix: ${l.fix} | where: ${l.where}`).join('\n')}

FACTS
${factsView(c.facts)}

DO NOT SAY
${doNotSay(c.facts).map(s => `- ${s}`).join('\n') || '(nothing)'}

CLIENT URLS
${clientUrls(c.facts, c.ledger).map(u => `- ${u}`).join('\n')}

CURRENT PAGE
${displayHtml(html)}

REPLY
{"edits": [{"find": "...", "replace": "..."}], "notes": "..."}`
}
