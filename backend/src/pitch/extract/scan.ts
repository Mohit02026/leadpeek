import type { Extraction } from '../types'
import type { ScanEntry } from './answer'
import { blockOf, sameKey, urlKey } from './match'
import type { Ctx } from './ctx'

// The scan the model writes before its items is a claim: "this candidate came
// from this block of this page". Here the claim is checked, and an item is only
// kept when a grounded, kept scan entry names it. Mislabelled blocks are only
// noted (the real label is on the page); a source that is not on the page, a
// missing entry or a rejected entry drops the item.

type Kind = ScanEntry['kind']
const FIELD: Record<Kind, string> = { service: 'services', area: 'areas', hours: 'hours', review: 'reviews' }
interface Checked { entry: ScanEntry; grounded: boolean }

function checkEntry(c: Ctx, e: ScanEntry): Checked {
  const page = c.pages.get(urlKey(e.url))
  const block = page ? blockOf(page, e.source) : null
  if (!block) { c.note('scan', e.candidate, `source not on ${page ? 'that page' : 'any fetched page'}: ${e.source.slice(0, 60)}`, e.url); return { entry: e, grounded: false } }
  if (block.tag !== e.block) c.note('scan', e.candidate, `block labelled ${e.block} is really ${block.tag}`, e.url)
  return { entry: e, grounded: true }
}

export function scanIndex(c: Ctx, scan: ScanEntry[]): Map<Kind, Checked[]> {
  const out = new Map<Kind, Checked[]>()
  for (const e of scan) out.set(e.kind, [...(out.get(e.kind) ?? []), checkEntry(c, e)])
  return out
}

// Keeps the items a grounded keep:true entry of that kind names.
export function gate<T extends { url: string }>(c: Ctx, idx: Map<Kind, Checked[]>, kind: Kind, items: T[], candidate: (t: T) => string): T[] {
  const entries = idx.get(kind) ?? []
  return items.filter(t => {
    const name = candidate(t), key = sameKey(name)
    const hits = entries.filter(x => sameKey(x.entry.candidate) === key)
    if (hits.length === 0) { c.drop(FIELD[kind], name, 'not named in the scan', t.url); return false }
    const ok = hits.find(x => x.entry.keep && x.grounded)
    if (ok) return true
    const why = hits.some(x => !x.entry.keep) ? `the scan rejected it (${hits[0].entry.why})` : 'its scan source is not on the page'
    c.drop(FIELD[kind], name, why, t.url)
    return false
  })
}

export type Scanned = Pick<Extraction, 'services' | 'areas' | 'hours' | 'reviews'>

export function gateAll(c: Ctx, scan: ScanEntry[], raw: Scanned): Scanned {
  const idx = scanIndex(c, scan)
  return {
    services: gate(c, idx, 'service', raw.services, s => s.value.name),
    areas: gate(c, idx, 'area', raw.areas, a => a.value),
    hours: gate(c, idx, 'hours', raw.hours, h => h.value),
    reviews: gate(c, idx, 'review', raw.reviews, r => r.value.author),
  }
}
