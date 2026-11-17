import type { OpenSeoResult } from '../services/openseo'
import type { Transport } from '../report/run/session'
import type { Fetched, Getter } from '../report/collect/website/http'

// Offline fakes for the site-audit tests (checkAuditReuse.ts, checkRun.ts): an OpenSEO audit transport
// (list_site_audits, run_site_audit, get_audit_status, get_audit_pages, get_audit_issues) and a fake HTTP
// getter whose hosts answer, reset or sit behind a wall. Nothing here touches the network.

export const AUDIT_TOOLS = new Set(['list_site_audits', 'run_site_audit', 'get_audit_status', 'get_audit_pages', 'get_audit_issues'])

export interface FakeAudit {
  id: string
  url: string
  status: 'completed' | 'failed' | 'running'
  pages: number
  // Calendar date the audit finished.
  date: string
  // get_audit_status answers "running" this many times before the real state.
  runningPolls?: number
  // Pages that answer 404 / are noindex among the listed ones.
  errors?: number
  noindex?: number
  // Every page failed to fetch (status 0, fetch error).
  allFetchErrors?: boolean
  issues?: Array<'critical' | 'warning' | 'info'>
}

export const goodAudit = (id: string, url: string, date: string, over: Partial<FakeAudit> = {}): FakeAudit =>
  ({ id, url, status: 'completed', pages: 48, date, issues: ['critical', 'warning', 'warning', 'info'], ...over })

export const failedAudit = (id: string, url: string, date: string): FakeAudit =>
  ({ id, url, status: 'completed', pages: 1, date, allFetchErrors: true })

type Obj = Record<string, unknown>
const reply = (text: string, structured: unknown): OpenSeoResult => ({ text, structured })

function rowsOf(a: FakeAudit): Obj[] {
  if (a.allFetchErrors) return [{ url: a.url, statusCode: 0, fetchClass: 'error', isIndexable: false, inSitemap: false }]
  const base = new URL(a.url).origin
  return Array.from({ length: Math.min(a.pages, 200) }, (_, i) => {
    const bad = i < (a.errors ?? 0)
    const noindex = !bad && i < (a.errors ?? 0) + (a.noindex ?? 0)
    return { url: `${base}/p${i}`, statusCode: bad ? 404 : 200, fetchClass: 'ok', isIndexable: !bad && !noindex, inSitemap: true }
  })
}

export interface AuditFake {
  transport: Transport
  // Every tool call that reached the transport (projectId included in args when the session added it).
  log: Array<{ tool: string; args: Obj }>
  audits: FakeAudit[]
  count(tool: string): number
}

// `onRun` builds the audit a run_site_audit call creates (default: a good 48-page audit dated `today`).
export function auditFake(initial: FakeAudit[], today: string, onRun?: (url: string) => FakeAudit): AuditFake {
  const audits = [...initial]
  const log: AuditFake['log'] = []
  const polls = new Map<string, number>()
  const byId = (a: Obj): FakeAudit => {
    const hit = audits.find(x => x.id === a.auditId)
    if (!hit) throw new Error(`no such audit ${String(a.auditId)}`)
    return hit
  }
  const transport: Transport = async (tool, args) => {
    log.push({ tool, args })
    if (tool === 'list_site_audits') {
      const rows = [...audits].sort((x, y) => y.date.localeCompare(x.date)).map(a => ({ id: a.id, startUrl: a.url, status: a.status, pagesCrawled: a.pages, pagesTotal: a.pages, startedAt: `${a.date} 09:00:00`, completedAt: `${a.date}T09:00:02.000Z` }))
      return reply(`${rows.length} audits`, { audits: rows })
    }
    if (tool === 'run_site_audit') {
      const made = (onRun ?? ((url: string) => goodAudit(`aaaaaaaa-0000-4000-8000-${String(audits.length).padStart(12, '0')}`, url, today)))(String(args.url))
      audits.push(made)
      return reply(`Audit ${made.id} started for ${String(args.url)}.`, { auditId: made.id })
    }
    const a = byId(args)
    if (tool === 'get_audit_status') {
      const n = (polls.get(a.id) ?? 0) + 1
      polls.set(a.id, n)
      const state = n <= (a.runningPolls ?? 0) ? 'running' : a.status
      return reply(`Audit ${a.id}: ${state}`, { status: { id: a.id, startUrl: a.url, status: state, pagesCrawled: a.pages, pagesTotal: a.pages, errorCode: null, startedAt: `${a.date} 09:00:00`, completedAt: state === 'running' ? null : `${a.date}T09:00:02.000Z` } })
    }
    if (tool === 'get_audit_pages') return reply(`Audit ${a.id}: ${a.pages} pages`, { pages: rowsOf(a), total: a.pages })
    if (tool === 'get_audit_issues') return reply(`Audit ${a.id}: issues`, { summary: [], issues: (a.issues ?? []).map((severity, i) => ({ type: `issue-${i}`, severity })) })
    throw new Error(`no audit fixture for ${tool}`)
  }
  return { transport, log, audits, count: tool => log.filter(l => l.tool === tool).length }
}

export type HostBehaviour = 'reset' | { status: number; body?: string; finalUrl?: string; contentType?: string }

export interface FakeWeb {
  get: Getter
  requests: string[]
}

const fetched = (url: string, over: Partial<Fetched>): Fetched =>
  ({ url, finalUrl: url, httpStatus: null, contentType: '', bytes: Buffer.alloc(0), failure: null, ...over })

// `origins` maps an origin (https://example.com) to how it behaves; any path of it behaves the same unless
// `paths` gives a more exact URL. A host not listed resets.
export function fakeWeb(origins: Record<string, HostBehaviour>, paths: Record<string, { status: number; body?: string; contentType?: string }> = {}): FakeWeb {
  const requests: string[] = []
  const get: Getter = async url => {
    requests.push(url)
    const exact = paths[url]
    if (exact) return fetched(url, { httpStatus: exact.status, bytes: Buffer.from(exact.body ?? ''), contentType: exact.contentType ?? 'text/html' })
    const how = origins[new URL(url).origin] ?? 'reset'
    if (how === 'reset') return fetched(url, { failure: 'the server reset the connection (ECONNRESET)' })
    return fetched(url, { httpStatus: how.status, bytes: Buffer.from(how.body ?? ''), contentType: how.contentType ?? 'text/plain', finalUrl: how.finalUrl ?? url })
  }
  return { get, requests }
}

// A small site: robots.txt with a fast crawl delay, a sitemap of `n` pages, and an HTML page for each.
export function smallSite(host: string, n: number): Record<string, { status: number; body: string; contentType: string }> {
  const origin = `https://${host}`
  const urls = ['/', ...Array.from({ length: n - 1 }, (_, i) => `/service-${i + 1}/`)].map(p => `${origin}${p}`)
  const filler = Array.from({ length: 150 }, (_, i) => `word${i}`).join(' ')
  const out: Record<string, { status: number; body: string; contentType: string }> = {
    [`${origin}/robots.txt`]: { status: 200, body: `User-agent: *\nCrawl-delay: 0.02\nSitemap: ${origin}/sitemap.xml`, contentType: 'text/plain' },
    [`${origin}/sitemap.xml`]: { status: 200, body: `<urlset>${urls.map(u => `<url><loc>${u}</loc></url>`).join('')}</urlset>`, contentType: 'application/xml' },
  }
  urls.forEach((u, i) => { out[u] = { status: 200, contentType: 'text/html', body: `<html><head><title>Page ${i}</title></head><body><main><h1>Page ${i}</h1><p>${filler} unique${i}</p></main></body></html>` } })
  return out
}
