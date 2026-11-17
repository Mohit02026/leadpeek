import { z } from 'zod'
import { SectionMapRow } from '../types'
import type { Facts, Teardown, Tier } from '../types'
import type { LedgerRow } from '../../lib/seoFacts'
import type { Archetype } from './archetypes'
import { DIRECTOR_EXAMPLES } from './examples'
import { FACT_KEYS, factsDigest, presentKeys } from './facts'
import { LAYOUT_FAMILIES, ONCE_PER_PAGE } from './layouts'
import { originOf, outsideTrade, taggedFor } from './library'
import { ALLOWED_FONTS } from './validate'
import type { InteractionInfo } from './validate'

// Prompts for the director stage, in XML-tagged sections: long data first,
// task, rules and output format last. Deterministic: the text is the replay key.

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
export const AccentSourceSchema = z.enum(['hero-photo', 'references', 'client-site'])

export const DirectorReply = z.object({
  references: z.array(z.object({ id: z.string(), why: z.string() }).strict()).length(2),
  lead: z.string().min(1),
  heroArchetype: z.string().min(1),
  heroPattern: z.string().min(1),
  fontPair: z.array(z.string()).min(1).max(2),
  paletteNote: z.string().min(1),
  accentHex: Hex,
  accentSource: AccentSourceSchema,
  accentFrom: z.string().min(1),
  rhythm: z.string().min(1),
  sections: z.array(SectionMapRow.extend({ layout: z.string().min(1) })).min(3),
  spectacle: z.string().nullable(),
}).strict()
export type DirectorReply = z.infer<typeof DirectorReply>

export interface PromptInput {
  facts: Facts
  ledger: LedgerRow[]
  tier: Tier
  trade: string
  city: string
  shortlist: Teardown[]
  interactions: Array<InteractionInfo & { description: string }>
  excluded: string[]
  archetypes: Archetype[]
  siteColors: string[]
}

export const DIRECTOR_SYSTEM = `<role>
You are the senior art director of a small studio. You redesign a local business homepage as a pitch, working only from the data you are given: the client's verified Facts, the SEO gap ledger, a shortlist of measured reference sites, a list of hero archetypes, a vocabulary of layout families and a library of interactions. You compose; you never invent content, references, archetypes, colours or interactions.
</role>

${DIRECTOR_EXAMPLES}`

