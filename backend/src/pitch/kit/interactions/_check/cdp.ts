import { spawn, ChildProcess } from 'child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'

// Dependency-free Chrome DevTools Protocol client. No playwright or puppeteer is installed in
// this repo, and the card forbids adding dependencies, so we talk to Chrome directly over its
// debugging WebSocket (Node's built-in WebSocket, Node 22+).

export type Json = Record<string, unknown>
export interface CdpEvent { method: string; params: Json }

export interface WsLike {
  send(data: string): void
  close(): void
  onopen: (() => void) | null
  onerror: ((e: unknown) => void) | null
  onmessage: ((e: { data: unknown }) => void) | null
  onclose?: (() => void) | null
}
type WsCtor = new (url: string) => WsLike

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

// Linux servers (Railway) put Chromium on PATH rather than in a fixed folder.
function onPath(): string[] {
  const dirs = (process.env.PATH ?? '').split(':').filter(Boolean)
  return ['chromium', 'chromium-browser', 'google-chrome-stable', 'google-chrome'].flatMap((n) => dirs.map((d) => `${d}/${n}`))
}

// A container runs as root with a small /dev/shm; Chrome refuses to start there without these.
// Only our own generated HTML is rendered with them (the PDF); see fetchOpener for third-party links.
const containerFlags = (): string[] => (process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [])

// Railway's Nix image has no /etc/fonts and no fonts, so Chromium cannot draw any text (an empty PDF).
// Point it at a generated config that lists whatever font folders the Nix packages installed.
function fontEnv(): NodeJS.ProcessEnv {
  if (process.platform !== 'linux' || existsSync('/etc/fonts/fonts.conf') || process.env.FONTCONFIG_FILE) return process.env
  const store = '/nix/store'
  const dirs: string[] = []
  try {
    for (const name of readdirSync(store)) {
      if (!/(dejavu|liberation|noto-fonts|fonts)/i.test(name)) continue
      const dir = `${store}/${name}/share/fonts`
      if (existsSync(dir)) dirs.push(dir)
    }
  } catch { /* no store: nothing to list */ }
  if (!dirs.length) return process.env
  const conf = '/tmp/leadpeek-fonts.conf'
  writeFileSync(conf, `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>${dirs.map((d) => `<dir>${d}</dir>`).join('')}<cachedir>/tmp/leadpeek-fontcache</cachedir></fontconfig>`)
  return { ...process.env, FONTCONFIG_FILE: conf }
}

export function findChrome(): string {
  const fromEnv = process.env.CHROME_PATH
  // A path that was set on purpose and points nowhere is a setup mistake: falling back to another browser would hide it.
  if (fromEnv && !existsSync(fromEnv)) throw new Error(`CHROME_PATH is set to "${fromEnv}" but no file exists there. Fix or unset it.`)
  const found = [fromEnv, ...CHROME_CANDIDATES, ...onPath()].find((p) => p && existsSync(p))
  if (!found) throw new Error('No Chrome or Edge found. Set CHROME_PATH.')
  return found
}

// A command that gets no answer must not hang the caller forever; callers may pass their own limit per command.
export const COMMAND_TIMEOUT_MS = 60_000
const CONNECT_TIMEOUT_MS = 15_000
const HTTP_TIMEOUT_MS = 15_000

export class Cdp {
  private nextId = 1
  private pending = new Map<number, { resolve: (v: Json) => void; reject: (e: Error) => void }>()
  private handlers: Array<(e: CdpEvent) => void> = []

  private constructor(private ws: WsLike, private commandTimeoutMs: number) {
    ws.onmessage = (e) => this.dispatch(String(e.data))
    // Chrome dying or the socket dropping answers every command still waiting, so none of them waits for ever.
    ws.onclose = () => this.failAll(new Error('CDP connection closed'))
    ws.onerror = () => this.failAll(new Error('CDP websocket failed'))
  }

  // For tests and callers that already hold a socket.
  static fromSocket(ws: WsLike, commandTimeoutMs = COMMAND_TIMEOUT_MS): Cdp {
    return new Cdp(ws, commandTimeoutMs)
  }

