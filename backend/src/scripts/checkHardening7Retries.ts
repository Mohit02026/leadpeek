import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type http2 from 'node:http2'
import type { Transport as AiTransport, TransportRequest } from '../ai/pitchTransport'
import * as openseo from '../services/openseo'
import type { OpenSeoResult, OpenSeoSession } from '../services/openseo'
import type { CollectContext, ResolvedLocation, ToolSession, Treatment } from '../report/collect/context'
import { collectGrids } from '../report/collect/grids'
import { collectOtherNames } from '../report/collect/otherNames'
import { attempt, collectStanding } from '../report/collect/rankings'
import { fallbackNarrative } from '../report/narrative/fallback'
import { writeNarrative } from '../report/narrative/stage'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import { loadGolden, withSlot } from './checkNarrativeKit'

// Usage: npx tsx src/scripts/checkHardening7Retries.ts   (run from backend/)
// Offline. Nothing in the pipeline retries more than twice (three attempts in all); a failure that cannot change
// (input validation, a 4xx, an empty required argument, "not found") is never sent again; a call that cannot succeed is not sent.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }
const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))
async function guard(what: string, fn: () => Promise<void>): Promise<void> {
  try { await fn() } catch (e) { check(false, what, `threw: ${msg(e).slice(0, 160)}`) }
}

const VALIDATION = 'Input validation error: Invalid arguments for tool get_serp_results: queries.0.locationName: Too small: expected string to have >=1 characters'

// ---------- A. the shared limit ----------

async function limits(): Promise<void> {
  out('\nA. one shared limit')
  const l = await import('../report/run/limits')
  check(l.MAX_RETRIES === 2 && l.MAX_ATTEMPTS === 3, 'MAX_RETRIES is 2 and MAX_ATTEMPTS is 3')
  check(l.attemptsFor(5) === 3 && l.attemptsFor(2) === 3 && l.attemptsFor(1) === 2 && l.attemptsFor(0) === 1 && l.attemptsFor(-4) === 1, 'attemptsFor clamps to the shared limit and never raises a lower one', [5, 2, 1, 0, -4].map(l.attemptsFor).join(','))
  check(l.emptyRequiredArg({ queries: [{ keyword: 'a', locationName: '' }] }) !== null && l.emptyRequiredArg({ keyword: ' ' }) !== null && l.emptyRequiredArg({ queries: [] }) !== null, 'an empty required string or an empty list is named')
  check(l.emptyRequiredArg({ queries: [{ keyword: 'a', locationName: 'Pontiac,Michigan,United States' }], depth: 20 }) === null && l.emptyRequiredArg({}) === null, 'a complete argument set passes')
  check(l.isDeterministicFailure(new Error(VALIDATION)) && l.isDeterministicFailure(new Error('Business not found')) && !l.isDeterministicFailure(new Error('Internal SE Server Error')), 'validation and not-found messages are final, a server error is not')
}

// ---------- B. deterministic failures ----------

class FakeStream extends EventEmitter {
  setTimeout(): void { /* no timer */ }
  close(): void { queueMicrotask(() => this.emit('close')) }
  end(): void { /* the body goes nowhere */ }
}
const statusClient = (status: number): { request: (h: http2.OutgoingHttpHeaders) => http2.ClientHttp2Stream } => ({
  request: () => {
    const s = new FakeStream()
    queueMicrotask(() => { s.emit('response', { ':status': status }); s.emit('end') })
    return s as unknown as http2.ClientHttp2Stream
  },
})

