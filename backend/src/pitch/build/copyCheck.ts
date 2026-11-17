import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { Facts } from '../types'

// Adapter to the copy validator (card B5, pitch/validateCopy.ts, written in
// parallel). When that module exists it is used; until then a local stub with
// the same signature runs the core B5 rules. Switching is automatic.

export interface CopyIssue { kind: string; text: string; message: string; selector?: string }
export type ValidateCopy = (html: string, facts: Facts) => CopyIssue[]
export type FallbackLines = (facts: Facts) => unknown

const CopyIssueSchema = z.object({ kind: z.string(), text: z.string(), message: z.string(), selector: z.string().optional() }).passthrough()

interface Module { validateCopy?: unknown; fallbackLines?: unknown }

function loadB5(): Module | null {
  const base = path.join(__dirname, '..', 'validateCopy')
  if (!['.ts', '.js'].some(ext => fs.existsSync(base + ext))) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require(base) as Module
  } catch (e) {
    process.stderr.write(`copyCheck: validateCopy exists but did not load (${(e as Error).message}); using the stub\n`)
    return null
  }
}

let mod: Module | null | undefined

export function copySource(): 'B5' | 'stub' {
  mod ??= loadB5()
  return typeof mod?.validateCopy === 'function' ? 'B5' : 'stub'
}

export function copyCheck(html: string, facts: Facts): CopyIssue[] {
  mod ??= loadB5()
  if (typeof mod?.validateCopy === 'function') {
    const raw: unknown = (mod.validateCopy as ValidateCopy)(html, facts)
    return z.array(CopyIssueSchema).parse(raw).map(i => ({ kind: i.kind, text: i.text, message: i.message, ...(i.selector ? { selector: i.selector } : {}) }))
  }
  return stubValidate(html, facts)
}

// B5's fallbackLines when present (any list or record of strings), else none.
export function fallbackText(facts: Facts): string[] {
  mod ??= loadB5()
  if (typeof mod?.fallbackLines !== 'function') return []
  const raw: unknown = (mod.fallbackLines as FallbackLines)(facts)
  const r = z.union([z.array(z.string()), z.record(z.string())]).safeParse(raw)
  return r.success ? (Array.isArray(r.data) ? r.data : Object.values(r.data)) : []
}

// ---------- stub (until B5 lands) ----------

const BANNED: Array<[RegExp, string]> = [
  [/\blicen[cs]ed\b/i, 'licensed'], [/\binsured\b/i, 'insured'], [/\bbonded\b/i, 'bonded'], [/\bguarantee[ds]?\b/i, 'guaranteed'],
  [/\b24\s*\/\s*7\b|\b24 hours\b/i, '24/7'], [/\bbest\b/i, 'best'], [/\bnumber one\b|#1\b|\bno\.? 1\b/i, 'number one'],
  [/\b\d+\+?\s+years?\b|\bsince (18|19|20)\d\d\b/i, 'years'],
]

const visible = (html: string): string =>
  html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ')

function factText(f: Facts): string {
  return JSON.stringify(f).replace(/\\u2019|’/g, "'").toLowerCase()
}

function stubValidate(html: string, facts: Facts): CopyIssue[] {
  const text = visible(html), known = factText(facts), digitsKnown = known.replace(/\D/g, ' ')
  const out: CopyIssue[] = []
  for (const [re, kind] of BANNED) {
    const m = re.exec(text)
    if (m && !known.includes(m[0].toLowerCase())) out.push({ kind: 'banned-claim', text: m[0], message: `"${m[0]}" (${kind}) is not in Facts` })
  }
  for (const m of text.matchAll(/\d[\d,.]*/g)) {
    const n = m[0].replace(/[,.]$/, '').replace(/,/g, '')
    if (n.length >= 2 && !digitsKnown.includes(n.replace(/\D/g, '')) && !known.includes(n)) out.push({ kind: 'unsourced-number', text: m[0], message: `number ${m[0]} is not in Facts` })
  }
  return out
}
