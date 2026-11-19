import { sectorOfTrade } from '../autoRefs/trades'
import type { BrandAnchors } from '../brand/anchors'
import { ARCHETYPES, infeasible } from '../director/archetypes'
import { LAYOUT_FAMILIES } from '../director/layouts'
import { ALLOWED_FONTS } from '../director/validate'
import { SERIF_CANDIDATES } from '../kit/typeScale'
import type { Facts } from '../types'
import type { RivalPattern } from './competitors/pattern'
import { DESIGN_READ } from './knowledge/dials'
import { clientFontsBlock, clientFonts, lockedUsage } from './knowledge/lockedRules'
import { layoutBlock } from './layoutRef'
import type { Teardown } from '../types'
import { PRINCIPLES, PRODUCT_RULES } from './knowledge/principles'
import { routingText } from './knowledge/recipes'
import { factMenu, menuLine, photoLine, photoMenu } from './refs'
import { ENERGY, QUALITY } from './schema'

// The concept prompt. One Opus call writes the idea of the page before any layout exists. The model chooses;
// validate.ts checks. The reasons are in the text because the model follows a rule better when it knows why.
// Three variants, so the effect of each addition can be measured:
//   base  the method and menus only
//   skill + the pitch skill's design knowledge (principles, Design Read, five dials, industry recipe), a generic-version
//         self-check and one memorable moment
//   full  + the client's measured local rivals, which the concept must differ from in at least two of four dimensions
//   locked  skill + the client's own colours and fonts kept (the designer's second skill): they are modernised through usage, a
//         client face is replaced only when it is not available, and neither rivals nor references decide colour or type

export type ConceptVariant = 'base' | 'skill' | 'full' | 'locked' | 'designer'
// designer = locked + a layout-only reference (the code adds the motion kit and the judge's gate items from the environment).
export const isLocked = (v: ConceptVariant): boolean => v === 'locked' || v === 'designer'

const ROLE = `<role>
You are the art director for a one-page visual pitch for a small local business. The business already has a website. Your page is shown to its owner as a proposal: "this is how your business could look". It has to look better than their current homepage at first sight, and it has to be unmistakably theirs.
</role>`

const SCOPE = `<scope>
This is a pitch page, not a rebuilt website. It has no navigation menu, no forms, no booking links and no shop. The single action on the page is the business's phone number. Why: the owner is judging the look and the story, and every extra path dilutes both.
It is read on a phone first, then on a desktop. The first screen must make its impression in about three seconds.
</scope>`

const BASE_METHOD = `<method>
1. Read the brand anchors: they are what the client's own site already says about itself (ground, text and accent colours, type character, logo, how photographic it is, tone). Elevate them. Departing from an anchor is allowed only with a stated reason in "departures"; an unexplained departure is rejected. Why: a pitch that throws the brand away looks like a stranger's work, which is what failed before.
2. Write the instantImpression: what a visitor should feel and understand in three seconds, in one sentence, concrete to this business.
3. Choose the quality level and the energy that fit this business and its anchors. Write ONE concept sentence: the single idea that every section serves. Not a slogan; a design idea ("a calm clinical white page where each treatment is set like a catalogue entry").
4. Order the sections by persuasion: who this is for and why it is credible first, what they get, the proof, then the phone. Each section has a purpose (what it makes the visitor believe or do), the facts it uses (refs from the fact menu only), at most one photo (refs from the photo menu), a layout family and a composition note.
5. Use proof. Credentials, the team, the founding year and the differentiators are what an owner is proud of and what a competitor's page lacks; use the strongest of them. Use a review if there is one. Never invent a fact, a number, a name or a service; use only the refs.
6. Pick the type pair from the allowed fonts to match the anchors' type character, a hero archetype the facts and photos can feed, and up to two signature details from the interaction list (or none).
</method>`

