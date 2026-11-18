import { json } from '../ai/pitchJson'
import type { JsonOptions } from '../ai/pitchJson'
import { DesignBrief, DesignInput } from './types'
import type { Facts, Teardown, Tier, TrailEntry } from './types'
import { loadInteractions } from './kit/interactions'
import { hasAnyPhoto, hasHeroPhoto, tierFor } from './director/facts'
import { loadReferences, outsideTrade, recentIds, shortlist } from './director/library'
import { autoSelect, profileOf } from './autoRefs/select'
import type { Shortlist } from './director/library'
import { offerArchetypes } from './director/archetypes'
import type { ArchetypeOffer } from './director/archetypes'
import { layoutSignature } from './director/layouts'
import { recentContactFamilies } from './director/layoutRules'
import { seedOf } from './director/seed'
import { DIRECTOR_SYSTEM, DirectorReply, directorUser, repairUser } from './director/prompt'
import type { PromptInput } from './director/prompt'
import { validateBrief } from './director/validate'
import type { InteractionInfo, ValidationContext } from './director/validate'
import { accentSources } from './director/validateArt'

// Card C3 + R2: skill phases 2-4 unattended. Code shortlists references and
// hero archetypes, the strong model picks and writes the section map with a
// layout per section, code validates the brief (including difference from the
// trade's recent briefs) and allows one repair round. Every decision is a TrailEntry.

export { validateBrief, skeletonMarkers } from './director/validate'
export type { ValidationContext, InteractionInfo } from './director/validate'

export const STAGE = 'director'

// recentBriefs: the last briefs of this trade. domain seeds tie-breaks (defaults to
// the Facts domain). siteColors: the old site's colours, offered only as a fallback accent.
export interface DirectorContext { trade: string; city: string; recentBriefs?: DesignBrief[]; tier?: Tier; domain?: string; siteColors?: string[] }
// autoSelect: code picks the references (autoRefs/select.ts) and the model chooses only among those.
export interface DirectorOptions { library?: Teardown[]; interactions?: LibraryInteraction[]; json?: JsonOptions; autoSelect?: boolean }
export type LibraryInteraction = InteractionInfo & { description: string }

export class DirectorError extends Error {
  constructor(message: string, public readonly problems: string[], public readonly trail: TrailEntry[]) {
    super(message)
    this.name = 'DirectorError'
  }
}

const entry = (kind: TrailEntry['kind'], message: string, data?: Record<string, unknown>): TrailEntry =>
  ({ stage: STAGE, at: new Date().toISOString(), kind, message, ...(data ? { data } : {}) })

export function libraryInteractions(): LibraryInteraction[] {
  return loadInteractions().map(i => ({ id: i.id, suits: i.suits, spectacle: i.spectacle, needsPhotos: i.needsPhotos, description: i.description.slice(0, 220) }))
}

const usable = (all: LibraryInteraction[], facts: Facts): LibraryInteraction[] =>
  all.filter(i => !i.needsPhotos || hasAnyPhoto(facts))

function toBrief(r: DirectorReply, tier: Tier, library: Teardown[], trade: string): DesignBrief {
  const references = r.references.map(x => {
    const t = library.find(l => l.id === x.id)
    return { id: x.id, why: x.why, outsideTrade: t ? outsideTrade(t, trade) : true }
  })
  return {
    tier, references, lead: r.lead, heroPattern: r.heroPattern, fontPair: r.fontPair, paletteNote: r.paletteNote, sections: r.sections,
    spectacle: r.spectacle, heroArchetype: r.heroArchetype, rhythm: r.rhythm, accentHex: r.accentHex.toUpperCase(),
  }
}

function autoShortlist(library: Teardown[], facts: Facts, tier: Tier, seed: string, recent: DesignBrief[]): Shortlist {
  const r = autoSelect(library, profileOf(facts, tier, String(seed)), recentIds(recent))
  return { picked: r.picked.map(s => s.ref), dropped: r.dropped }
}

function shortlistEntries(sl: Shortlist, offer: ArchetypeOffer, trade: string): TrailEntry[] {
  const drops = sl.dropped.map(d => entry('drop', `reference ${d.id} left out: ${d.reason}`, { id: d.id }))
  const archDrops = offer.dropped.map(d => entry('drop', `archetype ${d.id} not offered: ${d.reason}`, { id: d.id }))
  const ids = sl.picked.map(t => t.id)
  const outside = sl.picked.filter(t => outsideTrade(t, trade)).map(t => t.id)
  return [...drops, ...archDrops,
    entry('decision', `shortlist of ${ids.length}: ${ids.join(', ')}`, { shortlist: ids, outsideTrade: outside }),
    entry('decision', `archetypes offered: ${offer.offered.map(a => a.id).join(', ')}`, { archetypes: offer.offered.map(a => a.id) })]
}

