import http2 from 'node:http2'
import zlib from 'node:zlib'
import { attemptsFor } from '../report/run/limits'

// The gateway frames small HTTP/1.1 responses incorrectly (chunked header,
// unchunked body), which breaks every HTTP/1.1 client. HTTP/2 has no chunked
// encoding, so it works. It must also never be sent "Accept-Encoding:
// identity" — the gateway hangs on that — so gzip is requested and undone here.

export class OpenSeoError extends Error {}

interface RpcResponse {
  result?: { content?: Array<{ text?: string }>; structuredContent?: unknown; isError?: boolean }
  error?: { message?: string }
}

interface RpcReply {
  sessionId?: string
  payload: RpcResponse
}

const REQUEST_TIMEOUT_MS = 120_000

function config(): { origin: string; path: string; token: string } {
  const raw = process.env.OPENSEO_MCP_URL
  const token = process.env.OPENSEO_MCP_TOKEN
  if (!raw || !token) throw new OpenSeoError('OpenSEO is not configured')
  const url = new URL(raw)
  return { origin: url.origin, path: url.pathname, token }
}

function parseBody(raw: Buffer): RpcResponse {
  const buf = raw[0] === 0x1f && raw[1] === 0x8b ? zlib.gunzipSync(raw) : raw
  const text = buf.toString('utf8')
  const sse = text.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).pop()
  const json = sse ?? text
  return json ? (JSON.parse(json) as RpcResponse) : {}
}

// A failure of the connection or the gateway, as opposed to OpenSEO's own answer to a tool call.
// `reconnect`: this session cannot be trusted any more (closed, expired, stream lost), open a new one.
// `safe`: the request provably did not run on the server (never sent, refused, rate limited), so sending it again cannot be charged twice.
// `deterministic`: the gateway refused the request itself (a 4xx), so sending it again cannot change the answer.
// `final`: set when resilientOpen throws it, to tell the run session that no later send of this request is allowed.
export class OpenSeoTransportError extends OpenSeoError {
  final = false
  constructor(message: string, readonly reconnect: boolean, readonly safe: boolean, readonly deterministic = false) { super(message) }
}

export interface RequestClient { request(headers: http2.OutgoingHttpHeaders): http2.ClientHttp2Stream }

const GATEWAY: Record<number, { reconnect: boolean; safe: boolean }> = {
  404: { reconnect: true, safe: true },
  429: { reconnect: false, safe: true },
  502: { reconnect: false, safe: true },
  503: { reconnect: false, safe: true },
  504: { reconnect: false, safe: false },
}

// 404 is the gateway's "this session is gone" (a new session fixes it), 408 and 429 are "later": every other 4xx is the request's own fault.
const isFinalStatus = (status: number): boolean => status >= 400 && status < 500 && ![404, 408, 429].includes(status)

function statusError(status: number): OpenSeoTransportError {
  const kind = GATEWAY[status] ?? { reconnect: false, safe: false }
  return new OpenSeoTransportError(`OpenSEO request failed (${status})`, kind.reconnect, kind.safe, isFinalStatus(status))
}

// One request and its whole answer. Every way it can end settles the promise exactly once: an answer, a
// status of 400 or more, a stream that closes or ends with no answer, a timeout, or a session that is already dead.
export function exchange(client: RequestClient, headers: http2.OutgoingHttpHeaders, body: string, timeoutMs: number, sessionId?: string): Promise<RpcReply> {
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (settle: () => void): void => { if (!done) { done = true; settle() } }
    const fail = (e: OpenSeoError): void => finish(() => reject(e))
    let req: http2.ClientHttp2Stream
    // A session that received GOAWAY throws here, before anything is sent.
    try { req = client.request(headers) } catch { return fail(new OpenSeoTransportError('OpenSEO is unreachable (the connection was closed)', true, true)) }
    const chunks: Buffer[] = []
    let status = 0
    let nextSession = sessionId
    req.setTimeout(timeoutMs, () => { fail(new OpenSeoTransportError('OpenSEO did not answer in time', true, false)); req.close() })
    req.on('response', h => {
      status = Number(h[':status'])
      nextSession = (h['mcp-session-id'] as string | undefined) ?? sessionId
    })
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      if (status === 0) return fail(new OpenSeoTransportError('OpenSEO is unreachable (the stream ended with no answer)', true, false))
      if (status >= 400) return fail(statusError(status))
      try {
        const payload = parseBody(Buffer.concat(chunks))
        finish(() => resolve({ sessionId: nextSession, payload }))
      } catch {
        fail(new OpenSeoError('OpenSEO returned an unreadable response'))
      }
    })
    // A stream reset after the headers arrived is the same loss as one that never answered.
    req.on('close', () => fail(new OpenSeoTransportError('OpenSEO is unreachable (the stream closed before it finished)', true, false)))
    req.on('error', () => fail(new OpenSeoTransportError('OpenSEO is unreachable', true, false)))
    req.end(body)
  })
}

