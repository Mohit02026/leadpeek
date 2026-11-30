import { worthKeeping } from '../report/run/callCache'
import { fetchBacklinks, isFailure, parseBacklinks, classifyDirectories, buildBacklinks, brandNames } from '../report/collect/backlinks'
import type { CollectContext } from '../report/collect/context'
import { glowContext, replay } from './checkBacklinks'
import { makeStub } from './checkLocations'

// Usage: npx tsx src/scripts/checkHardening2Cache.ts
// Hardening batch 2, offline: what the call cache keeps (findings a, b, c) and how the backlinks overview is read (e, g).

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
const res = (structured: unknown) => ({ text: '', structured })

const grid = (errored: number): unknown[] => Array.from({ length: 25 }, (_, i) => ({ row: Math.floor(i / 5), col: i % 5, rank: null, ...(i < errored ? { error: true } : {}) }))
const summary = { rank: 40, backlinks: 120, referringDomains: 30 }
const row = (domain: string, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ domain, backlinks: 5, rank: 10, spamScore: 2, firstSeen: '2020-01-01', ...extra })
const overview = (rows: unknown, sum: Record<string, unknown> = summary): unknown => ({ overview: { overview: { summary: sum } }, ...(rows === undefined ? {} : { referringDomains: { rows } }) })

function cacheRules(): void {
  out('\n== what the call cache keeps')
  check(!worthKeeping('get_local_rank_grid', res({ status: 'completed', grid: grid(1) })), 'a: a grid with one errored point is not kept')
  check(!worthKeeping('get_local_rank_grid', res({ status: 'completed', grid: grid(25) })), 'a: a grid where every point errored is not kept')
  check(worthKeeping('get_local_rank_grid', res({ status: 'completed', grid: grid(0) })), 'a: a clean grid is kept')
  const ok = { status: 'success', model: 'gemini', text: 'Glow is a med spa.' }
  check(!worthKeeping('explore_prompt', res({ results: [ok, { status: 'success', model: 'claude', text: '' }] })), 'b: an empty-text success is not kept')
  check(!worthKeeping('explore_prompt', res({ results: [ok, { status: 'success', model: 'claude', text: '   ' }] })), 'b: a blank-text success is not kept')
  check(!worthKeeping('explore_prompt', res({ results: [ok, { status: 'success', model: 'claude' }] })), 'b: a success with no text is not kept')
  check(worthKeeping('explore_prompt', res({ results: [ok, { ...ok, model: 'claude' }] })), 'b: answers that all carry text are kept')
  check(!worthKeeping('get_backlinks_overview', res(overview([row('a.com')], { rank: null, backlinks: 120, referringDomains: 30 }))), 'c: an overview whose rank cannot be read is not kept')
  check(!worthKeeping('get_backlinks_overview', res({ backlinks: 3 })), 'c: an overview in an unknown shape is not kept')
  check(worthKeeping('get_backlinks_overview', res(overview([], { rank: 0, backlinks: 0, referringDomains: 0 }))), 'c: an all-zero overview is kept (a brand-new site; it is served for one hour only, see checkHardening5Cache)')
  check(!worthKeeping('get_backlinks_overview', res(overview(undefined))), 'c: an overview with referring domains counted but no list is not kept')
  check(worthKeeping('get_backlinks_overview', res(overview([row('a.com')]))), 'c: a readable overview is kept')
}

