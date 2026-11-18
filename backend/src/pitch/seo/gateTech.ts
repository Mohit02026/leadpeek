import type { EvalFailure } from '../types'
import { fail } from '../qa/context'
import type { PageModel } from '../qa/pageModel'
import { headTags } from './tags'

// Technical checks on the markup: unique ids, balanced tags, page weight, no render-blocking
// scripts, web fonts that swap.

const block = (check: string, msg: string, selector?: string): EvalFailure => fail(check, 'block', msg, selector ? { selector } : {})
const MAX_BYTES = 1_500_000
const PAIRED = ['div', 'section', 'main', 'header', 'footer', 'nav', 'ul', 'ol', 'li', 'p', 'a', 'button', 'figure', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'article', 'aside', 'blockquote', 'table']

function balanced(html: string): EvalFailure[] {
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi, '')
  const out: EvalFailure[] = []
  for (const t of PAIRED) {
    const open = (src.match(new RegExp(`<${t}(?=[\\s>/])`, 'gi')) ?? []).length
    const close = (src.match(new RegExp(`</${t}\\s*>`, 'gi')) ?? []).length
    if (open !== close) out.push(block('seo-html-balance', `<${t}> opens ${open} times and closes ${close} times`, t))
  }
  return out
}

function duplicateIds(p: PageModel): EvalFailure[] {
  const seen = new Set<string>()
  const out: EvalFailure[] = []
  for (const e of p.els) {
    const id = e.attrs.id
    if (!id) continue
    if (seen.has(id)) out.push(block('seo-dup-id', `id "${id}" is used more than once`, `#${id}`))
    seen.add(id)
  }
  return out
}

function scripts(html: string): EvalFailure[] {
  const out: EvalFailure[] = []
  for (const m of html.matchAll(/<script\b([^>]*)\bsrc=["'][^"']+["']([^>]*)>/gi)) {
    if (!/\b(async|defer)\b|type=["']module["']/i.test(m[1] + m[2])) out.push(block('seo-script-blocking', 'an external script has no async or defer'))
  }
  return out
}

function fonts(html: string): EvalFailure[] {
  return headTags(html).filter(t => t.tag === 'link' && /fonts\.googleapis\.com\/css/i.test(t.attrs.href ?? '') && !/display=swap/i.test(t.attrs.href ?? ''))
    .map(() => block('seo-font-swap', 'the Google Fonts link has no display=swap'))
}

export function techFailures(html: string, p: PageModel): EvalFailure[] {
  const out = [...balanced(html), ...duplicateIds(p), ...scripts(html), ...fonts(html)]
  const bytes = Buffer.byteLength(html)
  if (bytes > MAX_BYTES) out.push(block('seo-weight', `the page is ${Math.round(bytes / 1024)} KB, max ${Math.round(MAX_BYTES / 1024)} KB`))
  return out
}
