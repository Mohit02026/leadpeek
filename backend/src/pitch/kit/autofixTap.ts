import type { EvalFailure } from '../types'

// Tap targets under 44px: the render check names each element (a class or id selector), and a minimum box fixes it
// without touching copy or layout structure. The rules sit in one <style data-autofix="tap"> block; running it again
// with the same failures changes nothing. A bare tag selector ("a") is skipped: it would resize every link on the page.

const TAG = '<style data-autofix="tap">'
const RULE_BODY = 'display:inline-flex;align-items:center;min-height:44px;min-width:44px'
const SPECIFIC = /[.#][A-Za-z_-][\w-]*/

const existing = (html: string): string[] => {
  const m = /<style data-autofix="tap">([\s\S]*?)<\/style>/.exec(html)
  return m ? [...m[1].matchAll(/([^{}]+)\{[^}]*\}/g)].map(x => x[1].trim()) : []
}

export function tapFix(html: string, failures: EvalFailure[]): { html: string; changes: string[] } {
  const have = existing(html)
  const wanted = [...new Set(failures.filter(f => f.check === 'tap' && f.selector && SPECIFIC.test(f.selector)).map(f => f.selector as string))]
  const fresh = wanted.filter(s => !have.includes(s))
  if (fresh.length === 0) return { html, changes: [] }
  const rules = [...have, ...fresh].map(s => `${s}{${RULE_BODY}}`).join('\n')
  const block = `${TAG}\n${rules}\n</style>`
  const out = /<style data-autofix="tap">[\s\S]*?<\/style>/.test(html)
    ? html.replace(/<style data-autofix="tap">[\s\S]*?<\/style>/, () => block)
    : html.replace(/<\/head>/i, () => `${block}\n</head>`)
  return { html: out, changes: fresh.map(s => `${s} -> 44px minimum box`) }
}
