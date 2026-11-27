import type { OpenSeoResult } from '../../services/openseo'
import { SiteAudit } from '../types/website'
import type { CollectContext, ToolSession } from './context'
import { fetchSummary, parseAuditList, parseAuditPages, parseAuditStatus, parseIssueCounts, parseIssueTypes, startedAuditId } from './siteAudit/parse'
import type { AuditPageRow, AuditStatus, ListedAudit } from './siteAudit/parse'
import { failure } from './siteAudit/types'
import type { AuditResult } from './siteAudit/types'
import { resolveReachableOrigin } from './website/origin'
import type { OriginOptions } from './website/origin'
import type { Getter } from './website/http'

// The OpenSEO site audit as a second source for the sitemap section (page 9). It runs before the
// website stage and is the only place run_site_audit (paid) may be called.
//   1. list_site_audits (free): completed audits of this host or its www/non-www twin with 5 or more
//      pages, newest first. A 1-page or fetch-error audit is a failed crawl, never reusable.
//   2. The newest one at most `maxAgeDays` old is read as is (get_audit_status, get_audit_pages,
//      get_audit_issues, all free). run_site_audit is not called.
//   3. Otherwise, when allowed, one new audit (50 pages, no JavaScript, no Lighthouse; the same options
//      as the v0 report) on the reachable origin, polled with the free get_audit_status.
// Whatever happens, the section never calls a thin audit clean: a failure comes back with its reason.

export const AUDIT_MAX_AGE_DAYS = 4
export const MIN_AUDIT_PAGES = 5
export const AUDIT_MAX_PAGES = 50
const PAGE_ROWS = 200
const POLL_LIMIT_MS = 5 * 60_000
const DAY_MS = 86_400_000

// RunSession satisfies this: callFresh skips the answer-from-memory rule so a poll sees the new state.
export interface AuditSession extends ToolSession { callFresh(name: string, args: Record<string, unknown>): Promise<OpenSeoResult> }
export type AuditContext = Omit<CollectContext, 'session'> & { session: AuditSession }

export interface AuditOptions {
  // Calendar date (YYYY-MM-DD) of the run; an audit's age is counted against it.
  runDate: string
  maxAgeDays: number
  allowNew: boolean
  get: Getter
  isPublic?: OriginOptions['isPublic']
  sleep?: (ms: number) => Promise<void>
  pollLimitMs?: number
  // Wraps the one paid call so the session opens its guard for it and nothing else.
  paid?: <T>(fn: () => Promise<T>) => Promise<T>
}

const bare = (h: string): string => h.replace(/^www\./, '').toLowerCase()
const realSleep = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))
export const ageDays = (from: string, to: string): number => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / DAY_MS)
const why = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').slice(0, 160)

const sameSite = (a: ListedAudit, domain: string): boolean => { try { return bare(new URL(a.url).hostname) === bare(domain) } catch { return false } }

// Completed audits of this site that read at least MIN_AUDIT_PAGES pages and carry a date, newest first.
export function reusable(list: ListedAudit[], domain: string): ListedAudit[] {
  return list.filter(a => sameSite(a, domain) && a.status === 'completed' && a.pages >= MIN_AUDIT_PAGES && a.date !== null)
    .sort((x, y) => (y.date ?? '').localeCompare(x.date ?? ''))
}

// Waits between polls: 5 s, 5 s, then 10 s, then 15 s, until the limit.
export function pollWaits(limitMs: number): number[] {
  const waits: number[] = []
  for (let total = 0, i = 0; total < limitMs; i++) { const w = i < 2 ? 5_000 : i < 4 ? 10_000 : 15_000; waits.push(w); total += w }
  return waits
}

function verdict(st: AuditStatus, rows: AuditPageRow[], total: number): string | null {
  if (st.state !== 'completed') return `the audit ended as "${st.state}"${st.errorCode ? ` (${st.errorCode})` : ''}`
  if (total < MIN_AUDIT_PAGES) return `it read ${total} page${total === 1 ? '' : 's'} (fetch: ${fetchSummary(rows)}); an audit of fewer than ${MIN_AUDIT_PAGES} pages is a failed crawl, not a clean site`
  if (!rows.some(r => r.fetchClass === 'ok')) return `none of its ${total} pages was fetched successfully (fetch: ${fetchSummary(rows)})`
  return null
}

interface Ref { id: string; url: string; date: string | null }

async function read(ctx: AuditContext, ref: Ref, reused: boolean, polled: AuditStatus | null): Promise<AuditResult> {
  const st = polled ?? parseAuditStatus(await ctx.session.callStructured('get_audit_status', { auditId: ref.id }))
  if (!st) return failure('unavailable', 'the audit status could not be read', reused, ref.id)
  const pages = parseAuditPages(await ctx.session.callStructured('get_audit_pages', { auditId: ref.id, limit: PAGE_ROWS }))
  if (!pages) return failure('unavailable', 'the audit pages could not be read', reused, ref.id)
  const bad = verdict(st, pages.rows, Math.max(pages.total, st.crawled ?? 0))
  if (bad) return failure('failed', bad, reused, ref.id)
  const issuesReply = await ctx.session.callStructured('get_audit_issues', { auditId: ref.id, limit: PAGE_ROWS })
  return build(ctx, ref, st, pages, parseIssueCounts(issuesReply), reused, parseIssueTypes(issuesReply))
}

