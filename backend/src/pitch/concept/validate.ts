import type { BrandAnchors } from '../brand/anchors'
import { ARCHETYPES, archetypeById, infeasible } from '../director/archetypes'
import { LAYOUT_FAMILIES, ONCE_PER_PAGE, isFamily } from '../director/layouts'
import { ALLOWED_FONTS } from '../director/validate'
import { BANNED_FONTS, isSerif } from '../kit/typeScale'
import type { Facts } from '../types'
import { factMenu, photoMenu } from './refs'
import type { ConceptBrief, ConceptSection } from './schema'

// Code checks on a concept brief. Returns a list of problems in plain words (empty = valid); the caller feeds
// them back to the model for one repair round. Nothing here judges taste; it checks that the brief is
// buildable, true to Facts and honest about leaving the client's brand.

export interface ConceptContext { facts: Facts; anchors: BrandAnchors; interactions: string[] }

const HIGHLIGHT = /^(credential|team|offer|differentiator|founded)/
const minBodyFacts = 8

function sectionProblems(c: ConceptBrief, x: ConceptContext): string[] {
  const refs = new Set(factMenu(x.facts).map(m => m.ref))
  const photos = new Set(photoMenu(x.facts).map(p => p.ref))
  const out: string[] = []
  const usedPhotos = new Set<string>()
  for (const s of c.sections) {
    for (const f of s.facts) if (!refs.has(f)) out.push(`section "${s.id}" binds "${f}", which is not in the fact menu`)
    if (s.photo !== null) {
      if (!photos.has(s.photo)) out.push(`section "${s.id}" uses photo "${s.photo}", which does not exist`)
      else if (usedPhotos.has(s.photo)) out.push(`photo "${s.photo}" is used by more than one section; each photo appears once`)
      usedPhotos.add(s.photo)
    }
  }
  const ids = c.sections.map(s => s.id)
  if (new Set(ids).size !== ids.length) out.push('section ids must be unique')
  return out
}

function orderProblems(c: ConceptBrief, x: ConceptContext): string[] {
  const out: string[] = []
  const first = c.sections[0], last = c.sections[c.sections.length - 1]
  if (first.kind !== 'hero') out.push('the first section must be the hero')
  if (last.kind !== 'contact') out.push('the last section must be contact')
  if (x.facts.phone && !last.facts.includes('phone')) out.push('the contact section must bind "phone"; the one action is the phone number')
  if (x.facts.phone && !first.facts.includes('phone')) out.push('the hero must bind "phone"')
  const kinds = c.sections.map(s => s.kind)
  for (const k of ['hero', 'services', 'reviews', 'areas', 'contact', 'proof', 'faq'] as const) {
    if (kinds.filter(y => y === k).length > 1) out.push(`section kind "${k}" appears more than once`)
  }
  return out
}

// A fact shown in two sections reads as a repeat (the same rating twice). Contact facts may close the page as well as open it.
const SHARED = new Set(['phone', 'address', 'hours'])
function repeatProblems(c: ConceptBrief): string[] {
  const seen = new Map<string, string>()
  const out: string[] = []
  for (const s of c.sections) for (const r of new Set(s.facts)) {
    if (SHARED.has(r)) continue
    const first = seen.get(r)
    if (first) out.push(`"${r}" is used in sections "${first}" and "${s.id}"; each fact appears in one section only`)
    else seen.set(r, s.id)
  }
  return out
}

function layoutProblems(c: ConceptBrief): string[] {
  const out: string[] = []
  c.sections.forEach((s, i) => {
    if (!isFamily(s.layoutFamily)) { out.push(`section "${s.id}" layoutFamily "${s.layoutFamily}" is not one of: ${Object.keys(LAYOUT_FAMILIES).join(', ')}`); return }
    const spec = LAYOUT_FAMILIES[s.layoutFamily]
    if (spec.suits && !spec.suits.includes(s.kind)) out.push(`section "${s.id}" uses "${s.layoutFamily}", which suits ${spec.suits.join(', ')}, not ${s.kind}`)
    if (spec.needsPhotos && s.photo === null) out.push(`section "${s.id}" uses "${s.layoutFamily}", which needs a photo`)
    if (i > 0 && c.sections[i - 1].layoutFamily === s.layoutFamily) out.push(`sections "${c.sections[i - 1].id}" and "${s.id}" are neighbours with the same layout family`)
  })
  for (const fam of ONCE_PER_PAGE) if (c.sections.filter(s => s.layoutFamily === fam).length > 1) out.push(`layout family "${fam}" may be used once per page`)
  return out
}

