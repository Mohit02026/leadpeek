import type { Extraction } from '../types'
import { blockOf, urlKey } from './match'
import type { Ctx } from './ctx'

// More than MAX_SERVICES services is a padded list (techniques, variants, prose
// phrases). Keep the MAX_SERVICES with the strongest evidence and log the rest.

export const MAX_SERVICES = 15
type Svc = Extraction['services'][number]

// Where the quote sits: a short block of its own (heading or list item) is the
// strongest, a menu item or a short line next, a phrase inside prose the weakest.
export function evidence(c: Ctx, s: Svc): number {
  const page = c.pages.get(urlKey(s.url))
  const block = page ? blockOf(page, s.quote) : null
  if (!block) return 0
  const words = block.text.split(/\s+/).length
  if (block.tag !== 'nav' && words <= 8) return 3
  if (block.tag === 'nav' || words <= 14) return 2
  return 1
}

export function capServices(c: Ctx, services: Svc[], max = MAX_SERVICES): Svc[] {
  if (services.length <= max) return services
  const ranked = services.map((s, i) => ({ s, i, e: evidence(c, s) })).sort((a, b) => b.e - a.e || a.i - b.i)
  const keep = new Set(ranked.slice(0, max).map(r => r.i))
  for (const r of ranked.slice(max)) c.drop('services', r.s.value.name, `over the ${max}-service cap; weaker evidence (${r.e}) than the ${max} kept`, r.s.url)
  return services.filter((_, i) => keep.has(i))
}