  static connect(url: string, o: { commandTimeoutMs?: number; connectTimeoutMs?: number } = {}): Promise<Cdp> {
    const Ctor = (globalThis as unknown as { WebSocket: WsCtor }).WebSocket
    return new Promise((resolve, reject) => {
      const ws = new Ctor(url)
      const timer = setTimeout(() => { try { ws.close() } catch { /* already closed */ } reject(new Error('CDP websocket did not open in time')) }, o.connectTimeoutMs ?? CONNECT_TIMEOUT_MS)
      ws.onopen = () => { clearTimeout(timer); resolve(new Cdp(ws, o.commandTimeoutMs ?? COMMAND_TIMEOUT_MS)) }
      ws.onerror = () => { clearTimeout(timer); reject(new Error('CDP websocket failed')) }
    })
  }

  private failAll(e: Error): void {
    const waiting = [...this.pending.values()]
    this.pending.clear()
    waiting.forEach((p) => p.reject(e))
  }

  private dispatch(raw: string): void {
    const msg = JSON.parse(raw) as { id?: number; method?: string; params?: Json; result?: Json; error?: { message: string } }
    if (msg.id !== undefined) {
      const p = this.pending.get(msg.id)
      this.pending.delete(msg.id)
      if (p) msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result ?? {})
    } else if (msg.method) {
      this.handlers.forEach((h) => h({ method: msg.method as string, params: msg.params ?? {} }))
    }
  }

  send(method: string, params: Json = {}, timeoutMs: number = this.commandTimeoutMs): Promise<Json> {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`CDP ${method} got no answer in ${Math.round(timeoutMs / 1000)} s`))
      }, timeoutMs)
      this.pending.set(id, { resolve: (v) => { clearTimeout(timer); resolve(v) }, reject: (e) => { clearTimeout(timer); reject(e) } })
      try { this.ws.send(JSON.stringify({ id, method, params })) } catch (e) { this.pending.delete(id); clearTimeout(timer); reject(e instanceof Error ? e : new Error('CDP send failed')) }
    })
  }

  onEvent(h: (e: CdpEvent) => void): () => void {
    this.handlers.push(h)
    return () => { this.handlers = this.handlers.filter((x) => x !== h) }
  }
  close(): void { this.ws.close() }
}

export interface Browser { page: Cdp; stop: () => void }

function readPort(dir: string, deadline: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const file = join(dir, 'DevToolsActivePort')
    const tick = (): void => {
      if (existsSync(file)) return resolve(parseInt(readFileSync(file, 'utf8').split('\n')[0], 10))
      if (Date.now() > deadline) return reject(new Error('Chrome did not start'))
      setTimeout(tick, 100)
    }
    tick()
  })
}

export interface LaunchOptions {
  // Replace the browser binary, its arguments and the waits (tests use a stand-in browser; callers normally pass nothing).
  chromePath?: string
  args?: (profileDir: string) => string[]
  readyTimeoutMs?: number
  httpTimeoutMs?: number
  commandTimeoutMs?: number
}

export async function launchChrome(o: LaunchOptions = {}): Promise<Browser> {
  // Found before the profile folder is made, so a missing browser leaves nothing behind.
  const exe = o.chromePath ?? findChrome()
  const dir = mkdtempSync(join(tmpdir(), 'ix-chrome-'))
  const args = o.args?.(dir) ?? ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--mute-audio', ...containerFlags(), 'about:blank']
  const proc: ChildProcess = spawn(exe, args, { stdio: 'ignore', env: fontEnv() })
  const stop = (): void => {
    proc.kill()
    setTimeout(() => { try { rmSync(dir, { recursive: true, force: true }) } catch { /* locked profile is harmless */ } }, 1500)
  }
  // A browser that cannot start or dies on start is reported at once, not after the 20 s wait.
  const died = new Promise<never>((_, reject) => {
    proc.once('error', (e) => reject(new Error(`Chrome could not be started (${e.message})`)))
    proc.once('exit', (code) => reject(new Error(`Chrome exited with code ${code} before it was ready`)))
  })
  died.catch(() => undefined)
  try {
    const port = await Promise.race([readPort(dir, Date.now() + (o.readyTimeoutMs ?? 20000)), died])
    const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT', signal: AbortSignal.timeout(o.httpTimeoutMs ?? HTTP_TIMEOUT_MS) })
    const target = (await res.json()) as { webSocketDebuggerUrl: string }
    return { page: await Cdp.connect(target.webSocketDebuggerUrl, { commandTimeoutMs: o.commandTimeoutMs, connectTimeoutMs: o.httpTimeoutMs }), stop }
  } catch (e) {
    stop()
    if (e instanceof Error && e.name === 'TimeoutError') throw new Error('Chrome opened its debugging port but did not answer the request for a page in time')
    throw e
  }
}
