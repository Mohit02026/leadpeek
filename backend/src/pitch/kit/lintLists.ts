import type { LintFailure } from './kitLint'
import type { ParsedPage } from './page'
import { isDarkMedia } from './cssReader'
import { describe } from './htmlReader'

// A list the page's CSS never touched shows the browser's default bullets and indent (the day spa's
// Hours section shipped that way). A list counts as styled when its own CSS or its first item's
// sets list-style, or turns the list into a flex or grid layout, or changes how the items display.

const live = (p: ParsedPage, el: Parameters<ParsedPage['declsFor']>[0]): ReturnType<ParsedPage['declsFor']> =>
  p.declsFor(el).filter(d => !d.pseudo && !isDarkMedia(d.media))

export function unstyledList(p: ParsedPage): LintFailure[] {
  const out: LintFailure[] = []
  for (const el of p.elements.filter(e => e.tag === 'ul' || e.tag === 'ol')) {
    const own = live(p, el)
    const first = el.children.find(c => c.tag === 'li')
    const item = first ? live(p, first) : []
    const styled = own.some(d => d.prop.startsWith('list-style')) || item.some(d => d.prop.startsWith('list-style')) ||
      own.some(d => d.prop === 'display' && /flex|grid/.test(d.value)) || item.some(d => d.prop === 'display' && !/list-item/.test(d.value))
    if (!styled) out.push({ rule: 'unstyled-list', message: `${describe(el)} shows the browser's default bullets and indent; set list-style (none, or a deliberate marker) and spacing`, selector: describe(el) })
  }
  return out
}
