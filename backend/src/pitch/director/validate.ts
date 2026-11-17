import type { DesignBrief, Facts, SectionMapRow, Teardown, Tier } from '../types'
import type { LedgerRow } from '../../lib/seoFacts'
import { BANNED_FONTS, SANS_CANDIDATES, SERIF_CANDIDATES } from '../kit/typeScale'
import { hasAnyPhoto, hasFact, hasHeroPhoto, isFactKey } from './facts'
import { outsideTrade, recentIds } from './library'
import { diversityProblems, photoFamilyProblems } from './layoutRules'
import { validateArt } from './validateArt'

// Code checks on a director brief (card C3). Each check returns plain-English
// problems; the director sends them back to the model for one repair round.

export interface InteractionInfo { id: string; suits: string[]; spectacle: boolean; needsPhotos: boolean }

export interface ValidationContext {
  facts: Facts
  ledger: LedgerRow[]
  tier: Tier
  trade: string
  library: Teardown[]
  interactions: InteractionInfo[]
  recent: DesignBrief[]
  shortlist?: string[]
  offeredArchetypes?: string[]
  siteColors?: string[]
}

// Faces outside the skill's candidate list that already shipped on kit-linted pages (v3, C0).
export const KIT_EXTRA_FONTS = ['Archivo', 'JetBrains Mono', 'Big Shoulders Display']
export const ALLOWED_FONTS = [...SANS_CANDIDATES, ...SERIF_CANDIDATES, ...KIT_EXTRA_FONTS]

// Words that make a hero photo-led; banned when the client has no hero photo.
const PHOTO_LED = /photo|image|video|picture|imagery|portrait|still life|slider/i
const MIN_MOVE = 20

type Check = (b: DesignBrief, c: ValidationContext) => string[]

const checkReferenceSet: Check = (b, c) => {
  const out: string[] = []
  const ids = b.references.map(r => r.id)
  if (ids[0] === ids[1]) out.push(`the two references must differ (both are "${ids[0]}")`)
  for (const id of ids) {
    const t = c.library.find(r => r.id === id)
    if (!t) { out.push(`reference "${id}" is not in the library`); continue }
    if (c.shortlist && !c.shortlist.includes(id)) out.push(`reference "${id}" was not on the shortlist`)
    if (t.needsPhotos && !hasHeroPhoto(c.facts)) out.push(`reference "${id}" needs photos but the client has no hero photo`)
    if (recentIds(c.recent).has(id)) out.push(`reference "${id}" was used by a recent ${c.trade} brief; pick another`)
  }
  return out
}

const checkOutside: Check = (b, c) => {
  const out: string[] = []
  const known = b.references.map(r => ({ r, t: c.library.find(x => x.id === r.id) })).filter(x => x.t)
  for (const { r, t } of known) {
    if (t && r.outsideTrade !== outsideTrade(t, c.trade)) out.push(`reference "${r.id}" outsideTrade should be ${outsideTrade(t, c.trade)}`)
  }
  if (known.length === 2 && !known.some(({ t }) => t && outsideTrade(t, c.trade))) out.push(`at least one reference must come from outside the ${c.trade} trade`)
  if (b.references.some(r => r.why.trim().length < MIN_MOVE)) out.push('every reference needs a concrete reason (why) of at least 20 characters')
  return out
}

const checkFonts: Check = (b) => {
  const out: string[] = []
  const lower = b.fontPair.map(f => f.trim().toLowerCase())
  if (new Set(lower).size !== lower.length) out.push('fontPair repeats a family; use one entry for a single family')
  for (const f of b.fontPair) {
    if (BANNED_FONTS.includes(f.trim().toLowerCase())) out.push(`font "${f}" is banned as an identity face`)
    else if (!ALLOWED_FONTS.some(a => a.toLowerCase() === f.trim().toLowerCase())) out.push(`font "${f}" is not in the kit list (${ALLOWED_FONTS.join(', ')})`)
  }
  return out
}

