import type { OpenSeoResult } from '../../services/openseo'
import { SiteAudit } from '../types/website'
import type { CollectContext, ToolSession } from './context'
import { fetchSummary, parseAuditList, parseAuditPages, parseAuditStatus, parseIssueCounts, parseIssueTypes, startedAuditId } from './siteAudit/parse'
import type { AuditPageRow, AuditStatus, ListedAudit } from './siteAudit/parse'
import { blockedAuditReason, onePageReason, thinPastAudit, thinReason, wallOf } from './siteAudit/skip'
import { failure } from './siteAudit/types'
import type { AuditResult } from './siteAudit/types'
import { resolveReachableOrigin } from './website/origin'
import type { Attempt, OriginOptions } from './website/origin'
import type { Getter } from './website/http'
import { plainReason } from './reason'

// The OpenSEO site audit as a second source for the sitemap section (page 9). It runs before the
// website stage and is the only place run_site_audit (paid) may be called.
//   1. list_site_audits (free): completed audits of this host or its www/non-www twin with 5 or more
//      pages, newest first. A 1-page or fetch-error audit is a failed crawl, never reusable.
//   2. The newest one at most `maxAgeDays` old is read as is (get_audit_status, get_audit_pages,
//      get_audit_issues, all free). run_site_audit is not called.
//   3. Otherwise, when allowed, one new audit (50 pages, no JavaScript, no Lighthouse; the same options
//      as the v0 report) on the reachable origin, polled with the free get_audit_status. When our own server cannot reach the
//      site, the audit is still sent to OpenSEO (its crawler may get in where ours is turned away); only a host that is not a
//      public address stops it.
//   4. A new audit is skipped, recorded as not-run with a plain reason, when it cannot pay off (siteAudit/skip.ts): an audit
//      of this site inside the reuse window already read 1 page or failed, or the home page links to no other page and no
//      sitemap lists one.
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
const why = (e: unknown): string => plainReason(e, 160)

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

type Tried<T> = { ok: true; value: T } | { ok: false; why: string }

// The audit reads are free, so a read that throws or comes back in a shape we cannot use is asked once more (callFresh, so the
// run's memory of the first answer is not replayed). Never a paid call.
async function tryRead<T>(ctx: AuditContext, name: string, args: Record<string, unknown>, parse: (r: OpenSeoResult) => T | null): Promise<Tried<T>> {
  let last = 'the answer could not be read'
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const got = parse(await (attempt === 0 ? ctx.session.callStructured(name, args) : ctx.session.callFresh(name, args)))
      if (got !== null) return { ok: true, value: got }
    } catch (e) { last = why(e) }
  }
  return { ok: false, why: last }
}

// The page list says nothing when it is empty although the audit reports many pages: that is a read problem, not a failed crawl.
const emptyList = (st: AuditStatus, pages: { rows: AuditPageRow[]; total: number }): boolean => pages.rows.length === 0 && Math.max(pages.total, st.crawled ?? 0) >= MIN_AUDIT_PAGES

async function read(ctx: AuditContext, ref: Ref, reused: boolean, polled: AuditStatus | null): Promise<AuditResult> {
  const stRead = polled ? { ok: true as const, value: polled } : await tryRead(ctx, 'get_audit_status', { auditId: ref.id }, parseAuditStatus)
  if (!stRead.ok) return failure('unavailable', `the audit status could not be read (${stRead.why})`, reused, ref.id)
  const st = stRead.value
  const pagesRead = await tryRead(ctx, 'get_audit_pages', { auditId: ref.id, limit: PAGE_ROWS }, parseAuditPages)
  if (!pagesRead.ok) return failure('unavailable', `the audit pages could not be read (${pagesRead.why})`, reused, ref.id)
  const pages = pagesRead.value
  if (emptyList(st, pages)) return failure('unavailable', `its page list came back empty although it read ${Math.max(pages.total, st.crawled ?? 0)} pages`, reused, ref.id)
  const bad = verdict(st, pages.rows, Math.max(pages.total, st.crawled ?? 0))
  if (bad) return failure('failed', bad, reused, ref.id)
  const issuesReply = await tryRead(ctx, 'get_audit_issues', { auditId: ref.id, limit: PAGE_ROWS }, r => r)
  // Issues are extra detail: the audit is still used when they cannot be read.
  const issues = issuesReply.ok ? issuesReply.value : { text: '', structured: null }
  return build(ctx, ref, st, pages, parseIssueCounts(issues), reused, parseIssueTypes(issues))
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

// One poll; a dropped or unreadable answer is asked again once before the audit is given up on.
async function pollOnce(ctx: AuditContext, id: string, wait: () => Promise<void>): Promise<AuditStatus | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const st = parseAuditStatus(await ctx.session.callFresh('get_audit_status', { auditId: id }))
      if (st) return st
    } catch { /* retried once below */ }
    if (attempt === 0) await wait()
  }
  return null
}