const clip = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 3)}...` : s)

export function referenceDigest(t: Teardown, trade: string): Record<string, unknown> {
  return {
    id: t.id, name: t.name, origin: originOf(t), outsideTrade: outsideTrade(t, trade), taggedForTrade: taggedFor(t, trade),
    moods: t.moods, needsPhotos: t.needsPhotos, usesDefaultSkeleton: t.usesDefaultSkeleton,
    grid: t.grid, type: { families: t.type.families, ratio: t.type.ratio, sizes: t.type.sizes },
    palette: t.palette.map(p => `${p.role} ${p.hex} ${Math.round(p.share * 100)}%`),
    hero: t.hero, rhythm: t.rhythm, navigation: clip(t.navigation, 300),
    signatureInteraction: t.signatureInteraction, detail: clip(t.detail, 400), whyExpensive: t.whyExpensive,
  }
}

const tag = (name: string, value: unknown): string =>
  `<${name}>\n${typeof value === 'string' ? value : JSON.stringify(value, null, 1)}\n</${name}>`

const archetypeDigest = (a: Archetype) => ({ id: a.id, name: a.name, composition: a.composition, demands: a.demands, failsWhen: a.failsWhen })

function accentData(p: PromptInput): Record<string, unknown> {
  return {
    heroPhotoColors: p.facts.photos.hero?.colors ?? [],
    referencePalettes: 'see <shortlist> palette of the two references you pick',
    clientSiteColors: p.siteColors,
  }
}

function dataBlocks(p: PromptInput): string[] {
  const present = presentKeys(p.facts)
  return [
    tag('client', `${p.facts.business.name.value}, ${p.trade} in ${p.city}. Tier ${p.tier}. ${p.facts.photos.hero ? 'Own hero photo available.' : 'No hero photo: the page is type-led.'}`),
    tag('facts', factsDigest(p.facts)),
    tag('facts_keys_present', present),
    tag('facts_keys_empty', FACT_KEYS.filter(k => !present.includes(k))),
    tag('ledger', p.ledger),
    tag('shortlist', p.shortlist.map(t => referenceDigest(t, p.trade))),
    tag('excluded_references', p.excluded),
    tag('archetypes', p.archetypes.map(archetypeDigest)),
    tag('layout_families', LAYOUT_FAMILIES),
    tag('accent_sources', accentData(p)),
    tag('interactions', p.interactions),
    tag('allowed_fonts', ALLOWED_FONTS),
    tag('section_kinds', SectionMapRow.shape.kind.options),
  ]
}

const TASK = `<task>
Write the design brief for this client: pick 2 references from <shortlist>, pick 1 hero archetype from <archetypes> and adapt it, set the section map in page order with a concrete layout per section, describe the rhythm, and choose the single accent colour. Read all the data above before deciding.
</task>`

const RULES = `<rules>
In priority order. Each rule says why.
1. Use only what is in the data: Facts keys from <facts_keys_present>, ledger row ids from <ledger>, reference ids from <shortlist>, archetype ids from <archetypes>, interaction ids from <interactions>, fonts from <allowed_fonts>. The page goes to a real business, so anything invented is a false claim.
2. Carry every On-page ledger row in at least one section's ledgerRows, because the pitch promises those fixes.
3. Pick exactly 2 references, at least one with outsideTrade true, never one from <excluded_references>; say concretely what transfers from each (a measured move, not an adjective), because the reference is what makes the page look designed rather than generated.
4. heroArchetype is "id: adaptation" with an id from <archetypes> and 1-2 sentences on how it fits this client's content and photo. With no hero photo the hero is type-led: no photo, image or video words in heroPattern.
5. Section map: header first, hero second, footer last, exactly one contact section. Each section names one of your 2 references, the specific move it borrows (20+ characters), its ledgerRows and its facts. No reviews section without reviews, no gallery without 2 supporting photos.
6. Every section has a layout "family | detail": family from <layout_families>; detail names columns, alignment, density, ground and what sits where. Neighbouring body sections use different families, and ${ONCE_PER_PAGE.join(', ')} appear at most once each, because a page that repeats one structure reads as a template.
7. rhythm: one concrete sentence per 3-4 sections on how grounds, bands, surfaces, density and full-bleed versus contained alternate down the page, so the builder can vary sections instead of repeating hairline rules and giant words.
8. Accent: one colour. Take it from heroPhotoColors when a hero photo exists, otherwise from the palette of one of your 2 references; client-site colours only when listed and they suit the references. accentSource names the source and accentFrom quotes the source colour. White or near-black text must reach 4.5:1 on it, and it must reach 3:1 on the primary reference's main ground. The old site's palette is not the design; the photos and references are.
9. Interactions: only ids from <interactions>, only in a section kind they suit; at most one spectacle interaction, named in spectacle and placed in a section, or spectacle null.
10. Avoid the default skeleton (split hero, card grid, tabs, FAQ cards, booking card) unless a chosen reference uses it. fontPair: 1 or 2 families, display first, matching the type character of the chosen reference.
</rules>`

const FORMAT = `<output_format>
Reply with one JSON object and nothing else:
{"references": [{"id": "...", "why": "..."}, {"id": "...", "why": "..."}],
 "lead": "what leads the page and why",
 "heroArchetype": "archetype-id: adaptation",
 "heroPattern": "the hero composition in one line",
 "fontPair": ["Display", "Body"],
 "paletteNote": "grounds and proportions from the reference and photo",
 "accentHex": "#RRGGBB", "accentSource": "hero-photo | references | client-site", "accentFrom": "source colour and where it is used",
 "rhythm": "...",
 "sections": [{"id": "...", "kind": "...", "referenceId": "...", "referenceMove": "...", "layout": "family | detail", "ledgerRows": [1], "facts": ["phone"], "interaction": "optional-id"}],
 "spectacle": null}
</output_format>`

export function directorUser(p: PromptInput): string {
  return [...dataBlocks(p), TASK, RULES, FORMAT].join('\n\n')
}

export function repairUser(original: string, previous: DirectorReply, problems: string[]): string {
  return [
    original,
    tag('previous_brief', previous),
    tag('validator_problems', problems.map(p => `- ${p}`).join('\n')),
    '<task>\nReturn the corrected full brief as JSON in the same format. Fix every problem listed; keep everything else that was valid. Use only the data above.\n</task>',
  ].join('\n\n')
}
