import type { DesignBrief, Facts, Teardown } from '../types'
import { clientUrls, doNotSay, photos } from './facts'
import { PAGE_LEVEL, snippet } from './snippets'
import type { LedgerRow, Row } from './types'

// Data blocks of the builder prompts, each wrapped in its XML tag. Deterministic
// text (sorted, no clock) so the replay cache key is stable.

export interface PromptCtx { facts: Facts; brief: DesignBrief; ledger: LedgerRow[]; teardowns: Teardown[]; tokens: string; base: string }

export const j = (v: unknown): string => JSON.stringify(v, null, 1)
export const tagged = (name: string, body: string): string => `<${name}>\n${body.trim()}\n</${name}>`

function teardownView(t: Teardown): string {
  const { id, name, grid, type, radius, sectionPadding, hero, photography, rhythm, navigation, signatureInteraction, detail, whyExpensive } = t
  return j({ id, name, grid, typeSizes: type.sizes, typeRatio: type.ratio, weights: type.weights, radius, sectionPadding, hero, photography, rhythm, navigation, signatureInteraction, detail, whyExpensive })
}

export function referencesView(c: PromptCtx): string {
  const used = c.brief.references.map(r => c.teardowns.find(t => t.id === r.id)).filter((t): t is Teardown => !!t)
  return used.map(t => `<reference id="${t.id}" why="${c.brief.references.find(r => r.id === t.id)?.why.replace(/"/g, "'") ?? ''}">\n${teardownView(t)}\n</reference>`).join('\n')
}

// The whole map, with the rows of this call marked, so every call sees the page it belongs to.
export function sectionMapView(c: PromptCtx, mine: Row[]): string {
  const ids = new Set(mine.map(r => r.id))
  return c.brief.sections.map(r => j({
    id: r.id, kind: r.kind, buildNow: ids.has(r.id), referenceId: r.referenceId, referenceMove: r.referenceMove,
    ...(r.layout ? { layout: r.layout } : {}), ...(r.photoUrls ? { photoUrls: r.photoUrls } : {}), ledgerRows: r.ledgerRows, facts: r.facts, interaction: r.interaction ?? null,
  })).join('\n')
}

export function artDirectionView(c: PromptCtx): string {
  const b = c.brief
  return j({
    business: `${c.facts.business.name.value} (${c.facts.business.trade}, ${c.facts.business.city})`,
    tier: `${b.tier}: ${b.tier === 'A' ? 'photo-led, the client has own photos' : 'type-led, no usable photos'}`,
    lead: b.lead, heroPattern: b.heroPattern,
    heroArchetype: b.heroArchetype ?? '(none: take the hero composition from the hero row reference teardown)',
    rhythm: b.rhythm ?? '(none: derive the page rhythm from the references\' rhythm fields)',
    paletteNote: b.paletteNote, fontPair: b.fontPair, spectacle: b.spectacle ?? 'none',
  })
}

export function ledgerView(ledger: LedgerRow[], ids: number[], extra: RegExp | null = null): string {
  const rows = ledger.filter(l => l.scope === 'On-page' && (ids.includes(l.id) || (extra !== null && extra.test(l.where))))
  return rows.map(l => `#${l.id} ${l.finding}\n   fix: ${l.fix}\n   where: ${l.where}`).join('\n') || '(none)'
}

export function photosView(f: Facts): string {
  const all = photos(f)
  if (!all.length) return '(none: type-led page)'
  return all.map(p => {
    const big = (p.width ?? 0) >= 1200
    return `- ${p.role}: ${p.url} | alt "${p.alt}" | ${p.width}x${p.height}${big ? '' : ' (small: never enlarge past its own width)'} | focal ${p.focal}`
  }).join('\n')
}

export function urlsView(c: PromptCtx): string {
  return clientUrls(c.facts, c.ledger).filter(u => !c.facts.socials.some(s => s.value === u)).map(u => `- ${u}`).join('\n')
}

export const doNotSayView = (f: Facts): string => doNotSay(f).map(s => `- ${s}`).join('\n') || '(nothing)'

function interactionView(r: Row): string {
  if (!r.interaction) return ''
  if (PAGE_LEVEL.has(r.interaction)) return `<interaction row="${r.id}" id="${r.interaction}">Code fills it and places it at the end of the page; do not write it.</interaction>`
  const s = snippet(r.interaction)
  return `<interaction row="${r.id}" id="${s.id}"${s.spectacle ? ' spectacle="true"' : ''}>
Notes: ${s.notes}
Its inner element already applies the text edge; do not wrap it in .wrap.
Markup to fill (root already a <div>):
${s.markup}
Its CSS, inlined by code (reference only, do not copy):
${s.css}
</interaction>`
}

export const interactionsView = (rows: Row[]): string => rows.map(interactionView).filter(Boolean).join('\n') || '(none)'

export const tokensView = (c: PromptCtx): string => `${c.tokens}\n\nBase CSS already on the page:\n${c.base}`
