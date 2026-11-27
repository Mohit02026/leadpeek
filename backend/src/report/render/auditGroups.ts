import type { AuditIssueType } from '../types/website'
import { html, type Safe } from './esc'
import { fmtInt, plural } from './format'

// The audit names its problem types with keys like "multiple-h1". They are grouped for the reader by what part of the page they
// touch. A key that matches nothing lands in "Other", so a type the audit adds later is still shown and never dropped.
const CATEGORIES: Array<{ name: string; test: RegExp }> = [
  { name: 'Headings', test: /h1|heading/ },
  { name: 'Titles and descriptions', test: /title|meta-desc|description/ },
  { name: 'Images', test: /image|img|alt-|-alt/ },
  { name: 'Links and indexing', test: /link|redirect|broken|404|canonical|anchor|index|robots|sitemap|crawl/ },
  { name: 'Structured data', test: /schema|structured|json-ld/ },
  { name: 'Speed and size', test: /speed|slow|size|large|compress|lcp|cls|performance/ },
]

export const categoryOf = (type: string): string => CATEGORIES.find(c => c.test.test(type.toLowerCase()))?.name ?? 'Other'

export interface AuditGroup { name: string; worst: AuditIssueType['severity']; items: AuditIssueType[] }

const RANK = { critical: 0, warning: 1, notice: 2 } as const

// Worst category first (by its worst severity, then by the most pages one of its problems touches); inside a category the problems keep
// the order they arrive in, which is worst first.
export function groupAudit(types: AuditIssueType[]): AuditGroup[] {
  const by = new Map<string, AuditIssueType[]>()
  for (const t of types) by.set(categoryOf(t.type), [...(by.get(categoryOf(t.type)) ?? []), t])
  const top = (g: AuditIssueType[]): number => Math.max(...g.map(t => t.pages))
  return [...by].map(([name, items]) => ({ name, items, worst: items.reduce((w, t) => (RANK[t.severity] < RANK[w] ? t.severity : w), items[0].severity) }))
    .sort((a, b) => RANK[a.worst] - RANK[b.worst] || top(b.items) - top(a.items))
}

const chipClass = (s: string): string => (s === 'critical' ? 'crit' : s === 'warning' ? 'warn' : 'na')

// One row per category: the worst severity as a chip, the category, then its biggest problems with the pages each one touches.
export function auditRows(groups: AuditGroup[], maxGroups: number, maxItems: number): Safe[] {
  return groups.slice(0, maxGroups).map(g => {
    const shown = g.items.slice(0, maxItems).map(t => `${t.title} (${fmtInt(t.pages)})`)
    const rest = g.items.length - shown.length
    const text = rest > 0 ? `${shown.join(', ')}, and ${fmtInt(rest)} more` : shown.join(', ')
    return html`<div class="arow"><span class="chipst ${chipClass(g.worst)}">${g.worst.toUpperCase()}</span><b class="cat">${g.name}</b><span class="it">${text}</span></div>`
  })
}

// shown: how many areas the page has room for; when the audit has more, the line says so.
export const kindsLine = (groups: AuditGroup[], pages: number, shown: number): string => {
  const kinds = groups.reduce((n, g) => n + g.items.length, 0)
  const cut = groups.length > shown ? ` · worst ${fmtInt(shown)} of ${fmtInt(groups.length)} areas` : ''
  return `${fmtInt(pages)} ${plural(pages, 'page', 'pages')} checked · ${fmtInt(kinds)} ${plural(kinds, 'kind', 'kinds')} · counts are pages affected${cut}`
}