function heroProblems(c: ConceptBrief, x: ConceptContext): string[] {
  const a = archetypeById(c.heroArchetype)
  if (!a) return [`heroArchetype "${c.heroArchetype}" is not one of: ${ARCHETYPES.map(y => y.id).join(', ')}`]
  const why = infeasible(a, x.facts)
  const hero = c.sections[0]
  const out = why ? [`hero archetype "${a.id}" cannot be built: ${why}`] : []
  if (a.photo !== 'none' && hero.photo === null) out.push(`hero archetype "${a.id}" needs a photo on the hero section`)
  if (a.photo === 'none' && hero.photo !== null) out.push(`hero archetype "${a.id}" has no photo; set the hero photo to null`)
  return out
}

function typeProblems(c: ConceptBrief): string[] {
  const out: string[] = []
  for (const f of c.fontPair) {
    if (!ALLOWED_FONTS.includes(f)) out.push(`font "${f}" is not in the allowed list: ${ALLOWED_FONTS.join(', ')}`)
    if (BANNED_FONTS.includes(f.toLowerCase())) out.push(`font "${f}" is banned`)
  }
  if (c.fontPair[0] && (isSerif(c.fontPair[0]) !== (c.typeCharacter === 'serif'))) out.push(`typeCharacter "${c.typeCharacter}" does not match the display font "${c.fontPair[0]}"`)
  return out
}

// Leaving a brand anchor is allowed with a reason; leaving it silently is not.
function anchorProblems(c: ConceptBrief, a: BrandAnchors): string[] {
  const said = new Set(c.departures.map(d => d.anchor))
  const need = (anchor: string, left: boolean, what: string): string[] => (left && !said.has(anchor as never) ? [`${what}; add a departure for "${anchor}" with a reason, or follow the client`] : [])
  const whiteLogo = a.wordmark.logoOnDark && c.wordmark === 'logo-image' && c.ground === 'light' ? ['the logo file is the white variant and the ground is light, so it would be invisible; set the wordmark as text or use a dark ground'] : []
  return [
    ...whiteLogo,
    ...need('ground', c.ground !== a.ground, `the client's ground is ${a.ground} and the concept is ${c.ground}`),
    ...need('accent', a.accentHex !== null && c.accentUse === 'none', `the client has an accent colour ${a.accentHex} and the concept drops it`),
    ...need('typeface', c.typeCharacter !== (a.serifDisplay ? 'serif' : 'sans'), `the client's display face is ${a.serifDisplay ? 'serif' : 'sans'}`),
    ...need('wordmark', !!a.wordmark.imageUrl && !a.wordmark.logoOnDark && c.wordmark === 'text', 'the client has a logo image and the concept sets the name as text'),
  ]
}

function coverageProblems(c: ConceptBrief, x: ConceptContext): string[] {
  const menu = factMenu(x.facts)
  const bound = new Set(c.sections.flatMap(s => s.facts))
  const out: string[] = []
  if (bound.size < Math.min(minBodyFacts, menu.length)) out.push(`the page binds only ${bound.size} distinct facts; use at least ${Math.min(minBodyFacts, menu.length)}`)
  if (menu.some(m => HIGHLIGHT.test(m.ref)) && ![...bound].some(r => HIGHLIGHT.test(r))) out.push('the facts include credentials, team, offers or a founding year, and no section uses one; proof sells')
  if (x.facts.reviews.length && !c.sections.some(s => s.facts.some(r => r.startsWith('review:')))) out.push('the client has reviews and no section shows one')
  if (c.signature.some(id => !x.interactions.includes(id))) out.push(`signature ids must be from: ${x.interactions.join(', ')}`)
  return out
}

// A number in the concept text must be a number the facts carry.
function inventedNumbers(c: ConceptBrief, x: ConceptContext): string[] {
  const known = factMenu(x.facts).map(m => m.text).join(' ').replace(/[^\d]+/g, ' ')
  const text = [c.instantImpression, c.concept, ...c.sections.flatMap((s: ConceptSection) => [s.purpose, s.note])].join(' ')
  const nums = (text.match(/\d[\d,]*/g) ?? []).map(n => n.replace(/,/g, '')).filter(n => n.length >= 2)
  return [...new Set(nums)].filter(n => !known.split(' ').some(k => k.replace(/,/g, '') === n)).map(n => `the text uses the number ${n}, which is not in the facts`)
}

export function validateConcept(c: ConceptBrief, x: ConceptContext): string[] {
  return [...sectionProblems(c, x), ...orderProblems(c, x), ...repeatProblems(c), ...layoutProblems(c), ...heroProblems(c, x),
    ...typeProblems(c), ...anchorProblems(c, x.anchors), ...coverageProblems(c, x), ...inventedNumbers(c, x)]
}
