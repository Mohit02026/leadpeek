import type { TestStep } from '../kit/interactions'
import { allElements, El, parseHtml } from '../kit/htmlReader'
import { decode } from './context'

// The library test steps (kit/interactions/<id>/interaction.json) were written against
// each snippet's demo content: tel:+15555550100, 4.9 / 1,250+ / 20 yrs, 9 photos, 4
// timeline steps, one demo sentence. A built page fills those slots with the client's
// real values, so on a page the steps are rewritten to the values the page itself
// declares in its source (C7). Behaviour checks (open, pause, fill, drift) are unchanged.

type Els = El[]
type Adapt = (steps: TestStep[], els: Els) => TestStep[]

const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const byClass = (els: Els, cls: string): Els => els.filter(e => e.classes.includes(cls))
const textOf = (el: El): string => [decode(decode(el.text)), ...el.children.map(textOf)].join(' ')
const clean = (el: El): string => textOf(el).replace(/\s+/g, ' ').trim()

function countFmt(el: El, value: number): string {
  const d = parseInt(el.attrs['data-decimals'] ?? '0', 10) || 0
  const n = value.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
  return `${el.attrs['data-prefix'] ?? ''}${n}${el.attrs['data-suffix'] ?? ''}`
}
const finalText = (el: El): string => countFmt(el, parseFloat(el.attrs['data-to'] ?? '0'))

// .ix-cu__item:nth-child(N) .ix-cu__num -> the N-th item's number, or drop the step.
const countUp: Adapt = (steps, els) => {
  const nums = byClass(els, 'ix-cu__num')
  const items = byClass(els, 'ix-cu__item')
  if (!nums.length) return steps
  return steps.flatMap(s => {
    if (s.expect !== 'text' || !s.sel) return [s]
    const nth = /nth-child\((\d+)\)/.exec(s.sel)
    const num = nth ? byClass(allElements(items[+nth[1] - 1] ?? nums[0]), 'ix-cu__num')[0] : nums[0]
    if (nth && !items[+nth[1] - 1]) return []
    if (!num) return []
    const zero = s.only === 'motion' && /\^0/.test(s.value ?? '')
    return [{ ...s, value: `^${esc(zero ? countFmt(num, 0) : finalText(num))}$` }]
  })
}

const callBar: Adapt = (steps, els) => {
  const href = byClass(els, 'ix-callbar__call')[0]?.attrs.href
  return href ? steps.map(s => (s.expect === 'attr' && s.name === 'href' ? { ...s, value: href } : s)) : steps
}

const countOf = (cls: string, sel: string): Adapt => (steps, els) => {
  const n = byClass(els, cls).length
  return n ? steps.map(s => (s.expect === 'count' && s.sel === sel ? { ...s, gt: undefined, lt: undefined, eq: n } : s)) : steps
}

// A timeline near the end of the page is already full when its third step is centred,
// so the mid-scroll check keeps "has started" and drops "is not yet full".
const timeline: Adapt = (steps, els) => {
  const n = byClass(els, 'ix-tl__step').length
  if (!n) return steps
  return steps.map(s => {
    if (s.do === 'scrollTo' && s.sel?.includes('nth-child(3)') && n < 3) return { ...s, sel: `.ix-tl__step:nth-child(${n})` }
    if (s.expect === 'cssvar' && s.gt !== undefined && s.lt !== undefined) return { ...s, lt: undefined }
    if (s.expect === 'count' && s.sel === '.ix-tl__step.is-passed' && s.eq === 4) return { ...s, eq: n }
    return s
  })
}

const textReveal: Adapt = (steps, els) => {
  const el = byClass(els, 'ix-tr__text')[0]
  return el ? steps.map(s => (s.expect === 'text' && s.sel === '.ix-tr__text' ? { ...s, value: `^${esc(clean(el))}$` } : s)) : steps
}

const tabs: Adapt = (steps, els) => {
  const n = els.filter(e => e.attrs.role === 'tab').length
  if (n >= 4 || n < 2) return steps
  const swap = (v?: string): string | undefined => v?.replace(/(#ix-tabs-[tp])([34])\b/, (_m, p: string, d: string) => `${p}${Math.min(+d, n)}`)
  return steps.map(s => ({ ...s, sel: swap(s.sel) }))
}

const ADAPT: Record<string, Adapt> = {
  'count-up-proof': countUp,
  'sticky-call-bar': callBar,
  'parallax-gallery': countOf('ix-px__img', '.ix-px__img'),
  'reviews-marquee': (steps, els) => countOf('ix-rv__item', '.ix-rv__item:not([data-clone])')(steps, els.filter(e => e.attrs['data-clone'] === undefined)),
  'scroll-progress-timeline': timeline,
  'scroll-text-reveal': textReveal,
  'service-tab-rail': tabs,
}

const strip = (s: TestStep): TestStep => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) as TestStep

export function pageSteps(id: string, steps: TestStep[], html: string): TestStep[] {
  const adapt = ADAPT[id]
  if (!adapt) return steps
  const root = allElements(parseHtml(html)).find(e => e.attrs['data-ix'] === id)
  return root ? adapt(steps, [root, ...allElements(root)]).map(strip) : steps
}
