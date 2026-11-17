import { splitTop } from '../kit/cssReader'

// Scopes a block's CSS to its root id so one section cannot restyle another,
// drops global selectors and @import/@font-face, and removes url() values that
// are not the client's own photos. Returns the CSS and what was dropped.

export interface Scoped { css: string; dropped: string[] }

const GLOBAL = /^(:root|html|body|\*)(\b|$|[\s:[.#>~+])/i

function matchBrace(css: string, open: number): number {
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return i
  }
  return css.length
}

function scopeSelector(sel: string, id: string, dropped: string[]): string | null {
  const s = sel.trim()
  if (new RegExp(`^#${id}(?![\\w-])`).test(s)) return s
  if (GLOBAL.test(s)) { dropped.push(`global selector "${s}"`); return null }
  return `#${id} ${s}`
}

function scopeRule(prelude: string, body: string, id: string, dropped: string[]): string {
  const sels = splitTop(prelude, ',').map(s => scopeSelector(s, id, dropped)).filter((s): s is string => !!s)
  return sels.length ? `${sels.join(', ')} {${body}}` : ''
}

function cleanUrls(body: string, photos: Set<string>, dropped: string[]): string {
  return body.replace(/([\w-]+)\s*:[^;{}]*url\(\s*['"]?([^'")]+)['"]?\s*\)[^;{}]*;?/g, (decl, _prop: string, url: string) => {
    if (photos.has(url)) return decl
    dropped.push(`url(${url.slice(0, 60)})`)
    return ''
  })
}

function walk(css: string, id: string, photos: Set<string>, dropped: string[]): string {
  const out: string[] = []
  let pos = 0
  while (pos < css.length) {
    const open = css.indexOf('{', pos)
    if (open < 0) break
    const prelude = css.slice(pos, open).replace(/^[\s;]+/, '').trim()
    const close = matchBrace(css, open)
    const body = css.slice(open + 1, close)
    if (/^@(media|supports|container)\b/i.test(prelude)) out.push(`${prelude} {\n${walk(body, id, photos, dropped)}\n}`)
    else if (/^@(-webkit-)?keyframes\b/i.test(prelude)) out.push(`${prelude} {${body}}`)
    else if (prelude.startsWith('@')) dropped.push(`at-rule "${prelude.slice(0, 40)}"`)
    else if (prelude) out.push(scopeRule(prelude, cleanUrls(body, photos, dropped), id, dropped))
    pos = close + 1
  }
  return out.filter(Boolean).join('\n')
}

export function scopeCss(css: string, id: string, photos: Set<string>): Scoped {
  const dropped: string[] = []
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/gi, m => { dropped.push(m); return '' })
  return { css: walk(clean, id, photos, dropped), dropped }
}

// Shared CSS (from the hero call) stays global but loses url() and imports too.
export function cleanShared(css: string, photos: Set<string>): Scoped {
  const dropped: string[] = []
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/gi, m => { dropped.push(m); return '' })
  return { css: cleanUrls(clean, photos, dropped), dropped }
}
