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
  if (k === 'photos') return JSON.stringify([factValue(f, 'photos.hero'), factValue(f, 'photos.supporting')])
  if (k === 'trade') return f.business.trade.replace(/-/g, ' ')
  if (k === 'site') return f.business.url
  const v = factValue(f, k)
  return v === null ? null : JSON.stringify(v)
}

function grounded(text: string, source: string): boolean {
  const t = norm(text), s = norm(source).replace(/\\"/g, '"').replace(/\\n/g, ' ')
  if (s.includes(t)) return true
  // A heading that contains the cited name or city ("Treatments at Numa Spa, Newport News" cited to business.name) is grounded in it.
  const bare = s.replace(/^"|"$/g, '')
  if (bare.length >= 3 && bare.length <= 60 && !bare.includes('{') && t.includes(bare)) return true
  const d = digits(text)
  // A phone or number written in another format still matches on its digits.
  return d.length >= 3 && !/[a-z]{2}/i.test(text.replace(/^tel:/i, '')) && digits(source).includes(d)
}

// Numbers, links and phone numbers must trace to Facts. Plain wording (a label, a sentence) and names are checked on the
// finished page by the copy validator, so an audit miss on them is not worth a rebuild round.
const risky = (text: string): boolean => /\d|https?:|tel:|mailto:|@/i.test(text)

// Items such as "Dr Kenneth Ortiz" / "Medical Director" list several pieces; each is looked for.
const pieces = (text: string): string[] => text.split(/"?\s+\/\s+"?/).map(s => s.replace(/^"|"$/g, '').trim()).filter(Boolean)

const numbersIn = (text: string): string[] => text.match(/\d[\d,.]*\d|\d/g) ?? []
const numbersOnly = (text: string): boolean => !/https?:|tel:|mailto:|@/i.test(text) && numbersIn(text).length > 0

export function auditIssues(items: AuditItem[], f: Facts, ledger: LedgerRow[]): string[] {
  const out: string[] = []
  const everything = `${JSON.stringify(f)}\n${clientUrls(f, ledger).join('\n')}`
  for (const it of items) {
    const src = sourceText(f, ledger, it.key)
    if (src !== null && grounded(it.text, src)) continue
    // Cited under the wrong key, or a composite: accepted when every piece is somewhere in Facts.
    if (pieces(it.text).every(piece => grounded(piece, everything))) continue
    if (!risky(it.text)) continue
    // A sentence whose only risky parts are numbers that Facts carries ("622 Google reviews") is grounded.
    if (numbersOnly(it.text) && numbersIn(it.text).every(n => grounded(n, everything))) continue
    out.push(src === null
      ? `audit: "${it.text}" names key "${it.key}", which is not in FACTS or has no value`
      : `audit: "${it.text}" is not in FACTS ${rootKey(it.key)}; remove it from the page or use the exact FACTS wording`)
  }
  return out
}