const SKILL_METHOD = `<method>
0. Design read first (field designRead). Write the audience, a specific visual language (never "modern" or "clean"), the mode (redesign-preserve or redesign-overhaul), and choose ONE recipe from the industry routing in <design_knowledge> as a starting anchor, saying in recipeAdaptation how you adapt it to THIS client (or set recipe to null and say why). Then set the five dials; each carries one sentence naming its concrete consequence in this page. Why: a number that changes nothing in the page is decoration, so every dial must point at something visible.
1. Read the brand anchors: they are what the client's own site already says about itself (ground, text and accent colours, type character, logo, how photographic it is, tone). Elevate them. Departing from an anchor is allowed only with a stated reason in "departures"; an unexplained departure is rejected. Why: a pitch that throws the brand away looks like a stranger's work, which is what failed before.
2. Write the instantImpression: what a visitor should feel and understand in three seconds, in one sentence, concrete to this business.
3. Choose the quality level and the energy. Write ONE concept sentence: the single idea that every section serves. Not a slogan; a design idea.
4. Self-check against the generic page. Write genericVersion: what an average page for this trade in this city would do (two sentences). Then howThisDiffers: what your plan does instead. If your plan could be mistaken for the generic one, change the plan before answering. Why: first drafts drift to the default; naming the default is how you leave it.
5. Choose the memorable moment. Name ONE section (memorableSection) and describe the one thing in it (memorableMoment) where the page spends its boldness: a crop, a type scale, a number, an interaction. Everything else stays quiet and disciplined. Why: a page with one confident idea beats a page with six timid ones.
6. Order the sections by persuasion: who this is for and why it is credible first, what they get, the proof, then the phone. Each section has a purpose, the facts it uses (refs from the fact menu only), at most one photo (refs from the photo menu), a layout family and a composition note.
7. Use proof. Credentials, the team, the founding year and the differentiators are what an owner is proud of and what a competitor's page lacks; use the strongest of them. Use a review if there is one. Never invent a fact, a number, a name or a service; use only the refs.
8. Pick the type pair from the allowed fonts to match the anchors' type character, a hero archetype the facts and photos can feed, and up to two signature details from the interaction list (or none).
</method>`

const LOCKED_ANCHOR_STEP = "1. The client's colours and fonts are locked to their own site (<brand_anchors>, <client_fonts>). Keep the hues and the families; make them look current through how they are used (<usage_rules>), not by replacing them. Departing from an anchor is allowed only for a stated audience, accessibility, regional or licensing reason in \"departures\"; an unexplained departure is rejected. Your freedom is in layout, photography, proof and the memorable moment. Why: a pitch that throws the brand away looks like a stranger's work, which is what failed before."
const LOCKED_TYPE_STEP = "8. Type: put the client's own display and body families in fontPair when <client_fonts> says they are available; otherwise use the closest allowed face of the same category and add a \"typeface\" departure naming both faces and the reason. Then pick a hero archetype the facts and photos can feed, and up to two signature details from the interaction list (or none)."

function lockMethod(m: string): string {
  return m.replace(/^1\. Read the brand anchors:.*$/m, () => LOCKED_ANCHOR_STEP).replace(/^8\. Pick the type pair.*$/m, () => LOCKED_TYPE_STEP)
}

const LAYOUT_STEP = "9. Layout comes from <layout_reference>, one real site chosen for layout only. Build the hero composition, the photo placement and the section rhythm from its moves, translated to this client's facts and photos. In layoutMoves list 2 to 4 specific moves you take from it, each saying how it adapts here. The reference never sets colour, type, sizes, spacing or radii. Why: a named layout is what separates a designed page from a default one, and the client's own brand is what keeps it theirs."

const RIVAL_STEP = `9. Differ from the local rivals in <competitors>. For each of the two highest-ranked rivals, add a differsFrom entry naming the rival and at least two of colour, typography, imagery and layout in which your page differs from theirs, with how. The client's own anchors still govern: where the client already resembles a rival (both white and sans, for example), differ through imagery and layout instead. Why: a visitor choosing between these businesses must see a different business, not the same page.`

