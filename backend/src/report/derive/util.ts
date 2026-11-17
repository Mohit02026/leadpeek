import type { EvidenceRefList, Measured } from './types'

export const fmt = (n: number): string => n.toLocaleString('en-US')

export const slugOf = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

// Name equality that ignores case, spacing and punctuation ("Glow Med Spa" = "glowmedspa").
export const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '')

export const labelOf = (m: Measured, locationId: string): string => m.meta.locations.find(l => l.id === locationId)?.label ?? locationId

const WORDS = ['no', 'one', 'two', 'three', 'four']
export const countWord = (n: number): string => WORDS[n] ?? String(n)

// Evidence list: unique, at most 8 (the contract limit), order kept.
export const refs = (paths: string[]): EvidenceRefList => [...new Set(paths)].slice(0, 8).map(path => ({ path }))

// Squares that count on a 5x5 grid: five rows in each column that is in view.
export const keptSquares = (offViewColumns: boolean[]): number => offViewColumns.filter(off => !off).length * 5

// "3 of 4" style helper for text built from data.
export const ofText = (n: number, total: number): string => `${fmt(n)} of ${fmt(total)}`
