import http2 from 'node:http2'
import zlib from 'node:zlib'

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

  return new Promise((resolve, reject) => {
    const req = client.request(headers)
    const chunks: Buffer[] = []
    let status = 0
    let nextSession = sessionId
    req.setTimeout(REQUEST_TIMEOUT_MS, () => req.close())
    req.on('response', h => {
      status = Number(h[':status'])
      nextSession = (h['mcp-session-id'] as string | undefined) ?? sessionId
    })
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      if (status >= 400) return reject(new OpenSeoError(`OpenSEO request failed (${status})`))
      try {
        resolve({ sessionId: nextSession, payload: parseBody(Buffer.concat(chunks)) })
      } catch {
        reject(new OpenSeoError('OpenSEO returned an unreadable response'))
      }
    })
    req.on('error', () => reject(new OpenSeoError('OpenSEO is unreachable')))
    req.end(JSON.stringify(body))
  })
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
