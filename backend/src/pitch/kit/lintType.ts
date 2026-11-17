import type { LintFailure } from './kitLint'
import type { Applied, ParsedPage } from './page'
import { isRootSelector, resolveVars } from './page'
import { splitTop, isDarkMedia } from './cssReader'
import { describe } from './htmlReader'
import { BANNED_FONTS, MAX_SIZES } from './typeScale'
import { sectionElements } from './lintLayout'

// Type rules: size count, family count and banned faces, sizes via tokens.

const RELATIVE_SIZE = /^(inherit|initial|unset|revert|100%|1em|1rem|smaller|larger)$/i
const GENERIC = /^(serif|sans-serif|monospace|cursive|fantasy|ui-serif|ui-sans-serif|ui-monospace|ui-rounded|emoji|math|fangsong|inherit|initial|unset|revert)$/i

interface Located { el: string; decl: Applied }

// Every declaration of a property, from all rules (matched or not, since
// script-added classes are invisible statically) plus inline styles.
function everyDecl(p: ParsedPage, name: string): Located[] {
  const out: Located[] = []
  for (const r of p.rules) {
    if (isDarkMedia(r.media)) continue
    for (const d of r.decls) {
      if (d.prop === name) out.push({ el: r.selector, decl: { ...d, selector: r.selector, media: r.media, pseudo: false, inline: false } })
    }
  }
  for (const el of p.elements) {
    for (const d of p.declsFor(el)) if (d.inline && d.prop === name) out.push({ el: describe(el), decl: d })
  }
  return out
}

const norm = (v: string): string => v.replace(/\s+/g, ' ').trim().toLowerCase()

export function fontSizeCount(p: ParsedPage): LintFailure[] {
  const sizes = new Map<string, string>()
  for (const { decl } of everyDecl(p, 'font-size')) {
    const v = norm(resolveVars(decl.value, p.vars))
    if (v && !RELATIVE_SIZE.test(v) && !sizes.has(v)) sizes.set(v, decl.selector)
  }
  if (sizes.size <= MAX_SIZES) return []
  return [{ rule: 'font-size-count', message: `${sizes.size} distinct font sizes (max ${MAX_SIZES}): ${[...sizes.keys()].join(', ')}` }]
}

const primary = (value: string): string =>
  (splitTop(value, ',')[0] ?? '').replace(/^["']|["']$/g, '').trim().toLowerCase()

function linkFamilies(p: ParsedPage): string[] {
  return p.links.flatMap(h => [...h.matchAll(/family=([^:&;]+)/g)].map(m => decodeURIComponent(m[1]).replace(/\+/g, ' ').toLowerCase()))
}

export function fontFamilies(p: ParsedPage): LintFailure[] {
  const used = new Map<string, string>()
  for (const { decl } of everyDecl(p, 'font-family')) {
    const f = primary(resolveVars(decl.value, p.vars))
    if (f && !GENERIC.test(f) && !used.has(f)) used.set(f, decl.selector)
  }
  for (const f of linkFamilies(p)) if (!used.has(f)) used.set(f, '<link>')
  const out: LintFailure[] = []
  if (used.size > 2) out.push({ rule: 'font-families', message: `${used.size} font families (max 2): ${[...used.keys()].join(', ')}` })
  for (const [f, sel] of used) {
    if (BANNED_FONTS.includes(f)) out.push({ rule: 'font-families', message: `banned identity font "${f}"`, selector: sel })
  }
  return out
}

const RAW_LENGTH = /\d(px|rem|pt)\b/i

function rawSectionPadding(p: ParsedPage): LintFailure[] {
  const out: LintFailure[] = []
  for (const el of sectionElements(p)) {
    for (const d of p.declsFor(el)) {
      if (!/^padding(-block|-top|-bottom|-inline|-left|-right)?$/.test(d.prop) || d.value.includes('var(')) continue
      if (RAW_LENGTH.test(d.value)) out.push({ rule: 'tokens-only', message: `section padding "${d.prop}: ${d.value}" is not a token`, selector: d.selector })
    }
  }
  return out
}

// Sizes and section spacing only through custom properties.
export function tokensOnly(p: ParsedPage): LintFailure[] {
  const out: LintFailure[] = []
  for (const { el, decl } of everyDecl(p, 'font-size')) {
    if (isRootSelector(decl.selector) || decl.value.includes('var(') || !RAW_LENGTH.test(decl.value)) continue
    out.push({ rule: 'tokens-only', message: `raw font-size "${decl.value}" outside :root`, selector: decl.inline ? el : decl.selector })
  }
  const seen = new Set<string>()
  return [...out, ...rawSectionPadding(p)].filter(f => {
    const k = `${f.message}|${f.selector}`
    return seen.has(k) ? false : (seen.add(k), true)
  })
}
