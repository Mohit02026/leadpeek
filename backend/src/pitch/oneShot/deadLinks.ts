// A link whose href is "#", empty or javascript: goes nowhere, and the SEO gate rejects it. Code points such links at the top of the
// page instead and makes sure an element with id="top" exists, so a "back to top" or logo link still does something useful.

const DEAD = /(<a\b[^>]*?\shref\s*=\s*)(["'])(?:#|javascript:[^"']*|\s*)\2/gi

export function fixDeadLinks(html: string): string {
  if (!new RegExp(DEAD.source, 'i').test(html)) return html
  let out = html.replace(DEAD, '$1$2#top$2')
  if (!/\sid\s*=\s*["']top["']/i.test(out)) out = out.replace(/<body\b[^>]*>/i, m => `${m}<span id="top"></span>`)
  return out
}
