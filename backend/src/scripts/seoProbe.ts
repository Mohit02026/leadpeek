import 'dotenv/config'
import fs from 'node:fs'
import http2 from 'node:http2'
import path from 'node:path'
import zlib from 'node:zlib'
import { openSeoSession } from '../services/openseo'

// Usage:
//   npx ts-node --transpile-only src/scripts/seoProbe.ts list
//   npx ts-node --transpile-only src/scripts/seoProbe.ts call <datum> <tool> <argsJson | @argsFile>
// Card R0.1 probe. `list` saves every tool with its input schema; `call` makes
// ONE tool call and saves the raw text with arguments and a timestamp wrapper.
// Every call is appended to raw/_calls.log so the call count can be audited.

const RAW_DIR = path.resolve(__dirname, '../../../research/seo-report/golden/glow/raw')
const out = (s: string) => process.stdout.write(`${s}\n`)

interface ListReply {
  result?: { tools?: unknown[]; nextCursor?: string; structuredContent?: unknown; content?: Array<{ text?: string }>; isError?: boolean }
  error?: { message?: string }
}

function settings(): { origin: string; path: string; token: string } {
  const raw = process.env.OPENSEO_MCP_URL
  const token = process.env.OPENSEO_MCP_TOKEN
  if (!raw || !token) throw new Error('OpenSEO is not configured')
  const url = new URL(raw)
  return { origin: url.origin, path: url.pathname, token }
}

function decode(raw: Buffer): ListReply {
  const buf = raw[0] === 0x1f && raw[1] === 0x8b ? zlib.gunzipSync(raw) : raw
  const text = buf.toString('utf8')
  const sse = text.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).pop()
  return JSON.parse(sse ?? text) as ListReply
}

function rpc(client: http2.ClientHttp2Session, body: object, sessionId?: string): Promise<{ sessionId?: string; reply: ListReply }> {
  const cfg = settings()
  const headers: http2.OutgoingHttpHeaders = {
    ':method': 'POST', ':path': cfg.path, 'content-type': 'application/json',
    accept: 'application/json, text/event-stream', 'accept-encoding': 'gzip, deflate',
    authorization: `Bearer ${cfg.token}`,
  }
  if (sessionId) headers['mcp-session-id'] = sessionId
  return new Promise((resolve, reject) => {
    const req = client.request(headers)
    const chunks: Buffer[] = []
    let status = 0
    let sid = sessionId
    req.setTimeout(120_000, () => req.close())
    req.on('response', h => { status = Number(h[':status']); sid = (h['mcp-session-id'] as string | undefined) ?? sessionId })
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('error', () => reject(new Error('OpenSEO is unreachable')))
    req.on('end', () => {
      if (status >= 400) return reject(new Error(`OpenSEO request failed (${status})`))
      const buf = Buffer.concat(chunks)
      resolve({ sessionId: sid, reply: buf.length ? decode(buf) : {} })
    })
    req.end(JSON.stringify(body))
  })
}

async function listAllTools(): Promise<unknown[]> {
  const client = http2.connect(settings().origin)
  client.on('error', () => undefined)
  try {
    const init = await rpc(client, {
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'leadpeek-probe', version: '1.0.0' } },
    })
    await rpc(client, { jsonrpc: '2.0', method: 'notifications/initialized' }, init.sessionId)
    const tools: unknown[] = []
    let cursor: string | undefined
    for (let id = 2; id < 20; id++) {
      const { reply } = await rpc(client, { jsonrpc: '2.0', id, method: 'tools/list', params: cursor ? { cursor } : {} }, init.sessionId)
      if (reply.error) throw new Error(reply.error.message ?? 'tools/list failed')
      tools.push(...(reply.result?.tools ?? []))
      cursor = reply.result?.nextCursor
      if (!cursor) break
    }
    return tools
  } finally {
    client.close()
  }
}

function parseArgs(raw: string): Record<string, unknown> {
  const text = raw.startsWith('@') ? fs.readFileSync(raw.slice(1), 'utf8') : raw
  const parsed: unknown = JSON.parse(text)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('arguments must be a JSON object')
  return parsed as Record<string, unknown>
}

async function runCall(datum: string, tool: string, args: Record<string, unknown>): Promise<void> {
  const session = await openSeoSession()
  const started = Date.now()
  let text = ''
  let error: string | null = null
  try {
    text = await session.call(tool, args)
  } catch (err) {
    error = err instanceof Error ? err.message : 'failed'
  } finally {
    session.close()
  }
  const wrapper = { datum, tool, arguments: args, timestamp: new Date().toISOString(), durationMs: Date.now() - started, error, text }
  fs.mkdirSync(RAW_DIR, { recursive: true })
  fs.writeFileSync(path.join(RAW_DIR, `${datum}.json`), JSON.stringify(wrapper, null, 2))
  fs.appendFileSync(path.join(RAW_DIR, '_calls.log'), `${wrapper.timestamp} ${tool} ${datum} ${error ? 'ERROR' : 'ok'} ${wrapper.durationMs}ms ${text.length}ch\n`)
  out(`${datum}: ${tool} ${error ? `ERROR ${error}` : 'ok'} ${wrapper.durationMs}ms ${text.length} chars`)
  out((error ?? text).slice(0, 1500))
}

// Same call as runCall but over the probe's own session so the full result,
// including structuredContent (which openSeoSession drops), is saved.
async function runRaw(datum: string, tool: string, args: Record<string, unknown>): Promise<void> {
  const client = http2.connect(settings().origin)
  client.on('error', () => undefined)
  const started = Date.now()
  try {
    const init = await rpc(client, {
      jsonrpc: '2.0', id: 1, method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'leadpeek-probe', version: '1.0.0' } },
    })
    await rpc(client, { jsonrpc: '2.0', method: 'notifications/initialized' }, init.sessionId)
    const { reply } = await rpc(client, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: tool, arguments: args } }, init.sessionId)
    const wrapper = { datum, tool, arguments: args, timestamp: new Date().toISOString(), durationMs: Date.now() - started, reply }
    fs.mkdirSync(RAW_DIR, { recursive: true })
    fs.writeFileSync(path.join(RAW_DIR, `${datum}.json`), JSON.stringify(wrapper, null, 2))
    fs.appendFileSync(path.join(RAW_DIR, '_calls.log'), `${wrapper.timestamp} ${tool} ${datum} raw ${wrapper.durationMs}ms
`)
    out(`${datum}: ${tool} raw saved, structuredContent ${reply.result?.structuredContent ? 'present' : 'absent'}`)
  } finally {
    client.close()
  }
}

async function main(): Promise<void> {
  const [mode, datum, tool, rawArgs] = process.argv.slice(2)
  if (mode === 'list') {
    const tools = await listAllTools()
    fs.mkdirSync(RAW_DIR, { recursive: true })
    fs.writeFileSync(path.join(RAW_DIR, '_tools.json'), JSON.stringify({ timestamp: new Date().toISOString(), tools }, null, 2))
    out(`saved ${tools.length} tools`)
    out(tools.map(t => (t as { name?: string }).name).join(', '))
  } else if (mode === 'call' && datum && tool) {
    await runCall(datum, tool, rawArgs ? parseArgs(rawArgs) : {})
  } else if (mode === 'raw' && datum && tool) {
    await runRaw(datum, tool, rawArgs ? parseArgs(rawArgs) : {})
  } else {
    out('usage: seoProbe.ts list | call|raw <datum> <tool> <argsJson|@file>')
  }
}

main().catch(err => {
  out(`probe failed: ${err instanceof Error ? err.message : 'unknown error'}`)
  process.exit(1)
})
