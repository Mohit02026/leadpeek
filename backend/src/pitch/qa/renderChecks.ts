import type { EvalFailure } from '../types'
import { fail } from './context'
import type { CellReport, RenderReport } from './renderTypes'
import { layoutFailures } from './layoutChecks'

// Turns a RenderReport into EvalFailures. Ids match ai/pitchRubric.ts where the
// rubric has one (overflow, tap, contrast, fold). All are block except resource and
// font load problems and interactions whose test steps could not find their elements.

const PER_CELL = 5

function cellFailures(c: CellReport): EvalFailure[] {
  const at = { width: c.width, scheme: c.scheme }
  const out: EvalFailure[] = []
  if (c.overflowPx > 1) {
    out.push(fail('overflow', 'block', `horizontal scroll: page is ${c.overflowPx}px wider than the viewport at ${c.width}px${c.overflowCulprits.length ? `; widest: ${c.overflowCulprits.join(', ')}` : ''}`, { ...at, selector: c.overflowCulprits[0]?.split(' ')[0] }))
  }
  for (const t of c.tapFails.slice(0, PER_CELL)) out.push(fail('tap', 'block', `tap target ${t.selector} is ${t.value}px, needs 44px`, { ...at, selector: t.selector }))
  for (const t of c.contrastFails.slice(0, PER_CELL)) out.push(fail('contrast', 'block', `text contrast ${t.value}:1 on ${t.selector}, needs 4.5:1 (3:1 for large text)`, { ...at, selector: t.selector }))
  if (!c.h1.aboveFold && c.h1.count > 0) out.push(fail('fold', 'block', `the H1 is not fully visible above the fold at ${c.width}px`, { ...at, selector: 'h1' }))
  return out
}

// C7b: a dead URL fails in every cell; a photo missing in one cell only is a slow first fetch of a large
// client file (seen on S3 at the first, 320px cell). Blocking on that made the repair delete real photos.
function brokenImages(r: RenderReport): EvalFailure[] {
  const count = new Map<string, number>()
  r.cells.forEach(c => new Set(c.brokenImages).forEach(src => count.set(src, (count.get(src) ?? 0) + 1)))
  return [...count].map(([src, n]) => n >= 2
    ? fail('broken-image', 'block', `image does not load: ${src}`, { selector: `img[src="${src}"]` })
    : fail('image-slow', 'warn', `image loaded late in one of ${r.cells.length} renders: ${src}`, { selector: `img[src="${src}"]` }))
}

export function renderFailures(r: RenderReport): EvalFailure[] {
  const out = r.cells.flatMap(cellFailures)
  out.push(...brokenImages(r))
  out.push(...r.pageErrors.map(e => fail(e.kind === 'exception' ? 'page-error' : 'console-error', 'block', e.message || 'unnamed error', { width: e.width, scheme: e.scheme })))
  out.push(...r.resourceErrors.map(m => fail('resource-error', 'warn', m)))
  out.push(...r.fontErrors.map(f => fail('font-load', 'warn', `font "${f}" failed to load, the page renders in a fallback face`)))
  out.push(...r.forms.flatMap(f => f.problems.map(p => fail('form', 'block', p, { selector: f.selector }))))
  out.push(...r.interactions.flatMap(i => i.problems.map(p => fail('interaction', i.untestable ? 'warn' : 'block', `${i.id}: ${p}`, { selector: `[data-ix="${i.id}"]` }))))
  out.push(...layoutFailures(r))
  return out
}