function parseResilience(): void {
  out('\n== backlinks parse keeps what it can read')
  const mixed = parseBacklinks(overview([row('good.com'), row('str.com', { spamScore: '12' }), row('frac.com', { backlinks: 3.5 }), row('neg.com', { backlinks: -1 }), row('year.com', { firstSeen: 2019 }), { backlinks: 4 }]))
  check(!isFailure(mixed), 'e: bad rows do not fail the whole overview')
  if (isFailure(mixed)) return
  check(mixed.totalLinks === 120 && mixed.referringDomains === 30 && mixed.authorityScore === 40, 'e: the summary is kept')
  const names = mixed.domains.map(d => d.domain)
  check(names.includes('good.com') && names.includes('str.com') && names.includes('year.com'), 'e: rows with a recoverable field keep their domain')
  check(!names.includes('frac.com') && !names.includes('neg.com'), 'e: rows with an impossible link count are dropped')
  check(mixed.droppedRows === 3, `e: the dropped rows are counted (${mixed.droppedRows})`)
  check(mixed.domains.find(d => d.domain === 'str.com')?.spam === 12, 'e: a numeric-string spam score is read as a number')
  const noSpam = parseBacklinks(overview([row('x.com', { spamScore: null }), { domain: 'y.com', backlinks: 2 }]))
  check(!isFailure(noSpam) && noSpam.domains.length === 2 && noSpam.domains.every(d => d.spam === null), 'e: a missing spam score stays unknown, not zero')
  const absent = parseBacklinks(overview(undefined))
  check(!isFailure(absent) && !absent.domainsRead, 'e: a missing referring-domain list is "not read", not an empty list')
  const none = parseBacklinks(overview(undefined, { rank: 0, backlinks: 0, referringDomains: 0 }))
  check(!isFailure(none) && none.domainsRead && none.domains.length === 0, 'e: no list and no referring domains counted is a real empty list')
  const empty = parseBacklinks(overview([]))
  check(!isFailure(empty) && !empty.domainsRead, 'e: an empty list while domains are counted is "not read"')
}

function unknownSpam(): void {
  out('\n== directories and spam')
  const domains = [
    { domain: 'yelp.com', links: 9, rank: null, spam: null, since: null },
    { domain: 'medicalspareviews.com', links: 8, rank: null, spam: null, since: null },
    { domain: 'bestspareviews.com', links: 7, rank: 1, spam: 3, since: null },
  ]
  const dirs = classifyDirectories(domains, 'glowmedspa.com', ['glow'])
  check(dirs.includes('yelp.com'), 'e: a known national directory with no spam score is still a directory')
  check(!dirs.includes('medicalspareviews.com') && dirs.includes('bestspareviews.com'), 'e: a name-pattern directory needs a spam score to count as clean')
}

async function sectionBuild(ctx: CollectContext): Promise<void> {
  out('\n== the section')
  const unread = await fetchBacklinks({ ...ctx, session: replay({ get_backlinks_overview: () => res(overview(undefined)) }) })
  check(!isFailure(unread) && !unread.parsed.domainsRead, 'e: fetchBacklinks passes the "not read" signal on')
  if (!isFailure(unread)) {
    const built = buildBacklinks(unread.parsed, unread.source, brandNames(ctx), ctx)
    check(built.status === 'ok' && !built.listRead && built.overview.referringDomains === 30 && built.lookalikeDomain === null, 'e: no list means no "we found no lookalike" claim: the section keeps the numbers and says the list was not read (listRead false)')
  }
  const lenient = await fetchBacklinks({ ...ctx, session: replay({ get_backlinks_overview: () => res(overview([row('good.com'), row('bad.com', { backlinks: -1 })])) }) })
  if (!isFailure(lenient)) {
    const built = buildBacklinks(lenient.parsed, lenient.source, brandNames(ctx), ctx)
    check(built.status === 'ok' && built.overview.spamFiltered === true, 'e: a partly readable list still builds the section')
  } else check(false, 'e: a partly readable list still reads')
  const sub = { ...ctx, company: { ...ctx.company, domain: 'book.glowmedspa.com' } }
  const hit = await fetchBacklinks({ ...sub, session: replay({ get_backlinks_overview: () => res(overview([row('glowmedspa.com', { backlinks: 50 }), row('www.glowmedspa.com')])) }) })
  if (!isFailure(hit)) {
    const built = buildBacklinks(hit.parsed, hit.source, brandNames(sub), sub)
    check(built.status === 'ok' && built.lookalikeDomain === null, 'g: the apex of a subdomain target is the client, not a lookalike')
  } else check(false, 'g: subdomain target reads')
}

async function main(): Promise<void> {
  const ctx = await glowContext(makeStub().session)
  cacheRules()
  parseResilience()
  unknownSpam()
  await sectionBuild(ctx)
  out(fails.length ? `\nFAIL ${fails.length}: ${fails.join('; ')}` : '\nPASS all checks')
  process.exit(fails.length ? 1 : 0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack : String(e)}\n`); process.exit(1) })
