// Rebuilds an existing page on generated tokens: drops the page's own token
// blocks, inserts the generated CSS, renames token references and swaps the
// Google Fonts link. Used by kitCheck to re-run v3 on a generated system.

export interface SwapPlan {
  tokensCss: string
  // Exact source blocks to remove (the page's own :root / token media blocks).
  drop: string[]
  // Old custom property -> new one, applied to var(--old) references only.
  rename: Record<string, string>
  // Literal replacements for colours written outside tokens.
  replace: Array<[string, string]>
  fontsHref: string
  extraCss?: string
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function renameVars(css: string, rename: Record<string, string>): string {
  let out = css
  for (const [from, to] of Object.entries(rename)) {
    out = out.replace(new RegExp(`var\\(\\s*${escape(from)}\\s*([,)])`, 'g'), `var(${to}$1`)
  }
  return out
}

export function swapTokens(html: string, plan: SwapPlan): string {
  let out = html
  for (const block of plan.drop) {
    if (!out.includes(block)) throw new Error(`swapTokens: block not found: ${block.slice(0, 60)}`)
    out = out.replace(block, '')
  }
  out = renameVars(out, plan.rename)
  for (const [from, to] of plan.replace) out = out.split(from).join(to)
  out = out.replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2\?[^"]*" rel="stylesheet">/, `<link href="${plan.fontsHref}" rel="stylesheet">`)
  return out.replace('<style>\n', `<style>\n${plan.tokensCss}${plan.extraCss ?? ''}`)
}