async function statuses(): Promise<void> {
  out('\nB1. a 4xx other than 404, 408 and 429 is final')
  process.env.OPENSEO_MCP_URL = 'https://openseo.invalid/mcp'
  process.env.OPENSEO_MCP_TOKEN = 'test-token-not-real'
  const flag = async (status: number): Promise<boolean | undefined> => {
    try { await openseo.exchange(statusClient(status), { ':method': 'POST' }, '{}', 60_000); return undefined } catch (e) { return (e as { deterministic?: boolean }).deterministic }
  }
  for (const s of [400, 401, 403, 405, 410, 422]) check((await flag(s)) === true, `status ${s} is final`)
  for (const s of [404, 408, 429, 500, 502, 503, 504]) check((await flag(s)) !== true, `status ${s} is not final`)
}

type Call = (tool: string, args: Record<string, unknown>) => Promise<OpenSeoResult>
interface Fake extends OpenSeoSession { sent: string[] }
const fakeSession = (handler: Call): Fake => {
  const s: Fake = { sent: [], call: async (t, a) => (await handler(t, a)).text, callStructured: async (t, a) => { s.sent.push(t); return handler(t, a) }, close: () => undefined }
  return s
}
const TErr = (m: string, reconnect: boolean, safe: boolean, deterministic: boolean): Error =>
  new (openseo.OpenSeoTransportError as unknown as new (m: string, r: boolean, s: boolean, d: boolean) => Error)(m, reconnect, safe, deterministic)
const noSleep = async (): Promise<void> => undefined

async function transport(): Promise<void> {
  out('\nB2. the transport does not send a final failure again')
  const s = fakeSession(async () => { throw TErr('OpenSEO request failed (400)', false, true, true) })
  const conn = await openseo.resilientOpen(async () => s, { sleep: noSleep })
  await conn.call('get_audit_status', { auditId: 'a' }).catch(() => undefined)
  check(s.sent.length === 1, 'a final failure on a free read is sent once', `sent ${s.sent.length}`)
  const flaky = fakeSession(async () => { throw TErr('closed', false, true, false) })
  const c2 = await openseo.resilientOpen(async () => flaky, { sleep: noSleep })
  await c2.call('get_audit_status', { auditId: 'a' }).catch(() => undefined)
  check(flaky.sent.length >= 2 && flaky.sent.length <= 3, 'a failure that may pass is re-sent, within the limit', `sent ${flaky.sent.length}`)
}

const tmp = (name: string): string => fs.mkdtempSync(path.join(os.tmpdir(), `lp-h7-${name}-`))
const runSession = (t: Transport): RunSession =>
  new RunSession({ runDir: tmp('s'), transport: t, projectId: 'p', maxCalls: 100 } as ConstructorParameters<typeof RunSession>[0])
const ctxOf = (session: ToolSession, locations: ResolvedLocation[] = [], treatments: Treatment[] = []): CollectContext =>
  ({ company: { name: 'Glow Med Spa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com/' }, locations, treatments, session, now: () => '2026-11-16T00:00:00Z' })

async function sessionFailures(): Promise<void> {
  out('\nB3. the run session never repeats a failure that cannot change')
  for (const [name, text] of [['an input validation error', VALIDATION], ['a tool-level not found', 'Business not found for this cid']] as const) {
    let sent = 0
    const s = runSession(async () => { sent++; throw new openseo.OpenSeoError(text) })
    const r = await attempt(ctxOf(s), 'get_business_profile', { cid: '1' }, x => x)
    await s.callStructured('get_business_profile', { cid: '1' }).catch(() => undefined)
    check(!r.ok && sent === 1, `${name}: one call, one error, no second call`, `sent ${sent}`)
  }
  let sent = 0
  const s = runSession(async () => { sent++; throw new openseo.OpenSeoError('Internal SE Server Error') })
  for (let i = 0; i < 6; i++) await s.callStructured('get_business_profile', { cid: '2' }).catch(() => undefined)
  check(sent === 3, 'the same failing request is sent three times at most, over the whole run', `sent ${sent}`)
  let paid = 0
  const unsafe = fakeSession(async () => { paid++; throw TErr('OpenSEO request failed (504)', false, false, false) })
  const conn = await openseo.resilientOpen(async () => unsafe, { sleep: noSleep })
  const s2 = runSession((t, a) => conn.call(t, a))
  await attempt(ctxOf(s2), 'get_serp_results', { queries: [{ keyword: 'a', locationName: 'X' }] }, x => x)
  check(paid === 1, 'a paid read that may have been processed is sent once, not once more by the collector', `sent ${paid}`)
  let free = 0
  const freeSession = fakeSession(async () => { free++; throw TErr('OpenSEO request failed (504)', false, false, false) })
  const conn2 = await openseo.resilientOpen(async () => freeSession, { sleep: noSleep })
  const s3 = runSession((t, a) => conn2.call(t, a))
  await attempt(ctxOf(s3), 'get_audit_status', { auditId: 'a' }, x => x, 3)
  check(free >= 1 && free <= 3, 'transport and collector together stay inside three attempts', `sent ${free}`)
}