const checkOrder: Check = (b) => {
  const out: string[] = []
  const kinds = b.sections.map(s => s.kind)
  if (kinds[0] !== 'header') out.push(`the first section must be the header (got ${kinds[0]})`)
  if (kinds[1] !== 'hero') out.push(`the second section must be the hero (got ${kinds[1]})`)
  if (kinds[kinds.length - 1] !== 'footer') out.push(`the last section must be the footer (got ${kinds[kinds.length - 1]})`)
  for (const k of ['header', 'hero', 'footer'] as const) {
    const n = kinds.filter(x => x === k).length
    if (n > 1) out.push(`${n} ${k} sections; exactly one allowed`)
  }
  if (!kinds.includes('contact')) out.push('no contact section; the page needs one')
  const ids = b.sections.map(s => s.id)
  for (const id of new Set(ids)) if (ids.filter(x => x === id).length > 1) out.push(`section id "${id}" is used twice`)
  return out
}

// Kinds that cannot exist without one specific fact.
const KIND_NEEDS: Partial<Record<SectionMapRow['kind'], { key: string; label: string }>> = {
  reviews: { key: 'reviews', label: 'Facts has no reviews' },
  gallery: { key: 'photos.supporting', label: 'Facts has no supporting photos' },
  areas: { key: 'areas', label: 'Facts has no service areas' },
  services: { key: 'services', label: 'Facts has no services' },
}

function sectionFactProblems(s: SectionMapRow, f: Facts): string[] {
  const out: string[] = []
  for (const k of s.facts) {
    if (!isFactKey(k)) out.push(`section "${s.id}": fact key "${k}" does not exist in Facts`)
    else if (!hasFact(f, k)) out.push(`section "${s.id}": fact "${k}" is empty for this client`)
  }
  if (!s.facts.some(k => isFactKey(k) && hasFact(f, k))) out.push(`section "${s.id}" (${s.kind}) has no non-empty facts; drop it or feed it real facts`)
  const need = KIND_NEEDS[s.kind]
  if (need && !(isFactKey(need.key) && hasFact(f, need.key))) out.push(`${s.kind} section "${s.id}" but ${need.label}; remove the section`)
  else if (need && !s.facts.includes(need.key)) out.push(`${s.kind} section "${s.id}" must list "${need.key}" in its facts`)
  if (s.kind === 'gallery' && f.photos.supporting.length < 2) out.push(`gallery section "${s.id}" needs at least 2 supporting photos (have ${f.photos.supporting.length})`)
  return out
}

const checkFacts: Check = (b, c) => b.sections.flatMap(s => sectionFactProblems(s, c.facts))

const checkLedger: Check = (b, c) => {
  const out: string[] = []
  const known = new Set(c.ledger.map(r => r.id))
  const carried = new Set(b.sections.flatMap(s => s.ledgerRows))
  for (const s of b.sections) for (const id of s.ledgerRows) if (!known.has(id)) out.push(`section "${s.id}" carries ledger row ${id}, which does not exist`)
  for (const r of c.ledger.filter(x => x.scope === 'On-page')) {
    if (!carried.has(r.id)) out.push(`On-page ledger row ${r.id} ("${r.finding}") is not carried by any section`)
  }
  return out
}

const checkMoves: Check = (b) => {
  const out: string[] = []
  const ids = b.references.map(r => r.id)
  for (const s of b.sections) {
    if (!ids.includes(s.referenceId)) out.push(`section "${s.id}" names reference "${s.referenceId}", which is not one of the two chosen references`)
    if (s.referenceMove.trim().length < MIN_MOVE) out.push(`section "${s.id}" referenceMove is too vague; name the specific move it adapts`)
  }
  return out
}

function interactionProblems(s: SectionMapRow, c: ValidationContext): string[] {
  if (!s.interaction) return []
  const i = c.interactions.find(x => x.id === s.interaction)
  if (!i) return [`section "${s.id}" uses interaction "${s.interaction}", which is not in the library`]
  const out: string[] = []
  if (!i.suits.includes(s.kind)) out.push(`interaction "${i.id}" does not suit a ${s.kind} section (suits ${i.suits.join(', ')})`)
  if (i.needsPhotos && !hasAnyPhoto(c.facts)) out.push(`interaction "${i.id}" needs photos but the client has none`)
  return out
}

