import type { Facts, SectionMapRow } from '../types'
import { MOTION_CSS, MOTION_JS } from '../kit/motion'
import { seoMeta } from '../seo/head'
import { secureSocial } from '../seo/urls'
import { jsonLdScript } from './jsonld'
import { clampSizes, snippet } from './snippets'
import { socialKit } from './social'
import type { Part } from './types'

// Step 4 of the builder: CODE assembles one self-contained HTML document.

// The row's padding hint becomes the section's class; airy is the default --pad-1 and sets none.
const PAD_CLASS: Record<'airy' | 'normal' | 'tight', string | null> = { airy: null, normal: 'pad-2', tight: 'pad-3' }
const PAD_CLASSES = ['pad-1', 'pad-2', 'pad-3']
const CLASS_ATTR = /\sclass\s*=\s*("([^"]*)"|'([^']*)')/i

// A flush section keeps no padding, so the hint does not apply to it.
export function withPadding(html: string, padding: SectionMapRow['padding']): string {
  const trimmed = html.trim()
  const open = /^<section\b[^>]*>/i.exec(trimmed)?.[0]
  if (!padding || !open) return html
  const cls = CLASS_ATTR.exec(open)
  const names = (cls?.[2] ?? cls?.[3] ?? '').split(/\s+/).filter(Boolean)
  if (names.includes('flush')) return html
  const want = PAD_CLASS[padding]
  const next = [...names.filter(n => !PAD_CLASSES.includes(n)), ...(want ? [want] : [])]
  const attr = next.length ? ` class="${next.join(' ')}"` : ''
  const tag = cls ? open.replace(cls[0], attr) : open.replace(/^<section/i, `<section${attr}`)
  return tag + trimmed.slice(open.length)
}

