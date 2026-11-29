import { containsSeq, tokens } from '../locationPages'
import { isReadable, unchecked, clear, found } from '../types'
import type { Evidence, LocationRef, Outcome, PageFacts } from '../types'

// Defect 2: duplicate pages. Two pages are duplicates when they share a
// normalised title and near-identical text, share a normalised body hash, or one path is the other plus
// a "-2" style suffix. Pages under MIN_DUP_WORDS (thank-you screens) never match
// on text. Clusters that include the homepage are reported as test pages instead.

type E = Evidence<'duplicatePages'>
export const MIN_DUP_WORDS = 80
const THANKS = /thank-?you|thanks|confirmation|success|submitted/i
// Two pages with the same title count as one page only when their text is this alike (share of the sketch hashes).
export const SAME_TEXT = 0.8

const normTitle = (t: string): string => t.toLowerCase().replace(/&[a-z]+;/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const trimPath = (p: string): string => p.replace(/\/+$/, '')
const isRoot = (p: PageFacts): boolean => trimPath(p.path.split('?')[0]) === ''

class Groups {
  private parent = new Map<string, string>()
  find(x: string): string {
    const p = this.parent.get(x) ?? x
    if (p === x) return x
    const r = this.find(p)
    this.parent.set(x, r)
    return r
  }
  union(a: string, b: string): void { this.parent.set(this.find(a), this.find(b)) }
}

// Estimated share of text two pages have in common, from their sketches; 0 when either has none.
export function textOverlap(a: PageFacts, b: PageFacts): number {
  const x = a.bodySketch
  const y = b.bodySketch
  if (!x?.length || !y?.length) return 0
  const inY = new Set(y)
  const inX = new Set(x)
  const union = [...new Set([...x, ...y])].sort((m, n) => m - n).slice(0, Math.max(x.length, y.length))
  return union.filter(h => inX.has(h) && inY.has(h)).length / union.length
}

// A shared title alone proves nothing (a site-wide title is on every page): same-title pages are joined only when their text matches too.
function unionByTitle(g: Groups, pages: PageFacts[]): void {
  const byTitle = new Map<string, PageFacts[]>()
  for (const p of pages) {
    const k = normTitle(p.title)
    if (k) byTitle.set(k, [...(byTitle.get(k) ?? []), p])
  }
  for (const group of byTitle.values()) {
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) if (textOverlap(group[i], group[j]) >= SAME_TEXT) g.union(group[i].url, group[j].url)
  }
}

function unionBy(g: Groups, pages: PageFacts[], keyOf: (p: PageFacts) => string | null): void {
  const first = new Map<string, string>()
  for (const p of pages) {
    const k = keyOf(p)
    if (!k) continue
    const seen = first.get(k)
    if (seen) g.union(seen, p.url); else first.set(k, p.url)
  }
}

export function duplicateClusters(pages: PageFacts[]): PageFacts[][] {
  const eligible = pages.filter(p => isReadable(p) && p.words >= MIN_DUP_WORDS && !THANKS.test(p.path))
  const g = new Groups()
  unionBy(g, eligible, p => p.bodyHash)
  unionByTitle(g, eligible)
  const byPath = new Map(eligible.map(p => [trimPath(p.path), p.url]))
  for (const p of eligible) {
    const base = byPath.get(trimPath(p.path).replace(/-\d+$/, ''))
    if (base && base !== p.url && /-\d+\/?$/.test(p.path)) g.union(base, p.url)
  }
  const clusters = new Map<string, PageFacts[]>()
  for (const p of eligible) clusters.set(g.find(p.url), [...(clusters.get(g.find(p.url)) ?? []), p])
  return [...clusters.values()].filter(c => c.length > 1 && !c.some(isRoot))
}

const inLocation = (p: PageFacts, l: LocationRef): boolean => containsSeq(tokens(p.path), tokens(l.city))
const identical = (c: PageFacts[]): boolean => c.every(p => p.bodyHash !== null && p.bodyHash === c[0].bodyHash)

export function duplicatesDefect(pages: PageFacts[], locations: LocationRef[]): Outcome<E> {
  if (pages.filter(isReadable).length < 2) return unchecked('Fewer than two pages could be read, so duplicates cannot be judged.')
  const clusters = duplicateClusters(pages)
  if (!clusters.length) return clear()
  const counts = locations.map(l => ({ l, n: clusters.filter(c => c.some(p => inLocation(p, l))).length })).sort((a, b) => b.n - a.n)
  const top = counts[0]?.n ? counts[0].l : null
  const pool = top ? clusters.filter(c => c.some(p => inLocation(p, top))) : clusters
  const ex = [...pool].sort((a, b) => Number(identical(b)) - Number(identical(a)) || a.length - b.length)[0]
  const paths = ex.map(p => p.path).sort((a, b) => a.length - b.length || a.localeCompare(b)).slice(0, 4)
  return found({ treatmentsWithDuplicates: pool.length, locationId: top?.id ?? null, example: { paths, identicalText: identical(ex) } })
}
