import type { CssRule, Decl } from './cssReader'
import { isDarkMedia, parseCss, parseDecls } from './cssReader'
import type { El } from './htmlReader'
import { allElements, parseHtml } from './htmlReader'
import { hasPseudoElement, matchesComplex, selectorList } from './selector'

// One parsed page shared by every kitLint rule: element tree, CSS rules,
// custom properties and a per-element declaration lookup.

export interface Applied extends Decl { selector: string; media: string | null; pseudo: boolean; inline: boolean }

export interface ParsedPage {
  root: El
  elements: El[]
  rules: CssRule[]
  vars: Map<string, string>
  links: string[]
  declsFor: (el: El) => Applied[]
}

const isRootSelector = (sel: string): boolean => selectorList(sel).every(s => /^(:root|html)$/i.test(s.trim()))

// Base custom properties: :root/html rules outside @media; later wins.
function collectVars(rules: CssRule[]): Map<string, string> {
  const vars = new Map<string, string>()
  for (const r of rules) {
    if (r.media || !isRootSelector(r.selector)) continue
    for (const d of r.decls) if (d.prop.startsWith('--')) vars.set(d.prop, d.value)
  }
  return vars
}

export function resolveVars(value: string, vars: Map<string, string>, depth = 0): string {
  if (depth > 12 || !value.includes('var(')) return value
  const next = value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g,
    (_m, name: string, fallback?: string) => vars.get(name) ?? fallback?.trim() ?? '')
  return next === value ? value : resolveVars(next, vars, depth + 1)
}

function applied(rule: CssRule, sel: string): Applied[] {
  return rule.decls.map(d => ({ ...d, selector: sel, media: rule.media, pseudo: hasPseudoElement(sel), inline: false }))
}

function buildLookup(elements: El[], rules: CssRule[]): (el: El) => Applied[] {
  const map = new Map<El, Applied[]>()
  for (const el of elements) {
    const own: Applied[] = []
    for (const rule of rules) {
      for (const sel of selectorList(rule.selector)) {
        if (matchesComplex(el, sel.replace(/::?(before|after)\b/gi, ''))) own.push(...applied(rule, sel))
      }
    }
    if (el.attrs.style) own.push(...parseDecls(el.attrs.style).map(d => ({ ...d, selector: '[style]', media: null, pseudo: false, inline: true })))
    map.set(el, own)
  }
  return el => map.get(el) ?? []
}

export function parsePage(html: string): ParsedPage {
  const root = parseHtml(html)
  const elements = allElements(root)
  const css = elements.filter(e => e.tag === 'style').map(e => e.text).join('\n')
  const rules = parseCss(css)
  const links = elements.filter(e => e.tag === 'link').map(e => e.attrs.href ?? '')
  return { root, elements, rules, vars: collectVars(rules), links, declsFor: buildLookup(elements, rules) }
}

export const nonDarkRules = (p: ParsedPage): CssRule[] => p.rules.filter(r => !isDarkMedia(r.media))
export { isRootSelector }

export function prop(decls: Applied[], name: string | RegExp): Applied[] {
  return decls.filter(d => (typeof name === 'string' ? d.prop === name : name.test(d.prop)))
}