async function emptyArgs(): Promise<void> {
  out('\nB4. a call with an empty required argument is not sent')
  let sent = 0
  const s = runSession(async () => { sent++; return { text: '', structured: {} } })
  const r = await s.callStructured('get_serp_results', { queries: [{ keyword: 'pest control knoxville', locationName: '', device: 'desktop' }], depth: 20 }).then(() => 'sent', e => msg(e))
  check(sent === 0 && s.spent() === 0 && /locationName/.test(r), 'refused before the transport and not counted', `sent ${sent}, spent ${s.spent()}, ${r}`)
}

// ---------- C. never send a call that cannot succeed ----------

const loc = (id: string, name: string): ResolvedLocation => ({
  id, label: id, city: 'Knoxville', region: 'Tennessee', address: null, phone: null, profileUrl: null,
  latitude: 35.8, longitude: -83.7, cid: `cid-${id}`, profileTitle: 'Glow Med Spa', serpLocationName: name,
})
const treat = (keyword: string): Treatment => ({ key: keyword.replace(/ /g, '-'), keyword, perDoor: true, perCity: true })
const serpReply = (args: Record<string, unknown>): OpenSeoResult => ({ text: '', structured: { results: (args.queries as Array<{ keyword: string }>).map(q => ({ keyword: q.keyword, ok: true, items: [] })) } })

async function guards(): Promise<void> {
  out('\nC. a search that cannot succeed is not sent')
  const tools: string[] = []
  const session: ToolSession = { async callStructured(name, args) { tools.push(name); return name === 'get_serp_results' ? serpReply(args) : { text: '', structured: { results: [] } } } }
  const warnings: string[] = []
  const none = await collectStanding(ctxOf(session, [loc('a', '')], [treat('pest control')]), { warn: m => warnings.push(m) })
  check(!tools.includes('get_serp_results'), 'no city search is sent without a Google location name', tools.join(','))
  // The front-door search was sent and answered, so it is kept: ok with an empty city part and the reason (see checkHardening10Standing).
  check(none.status === 'ok' && none.citySearches.length === 0 && /location/i.test(none.cityNotRun ?? ''), 'the standing section keeps its door search, has no city part and says why', none.status === 'ok' ? none.cityNotRun ?? 'no reason' : none.reason)
  check(warnings.some(w => /pest control/.test(w) && /not run|not sent/i.test(w)), 'the skipped search is named in a warning', warnings.join(' | '))
  tools.length = 0
  const mixed = await collectStanding(ctxOf(session, [loc('a', ''), loc('b', 'Knoxville,Tennessee,United States')], [treat('pest control')]), { warn: () => undefined })
  const sentQueries = tools.filter(t => t === 'get_serp_results').length
  check(sentQueries === 3 && mixed.status === 'ok' && mixed.citySearches.every(c => c.locationId === 'b'), 'a location with a name is still searched when another has none', `${sentQueries} calls`)
  tools.length = 0
  await collectStanding(ctxOf(session, [loc('a', 'Knoxville,Tennessee,United States')], [treat('')]), { warn: () => undefined })
  check(!tools.includes('get_serp_results'), 'an empty keyword is not sent')
  tools.length = 0
  const names = await collectOtherNames(ctxOf(session, [loc('a', '')], [treat('pest control')]), { doorSerps: [] })
  check(!tools.includes('get_serp_results') && names.status === 'unavailable', 'the other-names web searches are not sent without a location name', `${tools.join(',')} ${names.status}`)
}

