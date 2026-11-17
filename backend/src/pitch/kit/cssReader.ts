// A small, tolerant CSS reader for kitLint: rules with their selectors,
// declarations and enclosing @media condition. Not a full CSS parser: enough
// to read the stylesheets the builder writes. No dependencies.

export interface Decl { prop: string; value: string }
export interface CssRule { selector: string; decls: Decl[]; media: string | null }

const SKIP_AT = /^@(keyframes|-webkit-keyframes|font-face|page|counter-style|property)\b/i

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

// Index of the "}" matching the "{" at `open`, skipping strings.
function matchBrace(css: string, open: number): number {
  let depth = 0
  let quote = ''
  for (let i = open; i < css.length; i++) {
    const ch = css[i]
    if (quote) { if (ch === quote && css[i - 1] !== '\\') quote = ''; continue }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) return i
  }
  return css.length
}

// Splits on a separator at paren depth 0, outside strings.
export function splitTop(text: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0
  let quote = ''
  let cur = ''
  for (const ch of text) {
    if (quote) { if (ch === quote) quote = ''; cur += ch; continue }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === '(' || ch === '[') depth++
    else if (ch === ')' || ch === ']') depth--
    if (ch === sep && depth === 0) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out.map(s => s.trim()).filter(Boolean)
}

export function parseDecls(body: string): Decl[] {
  return splitTop(body, ';').flatMap(d => {
    const i = d.indexOf(':')
    if (i < 1) return []
    const value = d.slice(i + 1).replace(/!important\s*$/i, '').trim()
    return [{ prop: d.slice(0, i).trim().toLowerCase(), value }]
  })
}

function nestedMedia(outer: string | null, prelude: string): string | null {
  const own = /^@media/i.test(prelude) ? prelude.replace(/^@media\s*/i, '').trim() : null
  if (!own) return outer
  return outer ? `${outer} and ${own}` : own
}

function walk(css: string, media: string | null, out: CssRule[]): void {
  let pos = 0
  while (pos < css.length) {
    const open = css.indexOf('{', pos)
    if (open < 0) return
    const prelude = css.slice(pos, open).replace(/^[\s;]+/, '').replace(/^@(import|charset)[^;]*;/i, '').trim()
    const close = matchBrace(css, open)
    const body = css.slice(open + 1, close)
    if (prelude.startsWith('@')) {
      if (!SKIP_AT.test(prelude)) walk(body, nestedMedia(media, prelude), out)
    } else if (prelude) {
      out.push({ selector: prelude, decls: parseDecls(body), media })
    }
    pos = close + 1
  }
}

export function parseCss(css: string): CssRule[] {
  const out: CssRule[] = []
  walk(stripComments(css), null, out)
  return out
}

export const isDarkMedia = (media: string | null): boolean => !!media && /prefers-color-scheme\s*:\s*dark/i.test(media)
