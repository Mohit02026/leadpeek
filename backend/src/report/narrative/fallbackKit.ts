import type { Location } from '../types'
import type { ReportBody } from './corpus'

// Small helpers for the template sentences. They only join and trim; every fact
// they print comes from the caller, which reads it from the report.

export const fmt = (n: number): string => n.toLocaleString('en-US')
export const plural = (n: number, one: string, many = `${one}s`): string => (n === 1 ? one : many)
// "1 review", "2 reviews": a count with its noun in the right number.
export const count = (n: number, one: string, many = `${one}s`): string => `${fmt(n)} ${plural(n, one, many)}`

interface Share { focusVolume: number; measuredTotal: number }

// Nothing to say when the focus holds every measured search (a single-location report always does): "Austin is
// all of the monthly searches" tells the reader nothing, and a share of 100% is never worth stating.
export function shareOf(label: string, s: Share): string {
  if (s.measuredTotal <= 0 || s.focusVolume >= s.measuredTotal) return ''
  return `${label} is ${fmt(s.focusVolume)} of the ${fmt(s.measuredTotal)} monthly searches we could measure.`
}

interface PackTally { searches: number; inTop3: number; noPack: number }

// Searches that showed no map pack are neither in nor out of one. Every number printed below is one the tally holds.
export const allNoPack = (t: PackTally): boolean => t.noPack > 0 && t.noPack >= t.searches
export const noPackNote = (t: { noPack: number }): string => (t.noPack ? `${t.noPack} showed no map pack.` : '')
export const ofSearches = (n: number): string => (n === 1 ? 'the city search' : `any of the ${fmt(n)} city searches`)

// "Houston: in the map pack for 1 of 3 city searches; 1 showed no map pack." Where none showed a pack it says that, not "0 of 3".
export function cityPackLine(label: string, t: PackTally): string {
  if (allNoPack(t)) return `${label}: no map pack showed for ${ofSearches(t.searches)}.`
  return `${label}: in the map pack for ${t.inTop3} of ${count(t.searches, 'city search', 'city searches')}${t.noPack ? `; ${t.noPack} showed no map pack` : ''}.`
}

export function list(xs: string[]): string {
  if (xs.length <= 1) return xs.join('')
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
}

const stripEnd = (s: string): string => s.replace(/[\s.,;:!?]+$/, '')
export const sentence = (s: string): string => `${stripEnd(s)}.`

// Longest run of whole sentences that fits; a single over-long sentence is cut at a word.
export function fit(text: string, max: number): string {
  if (text.length <= max) return text
  const parts = text.split(/(?<=[.!?])\s+/)
  let out = ''
  for (const p of parts) {
    if (out.length + p.trim().length + (out ? 1 : 0) > max) break
    out = out ? `${out} ${p.trim()}` : p.trim()
  }
  if (out) return out
  const cut = text.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).replace(/[\s.,;:!?]+$/, '')}.`
}

export interface Part { text: string; keep?: boolean }

// Joins parts in order and drops the last droppable one until the text fits.
export function pack(max: number, parts: Array<Part | string>): string {
  const ps = parts.map(p => (typeof p === 'string' ? { text: p } : p)).filter(p => p.text.trim().length > 0)
  const total = (): number => ps.map(p => p.text).join(' ').length
  while (total() > max) {
    const i = ps.map(p => !p.keep).lastIndexOf(true)
    if (i < 0) break
    ps.splice(i, 1)
  }
  return fit(ps.map(p => p.text).join(' '), max)
}

export const unavailableLine = (what: string, reason: string): string => `${what} was not available this run: ${stripEnd(reason)}.`

export function locationOf(r: ReportBody, id: string | null): Location {
  return r.meta.locations.find(l => l.id === id) ?? r.meta.locations[0]
}

export const focusOf = (r: ReportBody): Location => locationOf(r, r.summary.focusLocationId)

// "second-profile" -> "Second profile"
export function humanize(key: string): string {
  const s = key.replace(/-/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}