async function validationOnTheWire(): Promise<void> {
  out('\nC2. a validation error from the tool costs one call per read, not two')
  const tools: string[] = []
  const session: ToolSession = { async callStructured(name) { tools.push(name); if (name === 'get_serp_results') throw new openseo.OpenSeoError(VALIDATION); return { text: '', structured: { results: [] } } } }
  const s = runSession((t, a) => session.callStructured(t, a))
  await collectStanding(ctxOf(s, [loc('a', 'Knoxville,Tennessee,United States')], [treat('pest control')]), { warn: () => undefined })
  const n = tools.filter(t => t === 'get_serp_results').length
  check(n === 3, 'three reads, one call each', `${n} calls`)
}

// ---------- D. other loops ----------

async function grids(): Promise<void> {
  out('\nD. the grid poll is bounded by the shared limit')
  let calls = 0
  const session: ToolSession = { async callStructured() { calls++; return { text: '', structured: { status: 'processing', retryAfterSeconds: 1, pointsReady: 0, pointsTotal: 25 } } } }
  session.callFresh = session.callStructured
  await collectGrids(ctxOf(session, [loc('a', 'X')], [treat('pest control')]), { offViewTest: false, sleep: noSleep })
  check(calls === 3, 'a grid that stays "processing" is asked three times at most', `${calls} calls`)
}

function fakeAi(replies: string[]): { transport: AiTransport; calls: TransportRequest[] } {
  const calls: TransportRequest[] = []
  const transport: AiTransport = async req => { calls.push({ ...req, messages: [...req.messages] }); return { text: replies[Math.min(calls.length - 1, replies.length - 1)], inputTokens: 1, outputTokens: 1 } }
  return { transport, calls }
}

async function narrative(): Promise<void> {
  out('\nD2. the narrative never costs more than three model calls')
  process.env.REPORT_VOCAB_GATE = 'off'
  const g = loadGolden()
  const junk = fakeAi(['not json', 'still not json'])
  await writeNarrative(g.body, { json: { mode: 'live', transport: junk.transport } })
  check(junk.calls.length <= 3, 'replies that never parse: at most three calls in all', `${junk.calls.length} calls`)
  const fb = fallbackNarrative(g.body)
  const bad = JSON.stringify(withSlot(fb, 'cover.headline', '1,420 reviews. Three clinics.'))
  const mixed = fakeAi([bad, 'not json', 'not json'])
  await writeNarrative(g.body, { json: { mode: 'live', transport: mixed.transport } })
  check(mixed.calls.length <= 3, 'a reply with issues and a repair that never parses: at most three calls', `${mixed.calls.length} calls`)
  const late = fakeAi(['not json', bad, 'not json', 'not json'])
  const r = await writeNarrative(g.body, { json: { mode: 'live', transport: late.transport } })
  check(late.calls.length <= 3 && r.unresolved.length === 0, 'a first ask that needed its own retry gets no repair round, and the template covers the issues', `${late.calls.length} calls, ${r.unresolved.length} unresolved`)
}

async function main(): Promise<number> {
  await guard('limits', limits)
  await guard('statuses', statuses)
  await guard('transport', transport)
  await guard('session failures', sessionFailures)
  await guard('empty arguments', emptyArgs)
  await guard('guards', guards)
  await guard('validation on the wire', validationOnTheWire)
  await guard('grids', grids)
  await guard('narrative', narrative)
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