const BASE_FORMAT = `<output_format>
Return one JSON object, nothing else:
{ instantImpression, quality, energy, tone: [1-3 words], concept, ground: "light"|"dark", accentUse: "actions-only"|"highlights"|"none",
  typeCharacter: "serif"|"sans", fontPair: [display, body?], wordmark: "logo-image"|"text", heroArchetype: <archetype id>,
  sections: [{ id: lower-case-hyphen, kind, purpose, facts: [refs], photo: <photo ref or null>, layoutFamily, note: 40+ characters on columns, alignment, density and what sits where }],
  signature: [interaction ids], departures: [{ anchor: ground|text|action|accent|typeface|wordmark|photoTreatment, reason }]`
const BASE_RULES = `Sections are the body only: 4 to 6 of them, the first kind "hero", the last kind "contact". Allowed kinds: hero, proof, services, reviews, areas, about, gallery, contact, faq. The header and footer are added by code.
Rules the code enforces: the hero and the contact section both bind "phone"; each photo is used once; a fact appears in one section only (phone, address and hours excepted); a section lists at most 12 facts; neighbouring sections use different layout families; "full-bleed", "colour-bands" and "oversized-type" at most once; a family that needs photos gets a photo; numbers in your text must be in the facts.
</output_format>`

const SKILL_FIELDS = `,
  designRead: { audience, visualLanguage, mode: "redesign-preserve"|"redesign-overhaul", recipe: <recipe id or null>, recipeAdaptation: <text or null>,
    dials: { variance: { value: 1-10, consequence }, motion: {...}, density: {...}, assets: {...}, fidelity: {...} } },
  memorableMoment, memorableSection: <a section id>, genericVersion, howThisDiffers`
const RIVAL_FIELDS = `,
  differsFrom: [{ competitor: <rival name>, dimensions: ["colour"|"typography"|"imagery"|"layout", at least two], how }]`

const LAYOUT_FIELDS = `,
  layoutMoves: [2 to 4 strings: each names one move taken from the layout reference and how it adapts to this client]`

export function conceptSystem(variant: ConceptVariant = 'base'): string {
  if (variant === 'base') return [ROLE, SCOPE, BASE_METHOD, `${BASE_FORMAT} }\n${BASE_RULES}`].join('\n\n')
  const method = variant === 'full' ? SKILL_METHOD.replace('</method>', `${RIVAL_STEP}\n</method>`) : isLocked(variant) ? lockMethod(SKILL_METHOD).replace('</method>', variant === 'designer' ? `${LAYOUT_STEP}\n</method>` : '</method>') : SKILL_METHOD
  const fields = `${BASE_FORMAT}${SKILL_FIELDS}${variant === 'full' ? RIVAL_FIELDS : ''}${variant === 'designer' ? LAYOUT_FIELDS : ''} }`
  return [ROLE, SCOPE, method, `${fields}\n${BASE_RULES}`].join('\n\n')
}

export const CONCEPT_SYSTEM = conceptSystem('base')

function anchorsBlock(a: BrandAnchors): string {
  const lines = [
    `ground: ${a.ground} (${a.groundHex}); text: ${a.textHex ?? 'unknown'}; action (buttons): ${a.actionHex ?? 'none'}; accent: ${a.accentHex ?? 'none (monochrome brand)'}`,
    `display face: ${a.displayFamily ?? 'unknown'} (${a.serifDisplay ? 'serif' : 'sans'}); body face: ${a.bodyFamily ?? 'unknown'}`,
    `logo image: ${a.wordmark.imageUrl ? (a.wordmark.logoOnDark ? 'yes, the white variant; on a light ground the builder shows it black, so use it (wordmark "logo-image")' : 'yes, use it (wordmark "logo-image")') : 'no'}; first screen: ${a.photoTreatment}; tone words: ${a.tone.join(', ') || 'none found'}`,
  ]
  return `<brand_anchors>\n${lines.join('\n')}\n</brand_anchors>`
}

