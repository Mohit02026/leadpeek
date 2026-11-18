import type { Facts } from '../types'
import { clientUrls } from './facts'
import { factValue } from './rowFacts'
import type { AuditItem } from './reply'
import type { LedgerRow } from './types'

// Quote-first grounding: before its HTML the builder lists every number, proper
// noun and link it uses with the FACTS key it came from. Code checks each item
// against that key's value; an item with no source fails the build (and is fed
// back on the rebuild). The copy validator (B5) separately catches what the
// audit forgot to list.

const norm = (s: string): string => s
  .replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/gi, ' ')
  .replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
  .toLowerCase().replace(/\s+/g, ' ').trim()

const digits = (s: string): string => s.replace(/\D/g, '')

// "services[3].name", "reviews.2", "FACTS.phone" -> the top-level key the prompt showed.
export function rootKey(key: string): string {
  const k = key.replace(/^facts\./i, '').replace(/[`'"]/g, '').trim()
  if (/^business\.(name|city)/i.test(k)) return k.slice(0, 13).toLowerCase() === 'business.name' ? 'business.name' : 'business.city'
  if (/^photos\.(hero|supporting)/i.test(k)) return /hero/i.test(k) ? 'photos.hero' : 'photos.supporting'
  // The prompt shows highlights lists and index subsets ("highlights.team#0,1"); the audit checks against the whole list.
  const hl = /^highlights\.(founded|credentials|team|offers|differentiators)/i.exec(k)
  if (hl) return `highlights.${hl[1].toLowerCase()}`
  return k.split('#')[0].split(/[.[\s(]/)[0]
}

function sourceText(f: Facts, ledger: LedgerRow[], key: string): string | null {
  const k = rootKey(key)
  if (/^client_?urls$/i.test(k)) return clientUrls(f, ledger).join('\n')
  if (k === 'trade') return f.business.trade.replace(/-/g, ' ')
  if (k === 'site') return f.business.url
  const v = factValue(f, k)
  return v === null ? null : JSON.stringify(v)
}

function grounded(text: string, source: string): boolean {
  const t = norm(text), s = norm(source).replace(/\\"/g, '"').replace(/\\n/g, ' ')
  if (s.includes(t)) return true
  const d = digits(text)
  // A phone or number written in another format still matches on its digits.
  return d.length >= 3 && !/[a-z]{2}/i.test(text.replace(/^tel:/i, '')) && digits(source).includes(d)
}

export function auditIssues(items: AuditItem[], f: Facts, ledger: LedgerRow[]): string[] {
  const out: string[] = []
  for (const it of items) {
    const src = sourceText(f, ledger, it.key)
    if (src === null) { out.push(`audit: "${it.text}" names key "${it.key}", which is not in FACTS or has no value`); continue }
    if (!grounded(it.text, src)) out.push(`audit: "${it.text}" is not in FACTS ${rootKey(it.key)}; remove it from the page or use the exact FACTS wording`)
  }
  return out
}
