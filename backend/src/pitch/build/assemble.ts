import type { Facts } from '../types'
import { jsonLdScript } from './jsonld'
import { clampSizes, snippet } from './snippets'
import { socialKit } from './social'
import type { Part } from './types'

// Step 4 of the builder: CODE assembles one self-contained HTML document.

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
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const conceptLabel = (f: Facts): string => `Redesign concept by Exchange Four for ${f.business.name.value}. Not the live site.`

// Code-owned base: one text edge (.wrap), the two section paddings, brand-tone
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
<meta name="robots" content="noindex, nofollow">
<link rel="canonical" href="${esc(p.facts.business.url)}">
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
  const urls = f.socials.map(s => s.value)
  if (!urls.length) return html.replace(SLOT, '')
  const links = `<div data-slot="socials">${socialKit().html(urls, f.business.name.value)}</div>`
  const filled = html.replace(SLOT, links)
  if (!/^<footer\b/i.test(html.trim()) || filled.includes('data-slot="socials"')) return filled
  return filled.replace(/<\/footer>\s*$/i, `<div class="wrap">${links}</div></footer>`)
}

// The concept label always ends the footer, whatever the builder wrote.
function withLabel(footer: string, f: Facts): string {
  if (footer.includes(conceptLabel(f))) return footer
  return footer.replace(/<\/footer>\s*$/i, `<p class="concept-label wrap">${esc(conceptLabel(f))}</p></footer>`)
}

export function assemble(p: PageInput): string {
  const ids = interactionIds(p.parts, p.callBar)
  const snips = ids.map(snippet)
  const social = p.facts.socials.length ? socialKit().css : ''
  const css = [p.tokensCss, baseCss(p.bodySize), p.sharedCss, social, ...snips.map(s => `/* ${s.id} */\n${s.css}`), ...p.parts.map(x => x.css), LABEL_CSS].filter(Boolean).join('\n')
  const header = p.parts.filter(x => x.row.kind === 'header').map(x => x.html).join('\n')
  const footer = withSocials(p.parts.filter(x => x.row.kind === 'footer').map(x => x.html).join('\n') || '<footer id="footer" data-section="footer"></footer>', p.facts)
  const main = withSocials(p.parts.filter(x => x.row.kind !== 'header' && x.row.kind !== 'footer').map(x => x.html).join('\n'), p.facts)
  const js = snips.filter(s => s.js).map(s => s.js).join('\n')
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

