import pool from '../db/client'
import { openSeoSession, OpenSeoSession } from './openseo'
import { runSiteChecks } from './siteChecks'
import { buildReport, parsePages, SectionResult } from '../lib/seoReport'
import { parseLocation } from '../lib/seoParsers'
import type { Location } from '../lib/seoParsers'

// Hard caps so a run can't turn into an open-ended spend: a plain crawl with no
// JavaScript rendering or Lighthouse, and a fixed number of ranking searches.
const MAX_PAGES = 50
const MAX_KEYWORDS = 8
const POLL_MS = 4_000
const POLL_LIMIT_MS = 5 * 60_000
// Review collection runs in the background on OpenSEO and answers with a taskId first.
const REVIEW_POLL_MS = 30_000
const REVIEW_POLLS = 6
const PROJECT_NAME = 'LeadPeek'
const PROJECT_DOMAIN = 'leadpeek-production.up.railway.app'
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

interface ReportRow {
  domain: string
  target_url: string
  business_type: string
  business_name: string | null
  city: string | null
  keywords: string[]
}

let cachedProjectId: string | null = null
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

async function ensureProject(session: OpenSeoSession): Promise<string> {
  if (cachedProjectId) return cachedProjectId
  const find = async () => new RegExp(`(${UUID.source})\\s+${PROJECT_NAME}\\b`).exec(await session.call('list_projects', {}))?.[1]
  let id = await find()
  if (!id) {
    await session.call('create_project', { name: PROJECT_NAME, domain: PROJECT_DOMAIN, locationCode: 2840, languageCode: 'en' })
    id = await find()
  }
  if (!id) throw new Error('Could not find or create the OpenSEO project')
  cachedProjectId = id
  return id
}

async function attempt(fn: () => Promise<string>): Promise<SectionResult> {
  try {
    return { ok: true, text: await fn() }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed' }
  }
}

// The searches to check: the user's own, topped up with the obvious local ones.
export function pickKeywords(row: Pick<ReportRow, 'keywords' | 'business_type' | 'city'>): string[] {
  const type = row.business_type.toLowerCase()
  const city = (row.city ?? '').split(',')[0].trim().toLowerCase()
  const auto = city ? [`${type} ${city}`, `best ${type} ${city}`, `${type} in ${city}`] : [`${type} near me`]
  return [...new Set([...row.keywords.map(k => k.toLowerCase()), ...auto])].slice(0, MAX_KEYWORDS)
}

// Best effort: a failed progress write must never fail the report itself.
async function setProgress(id: string, stage: string): Promise<void> {
  await pool.query('UPDATE seo_reports SET progress=$2 WHERE id=$1', [id, stage]).catch(() => undefined)
}

async function fetchReviews(session: OpenSeoSession, args: Record<string, unknown>): Promise<string> {
  let text = await session.call('get_business_reviews', args)
  for (let i = 0; i < REVIEW_POLLS; i++) {
    const taskId = /taskId "([^"]+)"/.exec(text)?.[1]
    if (!taskId) return text
    await sleep(REVIEW_POLL_MS)
    text = await session.call('get_business_reviews', { ...args, taskId })
  }
  if (/taskId "/.test(text)) throw new Error('Review collection did not finish in time')
  return text
}

async function waitForAudit(id: string, session: OpenSeoSession, projectId: string, auditId: string): Promise<SectionResult> {
  const deadline = Date.now() + POLL_LIMIT_MS
  while (Date.now() < deadline) {
    const status = await attempt(() => session.call('get_audit_status', { projectId, auditId }))
    const pages = /(\d+)\/(\d+) pages/.exec(status.text ?? '')
    await setProgress(id, pages ? `crawl:${pages[1]}/${pages[2]}` : 'crawl')
    if (!status.ok || /completed|failed/i.test(status.text ?? '')) return status
    await sleep(POLL_MS)
  }
  return { ok: false, error: 'Crawl did not finish in time' }
}

