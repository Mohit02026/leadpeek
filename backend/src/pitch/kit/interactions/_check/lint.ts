import type { Interaction } from '../index'

// Static rules from the card and the anti-AI gate that can be decided from the source alone.
// Names the C1 kit emits (kit/buildSystem.ts) plus --dur and --ease, which the kit does not emit.
const TOKEN_NAME = /^--(bg|surface|text|muted|accent|on-accent|border|accent-text|on-surface|on-surface-muted|edge|max|dur|ease|(font|size|pad|radius)-[A-Za-z0-9]+)$/
const VAR_WITH_FALLBACK = /var\(--[a-z0-9-]+(?:\s*,\s*[^()]*(?:\([^()]*\)[^()]*)*)?\)/gi

function stripDataUris(src: string): string {
  return src.replace(/data:image\/[a-z+]+[^"')\s]*/gi, 'data:')
}

function styleText(src: string): string {
  return (src.match(/<style[\s\S]*?<\/style>/gi) ?? []).join('\n')
}

function scriptText(src: string): string {
  return (src.match(/<script[\s\S]*?<\/script>/gi) ?? []).join('\n')
}

function usedTokens(src: string): string[] {
  const names = new Set<string>()
  for (const m of src.matchAll(/var\((--[a-z0-9-]+)/gi)) if (TOKEN_NAME.test(m[1])) names.add(m[1])
  return [...names]
}

function colourAndFontIssues(css: string): string[] {
  const out: string[] = []
  const bare = css.replace(VAR_WITH_FALLBACK, 'VAR')
  if (/#[0-9a-f]{3,8}\b/i.test(bare)) out.push('hard-coded hex colour outside a var() fallback')
  if (/\b(rgba?|hsla?|oklch|oklab)\(/i.test(bare)) out.push('hard-coded colour function outside a var() fallback')
  for (const m of css.matchAll(/font-family:\s*([^;}]+)/gi)) {
    if (!/var\(--font-/.test(m[1])) out.push(`font-family not from a token: ${m[1].trim()}`)
  }
  if (/gradient\(/i.test(css)) out.push('gradient found (no scrims or gradient fills)')
  if (/text-transform:\s*uppercase/i.test(css)) out.push('uppercase text-transform (tracked caps eyebrow tell)')
  return out
}

export function lintInteraction(item: Interaction): string[] {
  const src = stripDataUris(item.snippet)
  const issues = colourAndFontIssues(styleText(src))
  if (/\p{Extended_Pictographic}/u.test(src)) issues.push('emoji found')
  if (/[←-⇿➡]/.test(src)) issues.push('arrow glyph found')
  if (/console\./.test(scriptText(src))) issues.push('console call in script')
  const moves = /transition|animation|requestAnimationFrame|addEventListener\('scroll'/.test(src)
  if (moves && !/prefers-reduced-motion/.test(src)) issues.push('no prefers-reduced-motion path')
  if (/<link|<script[^>]+src=|@import|https?:\/\/[^"'\s)]+\.(css|js)/i.test(src)) issues.push('external dependency')
  if (/<img(?![^>]*\balt=)/i.test(src)) issues.push('img without alt')
  const used = usedTokens(src)
  const missing = used.filter((t) => !item.tokens.includes(t))
  if (missing.length) issues.push(`tokens used but not declared: ${missing.join(', ')}`)
  const unused = item.tokens.filter((t) => !used.includes(t))
  if (unused.length) issues.push(`tokens declared but not used: ${unused.join(', ')}`)
  return issues
}
