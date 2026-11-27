import type { OpenSeoResult } from '../../../services/openseo'

// Readers for the free audit tools. They take structuredContent first and fall back to the text only where
// the text is a plain list. A shape they do not recognise returns null, which the stage reports honestly
// (the shape of list_site_audits was never captured in research/seo-report/golden/glow/raw, so it is read
// tolerantly: see the AUDIT log lines).

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (o: Obj, ...keys: string[]): string | null => { for (const k of keys) { const v = o[k]; if (typeof v === 'string' && v.trim()) return v.trim() } return null }
const num = (o: Obj, ...keys: string[]): number | null => { for (const k of keys) { const v = o[k]; if (typeof v === 'number' && Number.isFinite(v)) return v } return null }
const day = (s: string | null): string | null => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null)

export const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

export interface ListedAudit { id: string; url: string; status: string; pages: number; date: string | null }

function listedFrom(o: Obj): ListedAudit | null {
  const id = str(o, 'id', 'auditId')
  const url = str(o, 'startUrl', 'url', 'start_url')
  if (!id || !url) return null
  const pages = num(o, 'pagesCrawled', 'pages', 'pageCount', 'pagesTotal', 'pages_crawled') ?? 0
  const date = day(str(o, 'completedAt', 'finishedAt', 'startedAt', 'createdAt', 'date'))
  return { id, url, status: (str(o, 'status') ?? '').toLowerCase(), pages, date }
}

function listText(text: string): ListedAudit[] | null {
  const rows: ListedAudit[] = []
  for (const line of text.split('\n')) {
    const id = UUID.exec(line)?.[0]
    const url = /https?:\/\/[^\s)]+/.exec(line)?.[0]
    if (!id || !url) continue
    const status = /\b(completed|failed|running|queued|cancelled|canceled|pending)\b/i.exec(line)?.[1]?.toLowerCase() ?? ''
    rows.push({ id, url, status, pages: Number(/(\d+)\s*(?:\/\s*\d+\s*)?pages?\b/i.exec(line)?.[1] ?? 0), date: day(/\d{4}-\d{2}-\d{2}/.exec(line)?.[0] ?? null) })
  }
  return rows.length || /\bno (?:site )?audits\b/i.test(text) ? rows : null
}

// null: the response was not recognised (not the same as "no audits").
export function parseAuditList(r: OpenSeoResult): ListedAudit[] | null {
  const s = r.structured
  const arr = Array.isArray(s) ? s : isObj(s) ? (['audits', 'items', 'results'].map(k => s[k]).find(Array.isArray) as unknown[] | undefined) : undefined
  if (arr) {
    const rows = arr.filter(isObj).map(listedFrom)
    return arr.length === 0 || rows.some(x => x !== null) ? rows.filter((x): x is ListedAudit => x !== null) : null
  }
  return listText(r.text)
}

export interface AuditStatus { state: string; crawled: number | null; total: number | null; errorCode: string | null; startUrl: string | null; finishedOn: string | null }

export function parseAuditStatus(r: OpenSeoResult): AuditStatus | null {
  const s = isObj(r.structured) && isObj(r.structured.status) ? r.structured.status : null
  if (s) {
    const state = str(s, 'status')
    if (!state) return null
    return { state: state.toLowerCase(), crawled: num(s, 'pagesCrawled'), total: num(s, 'pagesTotal'), errorCode: str(s, 'errorCode'), startUrl: str(s, 'startUrl'), finishedOn: day(str(s, 'completedAt', 'startedAt')) }
  }
  const state = /\b(completed|failed|running|queued|cancelled|canceled|pending)\b/i.exec(r.text)?.[1]?.toLowerCase()
  if (!state) return null
  const pages = /(\d+)\/(\d+) pages/.exec(r.text)
  return { state, crawled: pages ? Number(pages[1]) : null, total: pages ? Number(pages[2]) : null, errorCode: null, startUrl: null, finishedOn: null }
}