async function gatherSearchData(id: string, session: OpenSeoSession, projectId: string, row: ReportRow): Promise<Record<string, SectionResult>> {
  await setProgress(id, 'rankings')
  const keywords = pickKeywords(row)
  const sections: Record<string, SectionResult> = {}
  let location: Location | null = null
  if (row.city) {
    sections.location = await attempt(() => session.call('search_serp_locations', { query: row.city, countryCode: 'us' }))
    location = parseLocation(sections.location.text ?? '')
  }
  const queries = keywords.map(keyword => (location ? { keyword, locationName: location.name } : { keyword }))
  sections.serp = await attempt(() => session.call('get_serp_results', { projectId, queries, depth: 20 }))
  sections.metrics = await attempt(() => session.call('get_keyword_metrics', { projectId, keywords, locationCode: 2840, languageCode: 'en' }))
  await setProgress(id, 'profile')
  sections.backlinks = await attempt(() => session.call('get_backlinks_overview', { projectId, target: row.domain, scope: 'domain', hideSpam: true }))
  sections.ranked = await attempt(() => session.call('get_ranked_keywords', { projectId, target: row.domain, scope: 'domain', limit: 10, sortBy: 'search_volume' }))
  if (row.business_name) {
    sections.profile = await attempt(() => session.call('get_business_profile', {
      projectId, businessName: row.business_name, ...(location ? { locationCode: location.code } : {}),
    }))
  }
  if (sections.profile?.ok) {
    const args = { projectId, businessName: row.business_name, ...(location ? { locationCode: location.code } : {}) }
    const reviews = await attempt(() => fetchReviews(session, args))
    // Only kept when it worked: a failed review fetch must not turn the report into 'partial'.
    if (reviews.ok) sections.reviews = reviews
  }
  return sections
}

async function gatherCrawl(id: string, session: OpenSeoSession, projectId: string, auditId: string, row: ReportRow): Promise<Record<string, SectionResult>> {
  const status = await waitForAudit(id, session, projectId, auditId)
  const issues = await attempt(() => session.call('get_audit_issues', { projectId, auditId, limit: 100 }))
  const pages = await attempt(() => session.call('get_audit_pages', { projectId, auditId, limit: 200 }))
  const urls = pages.ok ? parsePages(pages.text ?? '').map(p => p.url) : []
  await setProgress(id, 'site')
  const site = await attempt(async () => JSON.stringify(await runSiteChecks(new URL(row.target_url).hostname, urls, row.business_name ?? '')))
  return { status, issues, pages, site }
}

async function markFailed(id: string, error: string): Promise<void> {
  await pool.query(`UPDATE seo_reports SET status='failed', error=$2, completed_at=now() WHERE id=$1`, [id, error])
}

export async function runSeoReport(id: string): Promise<void> {
  const { rows } = await pool.query('SELECT domain, target_url, business_type, business_name, city, keywords FROM seo_reports WHERE id=$1', [id])
  const row = rows[0] as ReportRow | undefined
  if (!row) return

  let session: OpenSeoSession | undefined
  try {
    session = await openSeoSession()
    const projectId = await ensureProject(session)
    const started = await session.call('run_site_audit', {
      projectId, url: row.target_url, maxPages: MAX_PAGES, renderJavaScript: false, runLighthouse: false,
    })
    const auditId = UUID.exec(started)?.[0]
    if (!auditId) throw new Error('OpenSEO did not return an audit id')
    await pool.query('UPDATE seo_reports SET openseo_audit_id=$2 WHERE id=$1', [id, auditId])

    // The crawl runs in the background on OpenSEO, so fetch the search data meanwhile.
    const search = await gatherSearchData(id, session, projectId, row)
    const crawl = await gatherCrawl(id, session, projectId, auditId, row)
    await setProgress(id, 'build')
    const sections = { ...search, ...crawl }
    const report = buildReport({
      domain: row.domain, targetUrl: row.target_url, businessType: row.business_type,
      businessName: row.business_name ?? '', city: row.city ?? '', sections,
    })
    const complete = Object.values(sections).every(s => s.ok)
    await pool.query(
      `UPDATE seo_reports SET status=$2, sections=$3, report=$4, completed_at=now() WHERE id=$1`,
      [id, complete ? 'complete' : 'partial', JSON.stringify(sections), JSON.stringify(report)]
    )
  } catch (err) {
    await markFailed(id, err instanceof Error ? err.message : 'Report failed')
  } finally {
    session?.close()
  }
}