function vocabBlock(f: Facts, interactions: Array<{ id: string; suits: string[]; description: string }>, own: string[] = []): string {
  const families = Object.entries(LAYOUT_FAMILIES).map(([id, s]) => `${id}${s.suits ? ` (suits ${s.suits.join('/')})` : ''}${s.needsPhotos ? ' [needs photo]' : ''}: ${s.description}`)
  const arche = ARCHETYPES.map(a => `${a.id}${infeasible(a, f) ? ` [CANNOT BE BUILT: ${infeasible(a, f)}]` : ''}: ${a.composition}`)
  const fonts = `serif: ${ALLOWED_FONTS.filter(x => SERIF_CANDIDATES.includes(x)).join(', ')}; sans and others: ${ALLOWED_FONTS.filter(x => !SERIF_CANDIDATES.includes(x)).join(', ')}${own.length ? `; the client's own available faces (also allowed): ${own.join(', ')}` : ''}`
  const inter = interactions.map(i => `${i.id} (suits ${i.suits.join('/') || 'any'}): ${i.description}`)
  return `<vocabulary>\nquality levels: ${QUALITY.join(', ')}\nenergy: ${ENERGY.join(', ')}\nfonts: ${fonts}\n\nlayout families:\n${families.join('\n')}\n\nhero archetypes:\n${arche.join('\n')}\n\nsignature details:\n${inter.join('\n') || '(none)'}\n</vocabulary>`
}

export const knowledgeBlock = (trade: string): string =>
  `<design_knowledge>\n${PRODUCT_RULES}\n\n${PRINCIPLES}\n\n${DESIGN_READ}\n\n${routingText(sectorOfTrade(trade))}\n</design_knowledge>`

export function rivalsBlock(rivals: RivalPattern[]): string {
  const lines = rivals.map(r => `${r.rank}. ${r.name} (${r.domain}${r.rating ? `, rated ${r.rating}${r.reviews ? ` from ${r.reviews} reviews` : ''}` : ''}): ${r.summary}`)
  return `<competitors>\nThe businesses that rank around the client in local search for this trade, in rank order, with their homepages measured by code:\n${lines.join('\n') || '(none measured)'}\n</competitors>`
}

export interface ConceptExtras { variant?: ConceptVariant; rivals?: RivalPattern[]; layout?: Teardown }

export function buildConceptUser(f: Facts, a: BrandAnchors, interactions: Array<{ id: string; suits: string[]; description: string }>, extras: ConceptExtras = {}): string {
  const variant = extras.variant ?? 'base'
  const b = f.business
  const business = `<business>\nName: ${b.name.value}\nTrade: ${b.trade}\nCity: ${b.city}\n</business>`
  const menu = `<fact_menu>\n${factMenu(f).map(menuLine).join('\n')}\n</fact_menu>`
  const photos = `<photo_menu>\n${photoMenu(f).map(photoLine).join('\n') || '(the client has no usable photos)'}\n</photo_menu>`
  const task = '<task>\nWrite the concept brief for this business, following the method and output format. Return the JSON object only.\n</task>'
  const knowledge = variant === 'base' ? [] : [knowledgeBlock(b.trade)]
  const rivals = variant === 'full' ? [rivalsBlock(extras.rivals ?? [])] : []
  const locked = isLocked(variant) ? [clientFontsBlock(a), lockedUsage(), ...(variant === 'designer' && extras.layout ? [layoutBlock(extras.layout)] : [])] : []
  const cf = isLocked(variant) ? clientFonts(a) : { display: null, body: null }
  const own = [cf.display?.name, cf.body?.name].filter((x): x is string => !!x)
  return [business, anchorsBlock(a), ...locked, ...knowledge, ...rivals, menu, photos, vocabBlock(f, interactions, own), task].join('\n\n')
}
