import { tokens } from '../locationPages'
import { unchecked, clear, found } from '../types'
import type { Evidence, LocationRef, Outcome, PageFacts } from '../types'

// Defect 5: pages in the sitemap that should not be public. Patterns (documented
// in research/seo-report/log.md):
//  test          a path word of test/testing/demo/staging/dev/temp/dummy/placeholder/
//                lorem/untitled/draft, an auto-named builder page (elementor-1234), or a title
//                like "Test", "Sample Page", "Hello world", "Auto Draft", "Lorem ipsum";
//  homepage-copy home-2, homepage-copy, index-2 ..., or a page whose text is identical to the homepage;
//  typo          one path word one edit away from a location's city (colleyvillle for colleyville).
// Thank-you pages are counted apart: they are meant to exist, just not in a sitemap.

type E = Evidence<'testPages'>
const TEST_WORD = /(?:^|[-_/])(?:test|tests|testing|demo|staging|dev|temp|tmp|dummy|placeholder|lorem|untitled|draft)(?:[-_/\d]|$)/i
const BUILDER_AUTO = /(?:^|\/)(?:elementor|page|post|wix|et-pb)-?\d{2,}\/?$/i
const HOME_COPY = /^\/(?:home|homepage|home-page|index|front-page|main)(?:-?(?:\d+|copy|old|new|backup))\/?$/i
const TITLE_TEST = /^\s*(?:test\b|testing\b|sample page|hello world|auto draft|untitled|lorem ipsum|placeholder|page title|new page|just another)/i
const THANKS = /(?:^|[-_/])(?:thank-?you|thanks|confirmation|submitted)(?:[-_/\d]|$)/i
const MAX_ITEMS = 30

type Item = E['items'][number]

// One edit apart (insert, delete or substitute), same first letter.
export function oneEditApart(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  const [s, l] = a.length < b.length ? [a, b] : [b, a]
  return s.slice(i) === l.slice(i + 1)
}

function typoOf(path: string, locations: LocationRef[]): boolean {
  const segs = path.split('?')[0].split('/').filter(Boolean)
  if (segs.length !== 1) return false
  return locations.some(l => tokens(l.city).length === 1 && tokens(l.city)[0].length >= 6 && oneEditApart(segs[0].toLowerCase(), tokens(l.city)[0]))
}

export interface SitemapEntry { path: string; page: PageFacts | null }

function classify(e: SitemapEntry, home: PageFacts | null, locations: LocationRef[]): Item['kind'] | null {
  const path = e.path.split('?')[0]
  if (path.replace(/\/+$/, '') === '') return null
  if (HOME_COPY.test(path) || (home?.bodyHash && e.page?.bodyHash === home.bodyHash && (e.page?.words ?? 0) >= 80)) return 'homepage-copy'
  if (typoOf(path, locations)) return 'typo'
  if (TEST_WORD.test(path) || BUILDER_AUTO.test(path) || (e.page && TITLE_TEST.test(e.page.title))) return 'test'
  return null
}

export function testPagesDefect(entries: SitemapEntry[], locations: LocationRef[]): Outcome<E> {
  if (!entries.length) return unchecked('The sitemap listed no URLs.')
  const home = entries.find(e => e.path.split('?')[0].replace(/\/+$/, '') === '')?.page ?? null
  const items: Item[] = []
  const thanks: string[] = []
  for (const e of entries) {
    if (THANKS.test(e.path.split('?')[0])) { thanks.push(e.path); continue }
    const kind = classify(e, home, locations)
    if (kind) items.push({ path: e.path, kind })
  }
  if (!items.length && !thanks.length) return clear()
  const note = items.length > MAX_ITEMS ? `${items.length} such pages found; the first ${MAX_ITEMS} are listed.` : null
  return found({ items: items.slice(0, MAX_ITEMS), thankYouCount: thanks.length, thankYouPaths: thanks.length ? thanks.slice(0, 30) : null }, note)
}
