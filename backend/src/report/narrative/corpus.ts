import { DEFECT_KEYS, applicableDefectKeys } from '../types'
import type { ReportData } from '../types'
import { FIXED_NUMBERS } from './words'

// What the narrative may say: every number, string, phone and position held in
// the measured part of ReportData, plus counts the data implies (list lengths,
// grid points, defect tallies). The validator and the fallback both read this,
// so a sentence built from it cannot fail the check that reads it.

export type ReportBody = Omit<ReportData, 'narrative'>

export interface NumberScope { direct: Set<number>; sub: Set<number> }

export interface Corpus {
  numbers: Set<number>
  lengths: Set<number>
  positions: Set<number>
  phones: Set<string>
  strings: string[]
  compact: string[]
  tokens: Set<string>
  questions: string[]
  scopes: NumberScope[]
}

export const NUMBER_RE = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g
export const PHONE_RE = /\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}\b/g
const POSITION_KEY = /position|^websiteBest$|^websiteReads$/i

export const compact = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')
export const num = (n: number): number => Number(n.toFixed(4))
export const toNumber = (raw: string): number => num(Number(raw.replace(/,/g, '')))
export const phoneDigits = (s: string): string => {
  const d = s.replace(/\D/g, '')
  return d.length === 11 && d.startsWith('1') ? d.slice(1) : d
}

function emptyCorpus(): Corpus {
  return {
    numbers: new Set(), lengths: new Set(), positions: new Set(), phones: new Set(),
    strings: [], compact: [], tokens: new Set(), questions: [], scopes: [],
  }
}

function addString(c: Corpus, s: string, scope: NumberScope): void {
  const t = s.trim()
  if (!t) return
  c.strings.push(t)
  c.compact.push(compact(t))
  for (const tok of t.toLowerCase().split(/[^a-z0-9'’]+/)) {
    if (!tok) continue
    c.tokens.add(tok)
    c.tokens.add(tok.replace(/['’]s$/, ''))
  }
  for (const m of t.match(PHONE_RE) ?? []) {
    c.phones.add(phoneDigits(m))
    c.numbers.add(Number(phoneDigits(m).slice(0, 3)))
  }
  for (const m of t.replace(PHONE_RE, ' ').match(NUMBER_RE) ?? []) { c.numbers.add(toNumber(m)); scope.sub.add(toNumber(m)) }
}

function addNumber(c: Corpus, n: number, key: string, scope: NumberScope, inCells: boolean): void {
  c.numbers.add(num(n))
  scope.sub.add(num(n))
  scope.direct.add(num(n))
  if (inCells || POSITION_KEY.test(key)) c.positions.add(num(n))
}

// Objects below the report root and its sections are the ones whose fields pair up (a tally, a grid, a profile row).
const PAIR_DEPTH = 2

function walk(c: Corpus, v: unknown, key: string, parent: NumberScope, inCells: boolean, depth: number): void {
  if (typeof v === 'string') { addString(c, v, parent); return }
  if (typeof v === 'number') { addNumber(c, v, key, parent, inCells); return }
  if (Array.isArray(v)) {
    c.lengths.add(v.length)
    c.numbers.add(v.length)
    parent.direct.add(v.length)
    for (const x of v) walk(c, x, key, parent, inCells, depth)
    return
  }
  if (v === null || typeof v !== 'object') return
  const scope: NumberScope = { direct: new Set(), sub: new Set() }
  if (depth >= PAIR_DEPTH) c.scopes.push(scope)
  for (const [k, x] of Object.entries(v)) walk(c, x, k, scope, inCells || k === 'cells', depth + 1)
  for (const n of scope.sub) parent.sub.add(n)
}

// Counts the data implies. Each is what checks.ts or a reader recounts from the rows.
function addDerived(c: Corpus, d: ReportBody): void {
  const add = (n: number): void => { c.numbers.add(n) }
  add(DEFECT_KEYS.length)
  add(d.findings.length)
  add(d.findings.filter(f => f.severity === 'critical').length)
  if (d.grids.status === 'ok') {
    const g = d.grids.grids
    add(g[0].cells.length * g[0].cells[0].length)
    add(g.reduce((a, x) => a + x.counted, 0))
    add(g.reduce((a, x) => a + x.top3, 0))
    add(g.reduce((a, x) => a + x.clientWins, 0))
  }
  if (d.website.status === 'ok') {
    add(applicableDefectKeys(d.website.defects).length)
    const states = DEFECT_KEYS.map(k => d.website.status === 'ok' ? d.website.defects[k].status : 'unchecked')
    for (const s of ['found', 'clear', 'unchecked']) add(states.filter(x => x === s).length)
  }
}

export function buildCorpus(report: ReportBody): Corpus {
  const c = emptyCorpus()
  const { staticContent, ...measured } = report
  const root: NumberScope = { direct: new Set(), sub: new Set() }
  walk(c, measured, '', root, false, 0)
  addString(c, staticContent.brand.name, root)
  addDerived(c, report)
  if (report.aiCheck.status === 'ok') c.questions = report.aiCheck.questions.map(q => q.text.toLowerCase())
  for (const n of FIXED_NUMBERS) c.numbers.add(n)
  return c
}

