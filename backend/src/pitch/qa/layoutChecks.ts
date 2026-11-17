import type { EvalFailure } from '../types'
import { fail } from './context'
import type { CellReport, RenderReport, ScreenReport } from './renderTypes'

// Card R4: failures from the layout probes (probeLayout.ts, probeScreen.ts). Found on
// the C7 trial: caption links over the giant band words, the main visual below the fold,
// a 450px hero photo on a 1440 screen, a tiny heading beside a huge figure, a leftover
// strip, an empty tail. Thresholds were set against the C0/v3 pages and the trial pages
// (see log R4); every value is named here.

export const T = {
  // The first screen is empty when little is painted, or a lot is unpainted and a wide band is blank.
  foldCoverageMin: 0.2,
  foldCoverageLow: 0.4,
  foldGapShare: 0.15,
  visualVisibleMin: 0.4,
  photoWidthDesktop: 0.6,
  photoWidthMobile: 0.8,
  photoWidthSplit: 0.4,
  mobileMaxWidth: 500,
  phoneFoldMargin: 8,
} as const

const ref = (s: ScreenReport): { width: number } => ({ width: s.width })

function collisions(cells: CellReport[]): EvalFailure[] {
  const seen = new Set<string>()
  const out: EvalFailure[] = []
  for (const c of cells) {
    for (const k of c.collisions) {
      const key = `${k.a}|${k.b}`
      if (seen.has(key)) continue
      seen.add(key)
      const widths = [...new Set(cells.filter(x => x.collisions.some(y => y.a === k.a && y.b === k.b)).map(x => x.width))].sort((a, b) => a - b)
      out.push(fail('overlap', 'block', `text overlaps text: ${k.a} and ${k.b} intersect by ${k.dx}x${k.dy}px at ${widths.join('/')}px`, { width: c.width, scheme: c.scheme, selector: `${k.a} + ${k.b}` }))
    }
  }
  return out
}

function foldEmpty(s: ScreenReport): EvalFailure[] {
  const at = ref(s)
  const out: EvalFailure[] = []
  const bigGap = s.maxGap >= s.height * T.foldGapShare
  const sparse = s.coverage < T.foldCoverageLow && bigGap
  if (s.coverage < T.foldCoverageMin || sparse) {
    out.push(fail('fold-empty', s.coverage < T.foldCoverageMin ? 'block' : 'warn', `the first screen at ${s.width}x${s.height} is mostly empty: content covers ${Math.round(s.coverage * 100)}% of it and the largest blank band is ${s.maxGap}px`, at))
  }
  const v = s.visual
  if (v && (v.top >= s.height || v.visibleShare < T.visualVisibleMin)) {
    // A phone stacks text over art, so a peek of the visual is enough there; only a visual wholly below the fold blocks.
    const wholly = v.top >= s.height - T.phoneFoldMargin
    const sev = s.width >= T.mobileMaxWidth || wholly ? 'block' : 'warn'
    out.push(fail('fold-empty', sev, `the main visual (${v.selector}) starts at ${v.top}px of a ${s.height}px screen and only ${Math.round(v.visibleShare * 100)}% of its height is on the first screen, it needs at least ${T.visualVisibleMin * 100}%`, { ...at, selector: v.selector }))
  }
  return out
}

function photoSmall(s: ScreenReport): EvalFailure[] {
  const p = s.photo
  if (!p) return []
  const mobile = s.width < T.mobileMaxWidth
  const need = mobile ? T.photoWidthMobile : p.split ? T.photoWidthSplit : T.photoWidthDesktop
  if (p.widthShare >= need) return []
  const kind = mobile ? 'on a phone' : p.split ? 'in a split layout' : 'full-width'
  return [fail('photo-small', 'block', `hero photo ${p.selector} is ${Math.round(p.widthShare * 100)}% of the ${s.width}px screen, ${kind} it needs at least ${Math.round(need * 100)}%`, { ...ref(s), selector: p.selector })]
}

function strip(s: ScreenReport): EvalFailure[] {
  return s.strip ? [fail('strip', 'warn', `${s.strip.selector} is a full-width strip of ${s.strip.words} words under the header and not part of the hero (leftover band)`, { ...ref(s), selector: s.strip.selector })] : []
}

function tails(r: RenderReport): EvalFailure[] {
  const out: EvalFailure[] = []
  const bad = r.cells.filter(c => c.tail.px > c.tail.allow)
  const worst = [...bad].sort((a, b) => (b.tail.px - b.tail.allow) - (a.tail.px - a.tail.allow))[0]
  if (worst) out.push(fail('tail-empty', 'block', `${worst.tail.px}px of empty space after the last content element at ${bad.map(c => c.width).filter((w, i, a) => a.indexOf(w) === i).join('/')}px (padding explains ${worst.tail.allow}px)`, { width: worst.width, scheme: worst.scheme }))
  const m = r.motionTail
  if (m && m.px > m.allow && !worst) out.push(fail('tail-empty', 'block', `${m.px}px of empty space after the last content element once the page has been scrolled with motion on (padding explains ${m.allow}px)`, { width: 1440 }))
  return out
}

function hierarchy(cells: CellReport[]): EvalFailure[] {
  const seen = new Set<string>()
  const out: EvalFailure[] = []
  for (const c of cells.filter(x => x.width === 390 || x.width === 1440)) {
    for (const h of c.hierarchy) {
      if (seen.has(h.selector)) continue
      seen.add(h.selector)
      out.push(fail('hierarchy', 'warn', `weak type hierarchy: ${h.message} (at ${c.width}px)`, { width: c.width, scheme: c.scheme, selector: h.selector }))
    }
  }
  return out
}

export function layoutFailures(r: RenderReport): EvalFailure[] {
  return [...collisions(r.cells), ...r.screens.flatMap(s => [...foldEmpty(s), ...photoSmall(s), ...strip(s)]), ...tails(r), ...hierarchy(r.cells)]
}
