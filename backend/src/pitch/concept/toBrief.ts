import type { BrandAnchors } from '../brand/anchors'
import { archetypeById } from '../director/archetypes'
import type { DesignBrief, Facts, LedgerRowSchema, SectionMapRow, Tier } from '../types'
import type { z } from 'zod'
import { photoMenu } from './refs'
import type { ConceptBrief, ConceptSection } from './schema'

// Concept brief -> the DesignBrief the builder already reads. Pure code. The builder keeps its checks, repair loop
// and QA; what changes is where the brief comes from (a concept bound to real facts and photos, not a reference pick).

type Ledger = z.infer<typeof LedgerRowSchema>
export interface InteractionSpec { id: string; suits: string[] }

const SINGLE: Record<string, string> = { phone: 'phone', address: 'address', hours: 'hours', tagline: 'tagline', license: 'license', rating: 'rating', founded: 'highlights.founded' }
const LIST: Record<string, string> = {
  service: 'services', review: 'reviews', area: 'areas', credential: 'highlights.credentials', team: 'highlights.team',
  offer: 'highlights.offers', differentiator: 'highlights.differentiators',
}

// "service:0", "service:3" -> "services#0,3"; "rating" also needs the review count.
export function refsToKeys(refs: string[]): string[] {
  const lists = new Map<string, number[]>()
  const keys: string[] = []
  for (const r of refs) {
    const [kind, i] = r.split(':')
    if (SINGLE[kind]) { keys.push(SINGLE[kind]); if (kind === 'rating') keys.push('reviewCount') } else if (LIST[kind] && i !== undefined) lists.set(LIST[kind], [...(lists.get(LIST[kind]) ?? []), Number(i)])
  }
  for (const [key, idx] of lists) keys.push(`${key}#${[...new Set(idx)].sort((a, b) => a - b).join(',')}`)
  return [...new Set(keys)]
}

const LEDGER_KEYS: Record<string, RegExp> = {
  services: /service|h3|heading/i, reviews: /review/i, contact: /phone|tel:|contact|address|schema|json-ld/i, about: /about|credential|team/i,
}

// On-page ledger rows go to the section they concern; whatever matches no section goes to the hero, which is built first.
function ledgerFor(rows: Ledger[], sections: ConceptSection[]): Map<string, number[]> {
  const out = new Map(sections.map(s => [s.id, [] as number[]]))
  for (const l of rows.filter(x => x.scope === 'On-page')) {
    const target = sections.find(s => LEDGER_KEYS[s.kind]?.test(`${l.finding} ${l.where}`)) ?? sections[0]
    out.get(target.id)?.push(l.id)
  }
  return out
}

// Each signature detail goes to the first section it suits; page-level ones (the sticky call bar) go on the contact section.
function assignInteractions(c: ConceptBrief, specs: InteractionSpec[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const id of c.signature) {
    const spec = specs.find(s => s.id === id)
    // The hero is built first, in its own call with the header, so a signature detail goes to a later section when one suits it.
    const suits = (s: ConceptSection): boolean => !out.has(s.id) && (!spec?.suits.length || spec.suits.includes(s.kind))
    const target = c.sections.find(s => s.kind !== 'hero' && suits(s)) ?? c.sections.find(suits) ?? c.sections[c.sections.length - 1]
    if (!out.has(target.id)) out.set(target.id, id)
  }
  return out
}

const PADDING: Record<string, SectionMapRow['padding']> = { hero: 'airy', contact: 'airy' }

export interface ToBriefInput { concept: ConceptBrief; facts: Facts; anchors: BrandAnchors; brandId: string; ledger: Ledger[]; interactions: InteractionSpec[] }

function bodyRows(i: ToBriefInput): SectionMapRow[] {
  const photos = new Map(photoMenu(i.facts).map(p => [p.ref, p.photo.url]))
  const ledger = ledgerFor(i.ledger, i.concept.sections)
  const inter = assignInteractions(i.concept, i.interactions)
  return i.concept.sections.map(s => ({
    id: s.id, kind: s.kind, referenceId: i.brandId, referenceMove: `${s.purpose} ${s.note}`,
    ledgerRows: ledger.get(s.id) ?? [], facts: refsToKeys(s.facts).length ? refsToKeys(s.facts) : ['business.name'],
    ...(inter.has(s.id) ? { interaction: inter.get(s.id) } : {}),
    layout: `${s.layoutFamily} | ${s.note}`, ...(PADDING[s.kind] ? { padding: PADDING[s.kind] } : {}),
    ...(s.photo && photos.get(s.photo) ? { photoUrls: [photos.get(s.photo) as string] } : {}),
  }))
}

function edgeRows(i: ToBriefInput): { header: SectionMapRow; footer: SectionMapRow } {
  const logo = i.concept.wordmark === 'logo-image' ? "the client's logo image" : 'the business name set as a text wordmark in the display face'
  return {
    header: { id: 'header', kind: 'header', referenceId: i.brandId, referenceMove: `A thin bar: ${logo} at the text edge and the phone number as a tel link at the right. No menu, no buttons.`, ledgerRows: [], facts: ['business.name', 'phone'], layout: 'bar | one thin full-width bar, wordmark left on the text edge, phone right as a plain tel link, no navigation' },
    footer: { id: 'footer', kind: 'footer', referenceId: i.brandId, referenceMove: 'Close quietly: the name and the social icon slot only. The contact section already carries the phone, address and hours, so the footer never repeats them.', ledgerRows: [], facts: ['business.name', 'socials'], layout: 'footer-columns | two short columns on the text edge: the business name left and compact square social icon buttons right, small type, nothing else' },
  }
}

export function conceptToBrief(i: ToBriefInput): DesignBrief {
  const c = i.concept
  const arche = archetypeById(c.heroArchetype)
  const tier: Tier = i.facts.photos.hero ? 'A' : 'C'
  const { header, footer } = edgeRows(i)
  const a = i.anchors
  return {
    tier,
    references: [{ id: i.brandId, why: "the client's own homepage proportions and colours, elevated by the concept", outsideTrade: false }],
    lead: `${c.instantImpression} Concept: ${c.concept}`,
    heroPattern: arche?.composition ?? c.heroArchetype,
    fontPair: c.fontPair,
    paletteNote: `The client's own brand: ground ${a.groundHex}, text ${a.textHex ?? 'n/a'}, buttons ${a.actionHex ?? 'n/a'}, accent ${a.accentHex ?? 'none'}; concept ground ${c.ground}, accent used for ${c.accentUse}. Quality level ${c.quality}, ${c.energy} energy, tone ${c.tone.join(', ')}.`,
    sections: [header, ...bodyRows(i), footer],
    spectacle: null,
    heroArchetype: `${c.heroArchetype}: ${c.sections[0].note}`,
    rhythm: `${c.sections.map(s => `${s.id} (${s.layoutFamily})`).join(' > ')}; ${c.energy} energy.`,
    ...((a.accentHex ?? a.actionHex) ? { accentHex: (a.accentHex ?? a.actionHex as string).toUpperCase() } : {}),
  }
}