async function poll(ctx: AuditContext, o: AuditOptions, id: string): Promise<AuditStatus | string> {
  const sleep = o.sleep ?? realSleep
  const waits = pollWaits(o.pollLimitMs ?? POLL_LIMIT_MS)
  for (const wait of waits) {
    await sleep(wait)
    const st = await pollOnce(ctx, id, () => sleep(5_000))
    if (!st) return 'the audit status could not be read'
    if (st.state === 'completed' || st.state === 'failed' || st.state.startsWith('cancel')) return st
  }
  const secs = Math.round(waits.reduce((a, b) => a + b, 0) / 1000)
  return `it did not finish within ${secs % 60 === 0 ? `${secs / 60} minutes` : `${secs} seconds`}`
}

const NOT_PUBLIC = 'does not resolve to a public address'

// The audit is OpenSEO's own crawl, so our server failing to reach the site (a reset, a TLS error, a timeout, often a firewall that
// drops our server's requests) is no reason to withhold it. The one thing that stops it is a host that is not a public address:
// that is a safety rule, and OpenSEO would be asked to fetch something it should not. The first host that does resolve publicly is audited.
function unreachedOrigin(tried: Attempt[]): string | null {
  return tried.find(t => !t.outcome.includes(NOT_PUBLIC))?.origin ?? null
}

async function auditTarget(ctx: AuditContext, o: AuditOptions): Promise<{ origin: string } | { stop: AuditResult }> {
  const where = await resolveReachableOrigin(ctx.company.url, o.get, { isPublic: o.isPublic })
  if (where.ok) {
    const onePage = await onePageReason(where.origin, ctx.company.domain, where.robots, o.get)
    return onePage ? { stop: failure('not-run', onePage, false) } : { origin: where.origin }
  }
  const origin = unreachedOrigin(where.tried)
  return origin ? { origin } : { stop: failure('unavailable', `no audit was started: ${where.reason}`, false) }
}

async function runNew(ctx: AuditContext, o: AuditOptions): Promise<AuditResult> {
  const target = await auditTarget(ctx, o)
  if ('stop' in target) return target.stop
  const url = `${target.origin}/`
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

// An audit of this site started today or yesterday that has not finished: waiting for it costs nothing, a second one costs money.
function inFlight(list: ListedAudit[], domain: string, runDate: string): ListedAudit | undefined {
  return list.find(a => sameSite(a, domain) && ['running', 'queued', 'pending'].includes(a.status) && a.date !== null && ageDays(a.date, runDate) <= 1)
}

async function waitFor(ctx: AuditContext, o: AuditOptions, a: ListedAudit): Promise<AuditResult> {
  const st = await poll(ctx, o, a.id)
  if (typeof st === 'string') return failure('unavailable', `the audit ${a.id} started on ${a.date} is still running (${st}); no new audit was started so as not to pay twice`, true, a.id)
  return read(ctx, { id: a.id, url: a.url, date: st.finishedOn ?? a.date }, true, st)
}

// One probe of the home page, with the same getter as the pre-check. A getter that throws is no answer, so the caller keeps its reason.
async function homeWall(ctx: AuditContext, o: AuditOptions): Promise<{ status: number | null } | null> {
  try {
    return wallOf(await o.get(`${new URL(ctx.company.url).origin}/`))
  } catch {
    return null
  }
}

// A thin completed audit of a site that now answers with a wall: the wall is the reason, not the site's size.
async function pastReason(ctx: AuditContext, o: AuditOptions, list: ListedAudit[]): Promise<string | null> {
  const thin = thinPastAudit(list, ctx.company.domain, o.runDate, o.maxAgeDays)
  if (!thin) return null
  const wall = thin.audit.status === 'completed' ? await homeWall(ctx, o) : null
  return wall ? blockedAuditReason(wall.status, thin.when) : thinReason(thin)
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
      // An audit that exists but could not be read is not a reason to buy another: the read may work next time.
      if (got.state === 'unavailable') return { ...got, reason: `the audit ${newest.id} from ${newest.date} could not be read (${got.reason}); no new audit was started so as not to pay twice` }
      skipped = ` The audit ${newest.id} from ${newest.date} could not be reused (${got.reason}).`
    }
    const pending = inFlight(list, ctx.company.domain, o.runDate)
    if (pending) {
      const got = await waitFor(ctx, o, pending)
      if (got.state !== 'failed') return got
      skipped += ` The audit ${pending.id} ended without reading the site (${got.reason}).`
    }
    if (!o.allowNew) return failure('not-run', skipped ? `${skipped.trim()} A new audit is not allowed for this run.` : none(list.filter(a => sameSite(a, ctx.company.domain)), mine, o), false)
    const past = await pastReason(ctx, o, list)
    if (past) return failure('not-run', past, false)
    const fresh = await runNew(ctx, o)
    return fresh.state === 'ok' || !skipped ? fresh : { ...fresh, reason: `${fresh.reason}.${skipped}` }
  } catch (e) {
    return failure('unavailable', `the audit could not be collected (${why(e)})`, false)
  }
}
