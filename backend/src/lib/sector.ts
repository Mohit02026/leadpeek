import { isOk } from '../report/types'
import type { ReportData } from '../report/types'

// The business type ("sector") only labels the lead and the pitch's trade. The report pipeline
// never reads it, so a blank one is filled from what Google says about the business.

const MIN_WORD = 4
export const FALLBACK_SECTOR = 'Local business'

const wordsOf = (s: string): string[] => s.toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length >= MIN_WORD)

// A typed sector always wins; then the report's first Google category, then the lead's, then a generic label.
export function resolveSector(typed: string, profileCategory: string | null, leadCategory: string | null): string {
  const picked = [typed, profileCategory ?? '', leadCategory ?? ''].map(s => s.trim()).find(s => s !== '')
  return picked ?? FALLBACK_SECTOR
}

// The focus location is the first profile row, as in seoFactsRun.
export function profileCategoriesOf(data: ReportData): string[] {
  return isOk(data.profiles) ? data.profiles.rows[0]?.categories ?? [] : []
}

// True only when a typed sector shares no word (4+ letters) with Google's categories. No categories
// or no usable word in the sector means nothing to compare, so no hint.
export function sectorDiffers(sector: string, categories: string[]): boolean {
  const mine = wordsOf(sector)
  if (mine.length === 0 || categories.length === 0) return false
  const theirs = new Set(categories.flatMap(wordsOf))
  return !mine.some(w => theirs.has(w))
}
