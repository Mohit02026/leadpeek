// A small, tolerant HTML reader for kitLint: an element tree with attributes
// and each element's own (direct) text. Scripts, comments and <style> bodies
// are skipped; unclosed tags are closed by their parent. No dependencies.

export interface El {
  tag: string
  attrs: Record<string, string>
  classes: string[]
  parent: El | null
  children: El[]
  text: string
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const RAW = new Set(['script', 'style', 'template', 'noscript'])

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const m of raw.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ''
  }
  return attrs
}

function makeEl(tag: string, attrs: Record<string, string>, parent: El | null): El {
  const classes = (attrs.class ?? '').split(/\s+/).filter(Boolean)
  return { tag, attrs, classes, parent, children: [], text: '' }
}

function closeTo(stack: El[], tag: string): void {
  const at = stack.map(e => e.tag).lastIndexOf(tag)
  if (at > 0) stack.length = at
}

export function parseHtml(html: string): El {
  const root = makeEl('#document', {}, null)
  const stack: El[] = [root]
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<!doctype[^>]*>/gi, '')
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1]
    if (m[4] !== undefined) { top.text += m[4]; continue }
    const tag = m[2].toLowerCase()
    if (m[1]) { closeTo(stack, tag); continue }
    const el = makeEl(tag, parseAttrs(m[3]), top)
    top.children.push(el)
    if (RAW.has(tag)) {
      const end = src.toLowerCase().indexOf(`</${tag}`, re.lastIndex)
      el.text = src.slice(re.lastIndex, end < 0 ? src.length : end)
      re.lastIndex = end < 0 ? src.length : src.indexOf('>', end) + 1
    } else if (!VOID.has(tag) && !m[3].trim().endsWith('/')) stack.push(el)
  }
  return root
}

export function allElements(root: El): El[] {
  const out: El[] = []
  const visit = (e: El): void => { for (const c of e.children) { out.push(c); visit(c) } }
  visit(root)
  return out
}

export function descendants(el: El): El[] {
  return allElements(el)
}

export const ownText = (el: El): string =>
  RAW.has(el.tag) ? '' : el.text.replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim()

export function describe(el: El): string {
  const id = el.attrs.id ? `#${el.attrs.id}` : ''
  return `${el.tag}${id}${el.classes.map(c => `.${c}`).join('')}`
}