const checkInteractions: Check = (b, c) => b.sections.flatMap(s => interactionProblems(s, c))

// Tier A and B pages carry one library interaction: the rubric's motion criterion
// needs its script and CSS. Tier C has no such requirement.
const checkInteractionCount: Check = (b) => {
  if (b.tier === 'C') return []
  const n = b.sections.filter(s => s.interaction).length
  return n === 1 ? [] : [`tier ${b.tier} needs exactly one library interaction on one section (found ${n})`]
}

const checkSpectacle: Check = (b, c) => {
  const out: string[] = []
  const isSpectacle = (id: string) => c.interactions.find(i => i.id === id)?.spectacle === true
  const used = b.sections.map(s => s.interaction).filter((x): x is string => !!x && isSpectacle(x))
  const all = new Set([...used, ...(b.spectacle ? [b.spectacle] : [])])
  if (all.size > 1) out.push(`${all.size} spectacle interactions (${[...all].join(', ')}); at most one per page`)
  if (b.spectacle && !c.interactions.some(i => i.id === b.spectacle)) out.push(`spectacle "${b.spectacle}" is not in the interaction library`)
  else if (b.spectacle && !isSpectacle(b.spectacle)) out.push(`spectacle "${b.spectacle}" is not a spectacle interaction`)
  else if (b.spectacle && !used.includes(b.spectacle)) out.push(`spectacle "${b.spectacle}" is not placed in any section`)
  if (!b.spectacle && used.length > 0) out.push(`sections use spectacle "${used[0]}" but brief.spectacle is null`)
  return out
}

// The banned default: split hero -> card grid -> tabs -> FAQ cards -> booking card.
export function skeletonMarkers(b: DesignBrief): string[] {
  const m: string[] = []
  if (/split/i.test(b.heroPattern)) m.push('split hero')
  if (b.sections.some(s => s.kind === 'services' && /card|grid|bento|tile/i.test(s.referenceMove))) m.push('card grid')
  if (b.sections.some(s => /\btabs?\b/i.test(s.referenceMove) || s.interaction === 'service-tab-rail')) m.push('tabs')
  if (b.sections.some(s => s.kind === 'faq' && /card/i.test(s.referenceMove))) m.push('FAQ cards')
  if (b.sections.some(s => s.kind === 'contact' && /card|booking/i.test(s.referenceMove))) m.push('booking card')
  return m
}

const checkSkeleton: Check = (b, c) => {
  const m = skeletonMarkers(b)
  if (m.length < 3) return []
  const allowed = b.references.some(r => c.library.find(t => t.id === r.id)?.usesDefaultSkeleton)
  return allowed ? [] : [`the section map follows the default skeleton (${m.join(', ')}) and neither reference uses it`]
}

const checkTier: Check = (b, c) => {
  const out: string[] = []
  if (b.tier !== c.tier) out.push(`brief tier ${b.tier} does not match the client's tier ${c.tier}`)
  if (b.tier === 'A' && !hasHeroPhoto(c.facts)) out.push('tier A needs a hero photo and the client has none')
  if (!hasHeroPhoto(c.facts) && PHOTO_LED.test(b.heroPattern)) out.push(`hero pattern "${b.heroPattern}" is photo-led but the client has no hero photo; use a type-led hero`)
  return out
}

const checkArt: Check = (b, c) => validateArt(b, c)

// Contact, services and footer may not repeat (TT3); photo families need own photos.
const checkDiversity: Check = (b, c) => diversityProblems(b, c.recent)
const checkFamilyPhotos: Check = (b, c) => photoFamilyProblems(b, hasAnyPhoto(c.facts))

const CHECKS: readonly Check[] = [checkReferenceSet, checkOutside, checkFonts, checkOrder, checkFacts, checkLedger, checkMoves, checkInteractions, checkInteractionCount, checkSpectacle, checkSkeleton, checkTier, checkArt, checkDiversity, checkFamilyPhotos]

export function validateBrief(b: DesignBrief, c: ValidationContext): string[] {
  return CHECKS.flatMap(check => check(b, c))
}
