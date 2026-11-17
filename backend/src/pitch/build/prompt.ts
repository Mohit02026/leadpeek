import { heroFacts, rowFacts } from './rowFacts'
import type { PromptCtx } from './promptViews'
import {
  artDirectionView, doNotSayView, interactionsView, j, ledgerView, photosView, referencesView,
  sectionMapView, tagged, tokensView, urlsView,
} from './promptViews'
import { rootTag } from './fragment'
import type { Row } from './types'

// User prompts of the 'builder' stage, in three call shapes:
//   heroUser  call 1: header + hero (measured, rebuilt up to twice)
//   restUser  call 2: every remaining section in one reply, with the accepted hero as context
//   fixUser   targeted rebuild of one failing section, the rest of the page as context
// Long data first, the task and output format last.

export type { PromptCtx } from './promptViews'

const AUDIT_FORMAT = `<audit>
- "exact text as it appears on the page" <- FACTS key (for example business.name, phone, services, reviews, areas, address, hours, rating, reviewCount, tagline, client_urls)
</audit>`

const blockFormat = (rows: Row[]): string => rows.map(r => {
  const tag = rootTag(r)
  return `<block id="${r.id}">\n<${tag} id="${r.id}">...</${tag}>\n<style>\n#${r.id} ...\n</style>\n</block>`
}).join('\n')

function data(c: PromptCtx, rows: Row[], facts: Record<string, unknown>, extraLedger: RegExp | null = null): string {
  return [
    tagged('facts', j(facts)),
    tagged('client_urls', urlsView(c)),
    tagged('photos', photosView(c.facts)),
    tagged('do_not_say', doNotSayView(c.facts)),
    tagged('reference_teardown', referencesView(c)),
    tagged('art_direction', artDirectionView(c)),
    tagged('section_map', sectionMapView(c, rows)),
    tagged('ledger_rows', ledgerView(c.ledger, rows.flatMap(r => r.ledgerRows), extraLedger)),
    tagged('interactions', interactionsView(rows)),
    tagged('design_tokens', tokensView(c)),
  ].join('\n\n')
}

const merged = (c: PromptCtx, rows: Row[]): Record<string, unknown> =>
  rowFacts(c.facts, { ...rows[0], facts: [...new Set(rows.flatMap(r => r.facts))] })

export function heroUser(c: PromptCtx, header: Row, hero: Row): string {
  return `${data(c, [header, hero], heroFacts(c.facts, header, hero), /title|meta description/i)}

<task>
Build the first screen: the header (row "${header.id}") and the hero (row "${hero.id}"). Set the page's identity here: the hero composition (heroArchetype when given, else the hero reference's teardown), the type gesture of the H1, the alignment to the text edge, and one or two motifs later sections will repeat. Also write the page title (at most 60 characters) and meta description (at most 155) as the ledger rows ask, and shared_css: the few page-wide classes later sections will reuse (call link, text link, caption, any motif class), class selectors and tokens only.
</task>

<output_format>
Reply in this tagged format, in this order, with nothing outside the tags:
${AUDIT_FORMAT}
<page_title>...</page_title>
<meta_description>...</meta_description>
<shared_css>...</shared_css>
${blockFormat([header, hero])}
<notes>one or two sentences: the reference move and the motifs this screen sets up</notes>
</output_format>`
}

export interface HeroSoFar { html: string; css: string; sharedCss: string }

const heroBlock = (h: HeroSoFar): string => tagged('hero_so_far', `${h.html}\n<style>\n${h.sharedCss}\n${h.css}\n</style>`)

export function restUser(c: PromptCtx, rows: Row[], hero: HeroSoFar): string {
  return `${data(c, rows, merged(c, rows))}

${heroBlock(hero)}

<task>
Compose the rest of the page in one pass: the ${rows.length} rows marked buildNow in <section_map>, in that order, as one continuous design that follows the accepted header and hero in <hero_so_far>. First decide the rhythm (art_direction.rhythm when given): which sections sit on the ground, a band or the surface, which run full-bleed, where the page is dense and where it breathes. Then give neighbouring sections different structures, carry the hero's motifs and type gestures forward, and use each row's layout (when given) and reference move. Padding: code sets each section's padding from the brief's padding hint (tight --pad-3, normal --pad-2, airy --pad-1), so write no padding classes and no padding values; carry density through the layout itself. Reuse the classes in shared_css instead of redefining them. The footer closes the page with the name, contact facts and <div data-slot="socials"></div> when FACTS has socials; code appends the concept label.
</task>

<output_format>
Reply in this tagged format, in this order, with nothing outside the tags (one block per row, in map order):
${AUDIT_FORMAT}
${blockFormat(rows)}
<notes>two or three sentences: the rhythm you chose and the motifs you repeated</notes>
</output_format>`
}

export function fixUser(c: PromptCtx, row: Row, pageSoFar: string, issues: string[]): string {
  return `${data(c, [row], rowFacts(c.facts, row))}

${tagged('page_so_far', pageSoFar)}

<task>
Rebuild only row "${row.id}" (${row.kind}); the block in <page_so_far> marked data-rebuild="true" failed the checks below. Keep it in the page's rhythm and motifs (its neighbours stay as they are) and fix every issue:
${issues.map(i => `- ${i}`).join('\n')}
</task>

<output_format>
Reply in this tagged format, with nothing outside the tags:
${AUDIT_FORMAT}
${blockFormat([row])}
<notes>one sentence: what you changed</notes>
</output_format>`
}

export function retryUser(original: string, previous: string, issues: string[]): string {
  return `${original}

<previous_reply>
${previous}
</previous_reply>

<failed_checks>
Your previous reply failed these checks. Fix every one, keep what works, same output format:
${issues.map(i => `- ${i}`).join('\n')}
</failed_checks>`
}