function post(client: http2.ClientHttp2Session, body: object, sessionId?: string): Promise<RpcReply> {
  const { path, token } = config()
  const headers: http2.OutgoingHttpHeaders = {
    ':method': 'POST',
    ':path': path,
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    'accept-encoding': 'gzip, deflate',
    authorization: `Bearer ${token}`,
  }
  if (sessionId) headers['mcp-session-id'] = sessionId
  return exchange(client, headers, JSON.stringify(body), REQUEST_TIMEOUT_MS, sessionId)
}

async function openSession(client: http2.ClientHttp2Session): Promise<string | undefined> {
  const init = await post(client, {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'leadpeek', version: '1.0.0' } },
  })
  await post(client, { jsonrpc: '2.0', method: 'notifications/initialized' }, init.sessionId)
  return init.sessionId
}

export interface OpenSeoResult {
  text: string
  // Full JSON the tool returns beside the text table: coordinates, whole review text, rating distribution.
  structured: unknown
}

export interface OpenSeoSession {
  call(name: string, args: Record<string, unknown>): Promise<string>
  callStructured(name: string, args: Record<string, unknown>): Promise<OpenSeoResult>
  close(): void
}

// One connection + MCP session for a whole report run, so the ~4 calls of a
// single audit don't each pay the handshake.
export async function openSeoSession(): Promise<OpenSeoSession> {
  const client = http2.connect(config().origin)
  client.on('error', () => undefined)
  const sessionId = await openSession(client)
  let nextId = 2

  async function callStructured(name: string, args: Record<string, unknown>): Promise<OpenSeoResult> {
    const { payload } = await post(client, {
      jsonrpc: '2.0', id: nextId++, method: 'tools/call', params: { name, arguments: args },
    }, sessionId)
    if (payload.error) throw new OpenSeoError(payload.error.message ?? 'OpenSEO error')
    const text = payload.result?.content?.map(c => c.text ?? '').join('\n') ?? ''
    // The error text is OpenSEO's own message — kept so it can be shown as a finding.
    if (payload.result?.isError) throw new OpenSeoError(text || 'OpenSEO tool error')
    return { text, structured: payload.result?.structuredContent }
  }

  return {
    call: async (name, args) => (await callStructured(name, args)).text,
    callStructured,
    close: () => client.close(),
  }
}

// Tools a report run reads without paying, and the ones that start or change something. Only a call that cannot
// cost or change anything a second time may be re-sent after a failure whose outcome is unknown.
const FREE_READS = new Set(['whoami', 'list_projects', 'search_serp_locations', 'list_site_audits', 'get_audit_status', 'get_audit_pages', 'get_audit_issues'])
const STARTS_SOMETHING = /^(run_|create_|delete_|save_|update_|set_|add_|remove_|submit_|complete_|pin_|generate_)/

export function mayResend(tool: string, e: OpenSeoTransportError): boolean {
  if (e.deterministic || STARTS_SOMETHING.test(tool)) return false
  return e.safe || FREE_READS.has(tool)
}

export interface ResilientOptions { sleep?: (ms: number) => Promise<void>; backoffMs?: number }
export interface ResilientConnection { call(tool: string, args: Record<string, unknown>): Promise<OpenSeoResult>; close(): void }

const wait = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

// Opening is tried once more after a transport failure; a refusal of the request itself is not.
const OPEN_RETRIES = 1
// A read that cannot have been charged is re-sent once.
const CALL_RETRIES = 1

async function openWithRetry(open: () => Promise<OpenSeoSession>, sleep: (ms: number) => Promise<void>, backoff: number): Promise<OpenSeoSession> {
  for (let attempt = 1; ; attempt++) {
    try { return await open() } catch (e) {
      if (!(e instanceof OpenSeoTransportError) || e.deterministic || attempt >= attemptsFor(OPEN_RETRIES)) throw e
      await sleep(backoff)
    }
  }
}

// The connection a report run keeps: replaces a session that died (several callers hitting the same dead session
// share one replacement) and re-sends a read once when the failure shows it cannot have been charged.
// OpenSEO's own error replies pass through untouched: those are answers, and the stages decide whether to ask again.
// A failure thrown from here is marked final: the run session then refuses to send the same request again.
export async function resilientOpen(open: () => Promise<OpenSeoSession>, o: ResilientOptions = {}): Promise<ResilientConnection> {
  const sleep = o.sleep ?? wait
  const backoff = o.backoffMs ?? 1500
  let current = await openWithRetry(open, sleep, backoff)
  let replacing: Promise<void> | null = null

  async function replace(stale: OpenSeoSession): Promise<void> {
    if (current !== stale) return
    replacing ??= (async () => { const fresh = await open(); current = fresh; stale.close() })().finally(() => { replacing = null })
    await replacing
  }

  async function call(tool: string, args: Record<string, unknown>): Promise<OpenSeoResult> {
    for (let attempt = 1; ; attempt++) {
      const used = current
      try { return await used.callStructured(tool, args) } catch (e) {
        if (!(e instanceof OpenSeoTransportError)) throw e
        if (e.reconnect) await replace(used).catch(() => undefined)
        if (attempt >= attemptsFor(CALL_RETRIES) || !mayResend(tool, e)) { e.final = true; throw e }
        await sleep(backoff)
      }
    }
  }
  return { call, close: () => current.close() }
}