function pickEntry(b: DesignBrief, r: DirectorReply): TrailEntry {
  const refs = b.references.map(x => `${x.id}${x.outsideTrade ? ' (outside trade)' : ''}: ${x.why}`).join(' | ')
  return entry('decision', `picked ${b.references.map(x => x.id).join(' + ')}; archetype "${b.heroArchetype ?? ''}"; fonts ${b.fontPair.join(' + ')}; accent ${b.accentHex ?? ''} from ${r.accentSource} (${r.accentFrom}); spectacle ${b.spectacle ?? 'none'}`,
    { references: refs, lead: b.lead, rhythm: b.rhythm, layoutSignature: layoutSignature(b) })
}

interface Setup { tier: Tier; prompt: PromptInput; vctx: ValidationContext; trail: TrailEntry[]; library: Teardown[] }

function setup(input: DesignInput, ctx: DirectorContext, opts: DirectorOptions): Setup {
  const facts = input.facts, trail: TrailEntry[] = []
  const tier = ctx.tier ?? tierFor(facts)
  const seed = seedOf(ctx.domain ?? facts.business.domain)
  trail.push(entry('decision', `tier ${tier}${ctx.tier ? ' (given)' : ' (derived: hero photo, phone and services)'}; hero photo ${hasHeroPhoto(facts) ? 'yes' : 'no'}; tie-break seed ${seed}`))
  const library = opts.library ?? loadReferences()
  const recent = ctx.recentBriefs ?? []
  const sl = opts.autoSelect ? autoShortlist(library, facts, tier, seed, recent) : shortlist(library, { trade: ctx.trade, tier, hasHeroPhoto: hasHeroPhoto(facts), recent, seed })
  const offer = offerArchetypes(facts, recent, seed)
  trail.push(...shortlistEntries(sl, offer, ctx.trade))
  const interactions = usable(opts.interactions ?? libraryInteractions(), facts)
  const excluded = [...recentIds(recent)].sort()
  const siteColors = ctx.siteColors ?? []
  const recentContacts = recentContactFamilies(recent)
  const prompt: PromptInput = { facts, ledger: input.ledger, tier, trade: ctx.trade, city: ctx.city, shortlist: sl.picked, interactions, excluded, archetypes: offer.offered, siteColors, recentContacts }
  const vctx: ValidationContext = {
    facts, ledger: input.ledger, tier, trade: ctx.trade, library, interactions, recent,
    shortlist: sl.picked.map(t => t.id), offeredArchetypes: offer.offered.map(a => a.id), siteColors,
  }
  return { tier, prompt, vctx, trail, library }
}

// Validator problems plus the one check that needs the reply: the declared accent source.
function problemsOf(b: DesignBrief, r: DirectorReply, c: ValidationContext): string[] {
  const out = validateBrief(b, c)
  const found = b.accentHex ? accentSources(b.accentHex, b, c) : []
  if (found.length > 0 && !found.includes(r.accentSource)) out.push(`accentSource says ${r.accentSource} but ${b.accentHex} matches ${found.join(' and ')}; name the real source`)
  return out
}

export async function direct(raw: DesignInput, ctx: DirectorContext, opts: DirectorOptions = {}): Promise<{ brief: DesignBrief; trail: TrailEntry[] }> {
  const input = DesignInput.parse(raw)
  const s = setup(input, ctx, opts)
  const user = directorUser(s.prompt)
  const ask = (u: string) => json(STAGE, DIRECTOR_SYSTEM, u, DirectorReply, [], opts.json)
  let reply = await ask(user)
  let brief = toBrief(reply, s.tier, s.library, ctx.trade)
  s.trail.push(pickEntry(brief, reply))
  let problems = problemsOf(brief, reply, s.vctx)
  if (problems.length > 0) {
    s.trail.push(entry('round', `brief failed ${problems.length} checks; one repair round`, { problems }))
    reply = await ask(repairUser(user, reply, problems))
    brief = toBrief(reply, s.tier, s.library, ctx.trade)
    s.trail.push(pickEntry(brief, reply))
    problems = problemsOf(brief, reply, s.vctx)
  }
  if (problems.length > 0) {
    s.trail.push(entry('obstacle', `brief still fails ${problems.length} checks after repair`, { problems }))
    throw new DirectorError(`Design director failed validation: ${problems.join('; ')}`, problems, s.trail)
  }
  s.trail.push(entry('decision', `brief valid: ${brief.sections.map(x => x.kind).join(' > ')}; layouts ${layoutSignature(brief).join(' > ')}`))
  return { brief: DesignBrief.parse(brief), trail: s.trail }
}