export interface AuditPageRow { url: string; statusCode: number; fetchClass: string; isIndexable: boolean; inSitemap: boolean }

function pageRow(o: Obj): AuditPageRow | null {
  const url = str(o, 'url')
  const status = num(o, 'statusCode', 'status')
  return url && status !== null ? { url, statusCode: status, fetchClass: str(o, 'fetchClass') ?? '', isIndexable: o.isIndexable === true, inSitemap: o.inSitemap === true } : null
}

export function parseAuditPages(r: OpenSeoResult): { rows: AuditPageRow[]; total: number } | null {
  const s = r.structured
  if (!isObj(s) || !Array.isArray(s.pages)) return null
  const rows = s.pages.filter(isObj).map(pageRow).filter((x): x is AuditPageRow => x !== null)
  if (s.pages.length > 0 && rows.length === 0) return null
  return { rows, total: num(s, 'total') ?? rows.length }
}

const SEVERITY: Record<string, 'critical' | 'warning' | 'notice'> = { critical: 'critical', warning: 'warning', info: 'notice', notice: 'notice' }

// One count per entry of `issues`, by severity. An entry whose severity is missing or unknown makes the whole
// count unreadable (null) rather than a guess.
export function parseIssueCounts(r: OpenSeoResult): { critical: number; warning: number; notice: number } | null {
  const s = r.structured
  if (!isObj(s) || !Array.isArray(s.issues)) return null
  const out = { critical: 0, warning: 0, notice: 0 }
  for (const i of s.issues) {
    const sev = isObj(i) ? SEVERITY[(str(i, 'severity') ?? '').toLowerCase()] : undefined
    if (!sev) return null
    out[sev]++
  }
  return out
}

export interface IssueTypeRow { type: string; title: string; severity: 'critical' | 'warning' | 'notice'; pages: number; examples: string[]; fix: string | null }
const SEVERITY_ORDER = { critical: 0, warning: 1, notice: 2 } as const

// The audit's own per-type summary (exact totals, not capped at the number of issue entries returned), with up to three example URLs
// and the audit's fix guidance taken from the entries. Worst severity first, then most pages. null when the summary is not there
// or an entry cannot be read, never a guess.
export function parseIssueTypes(r: OpenSeoResult): IssueTypeRow[] | null {
  const s = r.structured
  if (!isObj(s) || !Array.isArray(s.summary)) return null
  const rows: IssueTypeRow[] = []
  for (const e of s.summary) {
    const sev = isObj(e) ? SEVERITY[(str(e, 'severity') ?? '').toLowerCase()] : undefined
    const type = isObj(e) ? str(e, 'issueType') : null
    const title = isObj(e) ? str(e, 'title') : null
    const pages = isObj(e) ? num(e, 'count') : null
    if (!sev || !type || !title || pages === null || pages < 0) return null
    rows.push({ type, title, severity: sev, pages: Math.round(pages), examples: [], fix: null })
  }
  for (const i of Array.isArray(s.issues) ? s.issues : []) {
    if (!isObj(i)) continue
    const row = rows.find(x => x.type === str(i, 'issueType'))
    const url = str(i, 'url')
    if (!row) continue
    if (url && row.examples.length < 3 && !row.examples.includes(url)) row.examples.push(url.slice(0, 300))
    row.fix ??= str(i, 'howToFix')?.slice(0, 400) ?? null
  }
  return rows.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.pages - a.pages).slice(0, 40)
}

export function startedAuditId(r: OpenSeoResult): string | null {
  const s = r.structured
  return (isObj(s) ? str(s, 'auditId') : null) ?? UUID.exec(r.text)?.[0] ?? null
}

export const fetchSummary = (rows: AuditPageRow[]): string => [...new Set(rows.map(r => r.fetchClass).filter(Boolean))].join(', ') || 'no fetch result'
