// Text on a flat band. A block whose background is a band token (--band-N) must carry the matching text token
// (--on-band-N); the builder often leaves --text or --muted in the block's own CSS (black on a black footer, 1:1).
// This rewrites those colours inside any rule scoped under such a block, and gives the block itself an
// explicit colour. Pure string work on the page's <style> text; the fix is idempotent.

const RULE = /([^{}@]+)\{([^{}]*)\}/g
const BAND_BG = /background(?:-color)?\s*:\s*var\(--band-(\d)\)/i
const COLOUR = /((?:^|[;\s])(?:color|fill|stroke)\s*:\s*)var\(--(?:text|muted)\)/gi
const BORDER = /((?:^|[;\s])border(?:-color|-top|-bottom|-left|-right)?\s*:[^;]*?)var\(--(?:text|border)\)/gi

const roots = (selector: string): string[] =>
  selector.split(',').map(s => s.trim().split(/[\s>+~]/)[0]).filter(Boolean)

// A selector belongs to a band block when one of its comma parts starts with that block's root selector.
const under = (selector: string, root: string): boolean =>
  selector.split(',').some(part => {
    const p = part.trim()
    return p === root || (p.startsWith(root) && /^[\s>+~.:[#]/.test(p.slice(root.length)))
  })

export function fixBandText(css: string): { css: string; changes: string[] } {
  const bands = new Map<string, number>()
  for (const m of css.matchAll(RULE)) {
    const n = BAND_BG.exec(m[2])?.[1]
    if (n) for (const r of roots(m[1])) bands.set(r, Number(n))
  }
  if (bands.size === 0) return { css, changes: [] }
  const changes: string[] = []
  const out = css.replace(RULE, (whole, sel: string, decl: string) => {
    const hit = [...bands].find(([root]) => under(sel, root))
    if (!hit) return whole
    const on = `var(--on-band-${hit[1]})`
    let next = decl.replace(COLOUR, `$1${on}`).replace(BORDER, `$1${on}`)
    const isRoot = roots(sel).some(r => r === hit[0]) && sel.trim().split(',').some(p => p.trim() === hit[0]) && BAND_BG.test(decl)
    if (isRoot && !/(^|[;\s])color\s*:/i.test(next)) next = ` color: ${on};${next}`
    // The icon kit colours its links from --icon-fg; a band must set it, or the icons keep the page text colour.
    if (isRoot && !/--icon-fg\s*:/i.test(next)) next = ` --icon-fg: ${on};${next}`
    if (next === decl) return whole
    changes.push(`${sel.trim().slice(0, 60)} text colour -> ${on}`)
    return `${sel}{${next}}`
  })
  return { css: out, changes }
}

// Applies fixBandText to every <style> block of a page.
export function fixBandTextInPage(html: string): { html: string; changes: string[] } {
  const changes: string[] = []
  const out = html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_w, open: string, css: string, close: string) => {
    const r = fixBandText(css)
    changes.push(...r.changes)
    return `${open}${r.css}${close}`
  })
  return { html: out, changes }
}
