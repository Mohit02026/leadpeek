// A small tolerant HTML reader for the copy validator. Unlike the kit's reader
// it keeps text nodes in document order and decodes entities, so a sentence
// split by inline tags is read back whole. No dependencies.

export interface Node { kind: 'text'; text: string }
export interface Elem { kind: 'el'; tag: string; attrs: Record<string, string>; parent: Elem | null; children: Array<Elem | Node> }

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
// Bodies of these never count as page copy. JSON-LD lives in <script>.
const RAW = new Set(['script', 'style', 'template', 'noscript', 'svg', 'canvas', 'iframe', 'object'])

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
  ndash: '–', mdash: '—', hellip: '…', copy: '©', middot: '·', bull: '•', reg: '®', trade: '™',
}

export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' '
    }
    return NAMED[e.toLowerCase()] ?? m
  })
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const m of raw.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '')
  }
  return attrs
}

function closeTo(stack: Elem[], tag: string): void {
  const at = stack.map(e => e.tag).lastIndexOf(tag)
  if (at > 0) stack.length = at
}

function skipRaw(src: string, tag: string, from: number): number {
  const end = src.toLowerCase().indexOf(`</${tag}`, from)
  return end < 0 ? src.length : src.indexOf('>', end) + 1 || src.length
}

export function parseTree(html: string): Elem {
  const root: Elem = { kind: 'el', tag: '#document', attrs: {}, parent: null, children: [] }
  const stack: Elem[] = [root]
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<!doctype[^>]*>/gi, '')
  const re = /<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|([^<]+|<)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1]
    if (m[4] !== undefined) { top.children.push({ kind: 'text', text: decode(m[4]) }); continue }
    const tag = m[2].toLowerCase()
    if (m[1]) { closeTo(stack, tag); continue }
    const el: Elem = { kind: 'el', tag, attrs: parseAttrs(m[3]), parent: top, children: [] }
    top.children.push(el)
    if (RAW.has(tag)) re.lastIndex = skipRaw(src, tag, re.lastIndex)
    else if (!VOID.has(tag) && !m[3].trim().endsWith('/')) stack.push(el)
  }
  return root
}

export function walkElems(root: Elem, visit: (e: Elem) => void): void {
  for (const c of root.children) if (c.kind === 'el') { visit(c); walkElems(c, visit) }
}

export const classesOf = (e: Elem): string[] => (e.attrs.class ?? '').split(/\s+/).filter(Boolean)
