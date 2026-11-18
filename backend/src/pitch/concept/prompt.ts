import type { BrandAnchors } from '../brand/anchors'
import { ARCHETYPES, infeasible } from '../director/archetypes'
import { LAYOUT_FAMILIES } from '../director/layouts'
import { ALLOWED_FONTS } from '../director/validate'
import { SERIF_CANDIDATES } from '../kit/typeScale'
import type { Facts } from '../types'
import { factMenu, menuLine, photoLine, photoMenu } from './refs'
import { ENERGY, QUALITY } from './schema'

// The concept prompt. One Opus call writes the idea of the page before any layout exists. The model chooses;
// validate.ts checks. The reasons are in the text because the model follows a rule better when it knows why.

const ROLE = `<role>
You are the art director for a one-page visual pitch for a small local business. The business already has a website. Your page is shown to its owner as a proposal: "this is how your business could look". It has to look better than their current homepage at first sight, and it has to be unmistakably theirs.
</role>`

const SCOPE = `<scope>
This is a pitch page, not a rebuilt website. It has no navigation menu, no forms, no booking links and no shop. The single action on the page is the business's phone number. Why: the owner is judging the look and the story, and every extra path dilutes both.
It is read on a phone first, then on a desktop. The first screen must make its impression in about three seconds.
</scope>`

const METHOD = `<method>
1. Read the brand anchors: they are what the client's own site already says about itself (ground, text and accent colours, type character, logo, how photographic it is, tone). Elevate them. Departing from an anchor is allowed only with a stated reason in "departures"; an unexplained departure is rejected. Why: a pitch that throws the brand away looks like a stranger's work, which is what failed before.
2. Write the instantImpression: what a visitor should feel and understand in three seconds, in one sentence, concrete to this business.
3. Choose the quality level and the energy that fit this business and its anchors. Write ONE concept sentence: the single idea that every section serves. Not a slogan; a design idea ("a calm clinical white page where each treatment is set like a catalogue entry").
4. Order the sections by persuasion: who this is for and why it is credible first, what they get, the proof, then the phone. Each section has a purpose (what it makes the visitor believe or do), the facts it uses (refs from the fact menu only), at most one photo (refs from the photo menu), a layout family and a composition note.
5. Use proof. Credentials, the team, the founding year and the differentiators are what an owner is proud of and what a competitor's page lacks; use the strongest of them. Use a review if there is one. Never invent a fact, a number, a name or a service; use only the refs.
6. Pick the type pair from the allowed fonts to match the anchors' type character, a hero archetype the facts and photos can feed, and up to two signature details from the interaction list (or none).
</method>`

const FORMAT = `<output_format>
Return one JSON object, nothing else:
{ instantImpression, quality, energy, tone: [1-3 words], concept, ground: "light"|"dark", accentUse: "actions-only"|"highlights"|"none",
  typeCharacter: "serif"|"sans", fontPair: [display, body?], wordmark: "logo-image"|"text", heroArchetype: <archetype id>,
  sections: [{ id: lower-case-hyphen, kind, purpose, facts: [refs], photo: <photo ref or null>, layoutFamily, note: 40+ characters on columns, alignment, density and what sits where }],
  signature: [interaction ids], departures: [{ anchor: ground|text|action|accent|typeface|wordmark|photoTreatment, reason }] }
Sections are the body only: 4 to 6 of them, the first kind "hero", the last kind "contact". Allowed kinds: hero, proof, services, reviews, areas, about, gallery, contact, faq. The header and footer are added by code.
Rules the code enforces: the hero and the contact section both bind "phone"; each photo is used once; neighbouring sections use different layout families; "full-bleed", "colour-bands" and "oversized-type" at most once; a family that needs photos gets a photo; numbers in your text must be in the facts.
</output_format>`

export const CONCEPT_SYSTEM = [ROLE, SCOPE, METHOD, FORMAT].join('\n\n')

function anchorsBlock(a: BrandAnchors): string {
  const lines = [
    `ground: ${a.ground} (${a.groundHex}); text: ${a.textHex ?? 'unknown'}; action (buttons): ${a.actionHex ?? 'none'}; accent: ${a.accentHex ?? 'none (monochrome brand)'}`,
    `display face: ${a.displayFamily ?? 'unknown'} (${a.serifDisplay ? 'serif' : 'sans'}); body face: ${a.bodyFamily ?? 'unknown'}`,
    `logo image: ${a.wordmark.imageUrl ? (a.wordmark.logoOnDark ? 'yes, but it is the white variant: it only shows on a dark or photo ground, so on a light ground set the name as text' : 'yes') : 'no'}; first screen: ${a.photoTreatment}; tone words: ${a.tone.join(', ') || 'none found'}`,
  ]
  return `<brand_anchors>\n${lines.join('\n')}\n</brand_anchors>`
}

function vocabBlock(f: Facts, interactions: Array<{ id: string; suits: string[]; description: string }>): string {
  const families = Object.entries(LAYOUT_FAMILIES).map(([id, s]) => `${id}${s.suits ? ` (suits ${s.suits.join('/')})` : ''}${s.needsPhotos ? ' [needs photo]' : ''}: ${s.description}`)
  const arche = ARCHETYPES.map(a => `${a.id}${infeasible(a, f) ? ` [CANNOT BE BUILT: ${infeasible(a, f)}]` : ''}: ${a.composition}`)
  const fonts = `serif: ${ALLOWED_FONTS.filter(x => SERIF_CANDIDATES.includes(x)).join(', ')}; sans and others: ${ALLOWED_FONTS.filter(x => !SERIF_CANDIDATES.includes(x)).join(', ')}`
  const inter = interactions.map(i => `${i.id} (suits ${i.suits.join('/') || 'any'}): ${i.description}`)
  return `<vocabulary>\nquality levels: ${QUALITY.join(', ')}\nenergy: ${ENERGY.join(', ')}\nfonts: ${fonts}\n\nlayout families:\n${families.join('\n')}\n\nhero archetypes:\n${arche.join('\n')}\n\nsignature details:\n${inter.join('\n') || '(none)'}\n</vocabulary>`
}

export function buildConceptUser(f: Facts, a: BrandAnchors, interactions: Array<{ id: string; suits: string[]; description: string }>): string {
  const b = f.business
  const business = `<business>\nName: ${b.name.value}\nTrade: ${b.trade}\nCity: ${b.city}\n</business>`
  const menu = `<fact_menu>\n${factMenu(f).map(menuLine).join('\n')}\n</fact_menu>`
  const photos = `<photo_menu>\n${photoMenu(f).map(photoLine).join('\n') || '(the client has no usable photos)'}\n</photo_menu>`
  const task = '<task>\nWrite the concept brief for this business, following the method and output format. Return the JSON object only.\n</task>'
  return [business, anchorsBlock(a), menu, photos, vocabBlock(f, interactions), task].join('\n\n')
}
