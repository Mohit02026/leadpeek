import fs from 'node:fs'
import path from 'node:path'
import { Teardown } from '../types'
import type { DesignBrief, Tier } from '../types'
import { bySeed } from './seed'
import { sectorOfTrade } from '../autoRefs/trades'

// Reference library access and the code pre-filter of skill phase 2. The model
// only ever sees the shortlist built here.

export const REFERENCE_DIR = path.resolve(__dirname, '../references')
export const SHORTLIST_MAX = 8
export const SHORTLIST_MIN = 6
export const RECENT_WINDOW = 5

export function loadReferences(dir: string = REFERENCE_DIR): Teardown[] {
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()
    .map(f => Teardown.parse(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))))
}

// Origin sectors that count as the client's own trade. Everything else is
// "outside the trade" for the at-least-one-outside rule.
const SAME_SECTOR: Readonly<Record<string, readonly string[]>> = {
  photographer: ['photo-studio', 'photography'],
  chiropractor: ['wellness-clinic', 'chiropractic', 'clinic'],
  massage: ['wellness-clinic', 'wellness-club', 'spa', 'massage'],
  spa: ['spa', 'wellness-club', 'hospitality'],
  'event-planner': ['event-studio', 'events'],
  electrician: ['electrical'],
  plumber: ['plumbing'],
  painter: ['paint-brand', 'painting'],
}

// Trades that share an audience; used only to fill the shortlist.
const TRADE_GROUPS: readonly (readonly string[])[] = [
  ['plumber', 'electrician', 'painter'],
  ['chiropractor', 'massage', 'spa'],
  ['photographer', 'event-planner'],
]

export const originOf = (t: Teardown): string =>
  t.trades.find(x => x.startsWith('origin:'))?.slice('origin:'.length) ?? ''

export const plainTrades = (t: Teardown): string[] => t.trades.filter(x => !x.startsWith('origin:'))

export const taggedFor = (t: Teardown, trade: string): boolean => plainTrades(t).includes(trade)

export function outsideTrade(t: Teardown, trade: string): boolean {
  const origin = originOf(t)
  // Code-derived references store their sector id as the origin.
  if (t.source === 'auto') return origin !== sectorOfTrade(trade)
  return origin !== trade && !(SAME_SECTOR[trade] ?? []).includes(origin)
}

function groupOverlap(t: Teardown, trade: string): number {
  const group = TRADE_GROUPS.find(g => g.includes(trade)) ?? [trade]
  return plainTrades(t).filter(x => group.includes(x)).length
}

export function recentIds(recent: DesignBrief[] = []): Set<string> {
  return new Set(recent.slice(-RECENT_WINDOW).flatMap(b => b.references.map(r => r.id)))
}

export interface Drop { id: string; reason: string }
// seed (from the client domain) breaks score ties, so equal clients do not always get the same shortlist.
export interface ShortlistInput { trade: string; tier: Tier; hasHeroPhoto: boolean; recent: DesignBrief[]; seed?: string }
export interface Shortlist { picked: Teardown[]; dropped: Drop[] }

function dropReason(t: Teardown, s: ShortlistInput, recent: Set<string>): string | null {
  if (t.usesDefaultSkeleton) return 'uses the default skeleton (split hero, card grid, tabs, FAQ cards, booking card)'
  if (t.needsPhotos && !s.hasHeroPhoto) return `needs photos; tier ${s.tier} has no hero photo`
  if (recent.has(t.id)) return `used by one of the last ${RECENT_WINDOW} briefs for ${s.trade}`
  return null
}

// Tagged for the trade first, then (tier A) photo-led, then audience overlap, then id.
function score(t: Teardown, s: ShortlistInput): number {
  return (taggedFor(t, s.trade) ? 100 : 0) + (s.hasHeroPhoto && t.needsPhotos ? 10 : 0) + groupOverlap(t, s.trade)
}

function ensureOutside(picked: Teardown[], pool: Teardown[], trade: string): Teardown[] {
  if (picked.filter(t => outsideTrade(t, trade)).length >= 2) return picked
  const extra = pool.filter(t => outsideTrade(t, trade) && !picked.includes(t)).slice(0, 2)
  return [...picked.slice(0, SHORTLIST_MAX - extra.length), ...extra]
}

export function shortlist(refs: Teardown[], s: ShortlistInput): Shortlist {
  const recent = recentIds(s.recent)
  const dropped: Drop[] = []
  const pool: Teardown[] = []
  for (const t of refs) {
    const reason = dropReason(t, s, recent)
    if (reason) dropped.push({ id: t.id, reason })
    else pool.push(t)
  }
  const tie = s.seed ? bySeed(s.seed) : (x: string, y: string) => x.localeCompare(y)
  pool.sort((a, b) => score(b, s) - score(a, s) || tie(a.id, b.id))
  const tagged = pool.filter(t => taggedFor(t, s.trade)).length
  const size = Math.min(SHORTLIST_MAX, Math.max(SHORTLIST_MIN, tagged))
  const picked = ensureOutside(pool.slice(0, size), pool, s.trade)
  for (const t of pool) if (!picked.includes(t)) dropped.push({ id: t.id, reason: 'ranked below the shortlist cut' })
  return { picked, dropped }
}