export interface PageInput {
  facts: Facts
  title: string
  meta: string
  tokensCss: string
  fontsHref: string
  bodySize: number
  sharedCss: string
  sizeSteps: number
  parts: Part[]
  callBar: string | null
  // PITCH_MOTION=1: the designer's motion kit, tagged at runtime (kit/motion.ts). Off keeps the page byte-identical.
  motion?: boolean
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const conceptLabel = (f: Facts): string => `Redesign concept by Exchange Four for ${f.business.name.value}. Not the live site.`

// Code-owned base: one text edge (.wrap), the section paddings, brand-tone
// image fallback, focus rings, skip link, reduced-motion path.
export function baseCss(bodySize: number): string {
  return `*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--font-body); font-size: var(--size-${bodySize}); line-height: 1.55; -webkit-font-smoothing: antialiased; overflow-wrap: break-word; }
h1, h2, h3, h4 { margin: 0; font-family: var(--font-display); line-height: 1.1; text-wrap: balance; }
p, ul, ol, figure, blockquote, dl, dd { margin: 0; }
img, svg { display: block; max-width: 100%; height: auto; }
img { background-color: var(--band-1, var(--surface)); color: var(--on-surface); }
a { color: inherit; }
a:focus-visible, button:focus-visible, [tabindex]:focus-visible { outline: 3px solid var(--accent-text); outline-offset: 3px; }
.wrap { width: min(var(--max), 100% - 2 * var(--edge)); margin-inline: auto; }
main > section { padding-block: var(--pad-1); }
main > section.pad-2 { padding-block: var(--pad-2); }
main > section.pad-3 { padding-block: var(--pad-3, var(--pad-1)); }
main > section.flush { padding-block: 0; }
.skip-link { position: absolute; left: 8px; top: -200px; z-index: 50; background: var(--bg); color: var(--text); min-height: 44px; display: inline-flex; align-items: center; }
.skip-link:focus { top: 8px; }
.concept-label { font-size: var(--size-1); color: var(--muted); }
.floor-list { list-style: none; display: grid; gap: 8px; }
[data-floor] h1, [data-floor] h2 { margin-bottom: 24px; }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
}`
}

// The label takes the footer's own text colour: the footer may sit on a band where --muted fails contrast.
// Kept out of baseCss because baseCss is part of every builder prompt (cache keys).
const LABEL_CSS = 'footer .concept-label { color: inherit; padding-block: 8px; }'

function interactionIds(parts: Part[], callBar: string | null): string[] {
  const ids = new Set<string>()
  for (const p of parts) for (const m of p.html.matchAll(/data-ix="([a-z0-9-]+)"/g)) ids.add(m[1])
  if (callBar) ids.add('sticky-call-bar')
  return [...ids].sort()
}

function head(p: PageInput, css: string): string {
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.meta)}">
${seoMeta({ facts: p.facts, title: p.title, meta: p.meta, mode: 'preview' })}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(p.fontsHref)}">
${jsonLdScript(p.facts)}
<style>
${css}
</style>
</head>`
}

const SLOT = /<div\b[^>]*data-slot="socials"[^>]*>[\s\S]*?<\/div>/gi

// Social profiles are code-owned icon links: every slot the builder placed is
// filled, and the footer always gets one (appended when the builder left none).
export function withSocials(html: string, f: Facts): string {
  const urls = f.socials.map(s => secureSocial(s.value))
  if (!urls.length) return html.replace(SLOT, '')
  const links = `<div data-slot="socials">${socialKit().html(urls, f.business.name.value)}</div>`
  const filled = html.replace(SLOT, links)
  if (!/^<footer\b/i.test(html.trim()) || filled.includes('data-slot="socials"')) return filled
  return filled.replace(/<\/footer>\s*$/i, `<div class="wrap">${links}</div></footer>`)
}

// The concept label always ends the footer, whatever the builder wrote.
// A builder reply that closes the footer twice (the page then has an unbalanced </footer>) loses its trailing extras here.
export function balanceFooter(footer: string): string {
  const opens = (footer.match(/<footer(?=[\s>])/gi) ?? []).length
  let out = footer
  while ((out.match(/<\/footer\s*>/gi) ?? []).length > opens) out = out.replace(/\s*<\/footer\s*>(?![\s\S]*<\/footer\s*>)/i, '')
  return out
}

function withLabel(footerHtml: string, f: Facts): string {
  const footer = balanceFooter(footerHtml)
  if (footer.includes(conceptLabel(f))) return footer
  return footer.replace(/<\/footer>\s*$/i, `<p class="concept-label wrap">${esc(conceptLabel(f))}</p></footer>`)
}

export function assemble(p: PageInput): string {
  const ids = interactionIds(p.parts, p.callBar)
  const snips = ids.map(snippet)
  const social = p.facts.socials.length ? socialKit().css : ''
  const css = [p.tokensCss, baseCss(p.bodySize), p.sharedCss, social, ...snips.map(s => `/* ${s.id} */\n${s.css}`), ...p.parts.map(x => x.css), LABEL_CSS, ...(p.motion ? [MOTION_CSS] : [])].filter(Boolean).join('\n')
  const header = p.parts.filter(x => x.row.kind === 'header').map(x => x.html).join('\n')
  const footer = withSocials(p.parts.filter(x => x.row.kind === 'footer').map(x => x.html).join('\n') || '<footer id="footer" data-section="footer"></footer>', p.facts)
  const main = withSocials(p.parts.filter(x => x.row.kind !== 'header' && x.row.kind !== 'footer').map(x => withPadding(x.html, x.row.padding)).join('\n'), p.facts)
  const js = [...snips.filter(s => s.js).map(s => s.js), ...(p.motion ? [MOTION_JS] : [])].join('\n')
  return `<!doctype html>
<html lang="en">
${head(p, css)}
<body>
<a class="skip-link" href="#main">Skip to content</a>
${header}
<main id="main">
${main}
</main>
${withLabel(footer, p.facts)}
${p.callBar ?? ''}
${js ? `<script>\n${js}\n</script>` : ''}
</body>
</html>
`
}

