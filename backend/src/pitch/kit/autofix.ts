import { parsePage } from './page'
import { tokensOnly } from './lintType'
import { fixBandTextInPage } from './autofixBand'

// Mechanical kit fixes done by code, so a repair round never loses a page to something a
// script can settle: a raw vertical section padding (padding-block / -top / -bottom with one
// pixel or rem length) becomes the nearest padding token. Horizontal padding, shorthand with
// several values and anything inside inline styles are left to the lint and the repair model.

const RAW = /^section padding "(padding-block|padding-top|padding-bottom): ([^"]+)" is not a token$/
const LENGTH = /^(-?\d*\.?\d+)(px|rem)$/i

const toPx = (v: string): number | null => {
  const m = LENGTH.exec(v.trim())
  return m ? Number(m[1]) * (m[2].toLowerCase() === 'rem' ? 16 : 1) : null
}

// A fluid token such as clamp(40px, 6vw, 96px): the desktop value is the largest length in it.
function desktopPx(token: string | undefined): number {
  const all = [...(token ?? '').matchAll(/(-?\d*\.?\d+)(px|rem)/gi)].map(m => Number(m[1]) * (m[2].toLowerCase() === 'rem' ? 16 : 1))
  return all.length ? Math.max(...all) : 0
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function autofixKit(source: string): { html: string; changes: string[] } {
  // Text on a band token first (black on a black footer); then the padding tokens.
  const band = fixBandTextInPage(source)
  const html = band.html
  const page = parsePage(html)
  const tokens = [1, 2, 3].map(n => ({ n, px: desktopPx(page.vars.get(`--pad-${n}`)) })).filter(t => t.px > 0)
  if (tokens.length === 0) return { html, changes: band.changes }
  let out = html
  const changes: string[] = [...band.changes]
  for (const f of tokensOnly(page)) {
    const m = RAW.exec(f.message)
    const px = m ? toPx(m[2]) : null
    if (!m || px === null || !f.selector) continue
    const nearest = tokens.reduce((a, b) => (Math.abs(b.px - px) < Math.abs(a.px - px) ? b : a))
    const rule = new RegExp(`(${escapeRe(f.selector)}\\s*\\{[^}]*?\\b${m[1]}\\s*:\\s*)${escapeRe(m[2])}(\\s*(?:[;}]|!important))`)
    if (!rule.test(out)) continue
    out = out.replace(rule, `$1var(--pad-${nearest.n})$2`)
    changes.push(`${f.selector} ${m[1]} ${m[2]} -> var(--pad-${nearest.n})`)
  }
  return { html: out, changes }
}