function build(ctx: AuditContext, ref: Ref, st: AuditStatus, pages: { rows: AuditPageRow[]; total: number }, counts: ReturnType<typeof parseIssueCounts>, reused: boolean, types: ReturnType<typeof parseIssueTypes> = null): AuditResult {
  const listed = pages.rows.filter(r => r.inSitemap)
  const at = ctx.now()
  const evidence = SiteAudit.parse({
    auditId: ref.id, url: ref.url, auditedOn: ref.date ?? st.finishedOn ?? ctx.now().slice(0, 10), reused, pages: pages.total,
    issues: counts ? { ...counts, source: { tool: 'get_audit_issues', query: ref.id, at } } : null,
    ...(types ? { types } : {}),
    inSitemap: { pages: listed.length, httpErrors: listed.filter(r => r.statusCode >= 400).length, notIndexable: listed.filter(r => r.statusCode >= 200 && r.statusCode < 300 && !r.isIndexable).length },
    source: { tool: 'get_audit_pages', query: ref.id, at },
  })
  return { state: 'ok', evidence, rowsRead: pages.rows.length }
}

async function poll(ctx: AuditContext, o: AuditOptions, id: string): Promise<AuditStatus | string> {
  const sleep = o.sleep ?? realSleep
  const waits = pollWaits(o.pollLimitMs ?? POLL_LIMIT_MS)
  for (const wait of waits) {
    await sleep(wait)
    const st = parseAuditStatus(await ctx.session.callFresh('get_audit_status', { auditId: id }))
    if (!st) return 'the audit status could not be read'
    if (st.state === 'completed' || st.state === 'failed' || st.state.startsWith('cancel')) return st
  }
  const secs = Math.round(waits.reduce((a, b) => a + b, 0) / 1000)
  return `it did not finish within ${secs % 60 === 0 ? `${secs / 60} minutes` : `${secs} seconds`}`
}

async function runNew(ctx: AuditContext, o: AuditOptions): Promise<AuditResult> {
  const where = await resolveReachableOrigin(ctx.company.url, o.get, { isPublic: o.isPublic })
  if (!where.ok) return failure('unavailable', `no audit was started: ${where.reason}`, false)
  const url = `${where.origin}/`
  const start = (): Promise<OpenSeoResult> => ctx.session.callStructured('run_site_audit', { url, maxPages: AUDIT_MAX_PAGES, renderJavaScript: false, runLighthouse: false })
  const id = startedAuditId(await (o.paid ? o.paid(start) : start()))
  if (!id) return failure('unavailable', 'OpenSEO did not return an audit id for the new audit', false)
  const st = await poll(ctx, o, id)
  if (typeof st === 'string') return failure('unavailable', `the new audit ${id}: ${st}`, false, id)
  return read(ctx, { id, url, date: st.finishedOn ?? o.runDate }, false, st)
}

function none(list: ListedAudit[], mine: ListedAudit[], o: AuditOptions): string {
  const thin = list.filter(a => a.pages < MIN_AUDIT_PAGES).length
  const newest = mine[0] ? ` The newest usable one is ${ageDays(mine[0].date ?? o.runDate, o.runDate)} days old.` : ''
  return `no completed audit of ${MIN_AUDIT_PAGES} or more pages from the last ${o.maxAgeDays} days exists${thin ? ` (${thin} thinner audit${thin === 1 ? '' : 's'} not reusable)` : ''}.${newest} A new audit is not allowed for this run.`
}

export async function collectSiteAudit(ctx: AuditContext, o: AuditOptions): Promise<AuditResult> {
  try {
    const list = parseAuditList(await ctx.session.callStructured('list_site_audits', {}))
    // An unreadable list is not "no audit": a paid audit is not started on a guess.
    if (!list) return failure('unavailable', 'the list of audits could not be read, so no audit was reused or started', false)
    const mine = reusable(list, ctx.company.domain)
    const newest = mine[0]
    let skipped = ''
    if (newest && ageDays(newest.date ?? o.runDate, o.runDate) <= o.maxAgeDays) {
      const got = await read(ctx, { id: newest.id, url: newest.url, date: newest.date }, true, null)
      if (got.state === 'ok') return got
      skipped = ` The audit ${newest.id} from ${newest.date} could not be reused (${got.reason}).`
    }
    if (!o.allowNew) return failure('not-run', skipped ? `${skipped.trim()} A new audit is not allowed for this run.` : none(list.filter(a => sameSite(a, ctx.company.domain)), mine, o), false)
    const fresh = await runNew(ctx, o)
    return fresh.state === 'ok' || !skipped ? fresh : { ...fresh, reason: `${fresh.reason}.${skipped}` }
  } catch (e) {
    return failure('unavailable', `the audit could not be collected (${why(e)})`, false)
  }
}
