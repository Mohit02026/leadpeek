import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Cdp, launchChrome } from '../pitch/kit/interactions/_check/cdp'
import type { Browser, WsLike } from '../pitch/kit/interactions/_check/cdp'
import { faceCss } from '../report/render/fonts'
import { withDocument } from '../report/render/pdf'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { validateData } from '../report/run/assemble'
import { renderFiles } from '../report/run/output'

// Usage: npx tsx src/scripts/checkHardening4Render.ts [--no-chrome]
// The headless Chrome step must end with an error, never hang: a command that gets no answer, a socket that drops, a Chrome
// that never opens its port, dies on start, or is not there. Then the real renderer on the saved Glow data: 13 PDF pages and
// no layout problems. Runs a LOCAL headless Chrome on local HTML only (--no-chrome skips those parts).

const fails: string[] = []
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${what}\n`) }
const GLOW_RUN = path.resolve(process.cwd(), '../research/seo-report/runs/glow-medspa-2026-11-16')

interface FakeSocket extends WsLike { sent: Array<{ id: number; method: string }>; closed: boolean }

// A socket that answers only the methods in `answers` and stays silent for every other command.
function socket(answers: Record<string, unknown>): FakeSocket {
  const ws: FakeSocket = {
    sent: [], closed: false, onopen: null, onerror: null, onmessage: null, onclose: null,
    send(data: string) {
      const msg = JSON.parse(data) as { id: number; method: string }
      this.sent.push(msg)
      if (msg.method in answers) setTimeout(() => this.onmessage?.({ data: JSON.stringify({ id: msg.id, result: answers[msg.method] }) }), 0)
    },
    close() { this.closed = true; this.onclose?.() },
  }
  return ws
}

const settle = async <T>(p: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; message: string; ms: number }> => {
  const t0 = Date.now()
  try { return { ok: true, value: await p } } catch (e) { return { ok: false, message: e instanceof Error ? e.message : String(e), ms: Date.now() - t0 } }
}

async function fakeCases(): Promise<void> {
  const quiet = Cdp.fromSocket(socket({}), 200)
  const a = await settle(quiet.send('Page.enable'))
  check(!a.ok && /no answer/.test(a.message) && a.ms < 1500, `a command that is never answered is rejected after its limit (${a.ok ? 'resolved' : `${a.ms} ms`})`)
  const b = await settle(quiet.send('Page.enable', {}, 50))
  check(!b.ok && b.ms < 400, 'a per-command limit overrides the default')

  const live = Cdp.fromSocket(socket({ 'Page.enable': { ok: true } }), 200)
  const c = await settle(live.send('Page.enable'))
  check(c.ok, 'a command that is answered still resolves')

  const ws = socket({})
  const dropped = Cdp.fromSocket(ws, 60_000)
  const pending = settle(dropped.send('Page.enable'))
  ws.close()
  const d = await pending
  check(!d.ok && /closed/.test(d.message) && d.ms < 1000, 'a dropped connection fails the waiting commands at once')

  const stalled = socket({ 'Page.enable': {} })
  let stopped = false
  const browser: Browser = { page: Cdp.fromSocket(stalled, 60_000), stop: () => { stopped = true } }
  const e = await settle(withDocument('<html></html>', async () => 1, undefined, { launch: async () => browser, timeoutMs: 300 }))
  check(!e.ok && /took longer/.test(e.message) && e.ms < 3000, `a render that stalls ends with an error at the document limit (${e.ok ? 'resolved' : `${e.ms} ms`})`)
  check(stopped && stalled.closed, 'Chrome is closed when the render times out')

  const badFonts = socket({ 'Page.enable': {}, 'Page.getFrameTree': { frameTree: { frame: { id: '1' } } }, 'Page.setDocumentContent': {}, 'Runtime.evaluate': { exceptionDetails: { text: 'Uncaught', exception: { description: 'NetworkError: font failed' } } } })
  const f = await settle(withDocument('<html></html>', async () => 1, undefined, { launch: async () => ({ page: Cdp.fromSocket(badFonts, 1000), stop: () => undefined }) }))
  check(!f.ok && /could not load the report fonts/.test(f.message), `fonts that fail to load in Chrome give a clear error (${f.ok ? 'resolved' : f.message.slice(0, 80)})`)
}

const tmpDirs = (): number => fs.readdirSync(os.tmpdir()).filter(n => n.startsWith('ix-chrome-')).length

async function launchCases(): Promise<void> {
  const saved = process.env.CHROME_PATH
  process.env.CHROME_PATH = path.join(os.tmpdir(), 'no-such-chrome.exe')
  const before = tmpDirs()
  const a = await settle(launchChrome())
  check(!a.ok && /CHROME_PATH/.test(a.message) && a.ms < 1000, `CHROME_PATH pointing at a missing file is a clear error (${a.ok ? 'launched' : a.message.slice(0, 80)})`)
  check(tmpDirs() === before, 'a missing browser leaves no profile folder behind')
  if (saved === undefined) delete process.env.CHROME_PATH; else process.env.CHROME_PATH = saved

  const silentPort = "const http=require('http'),fs=require('fs'),path=require('path');const s=http.createServer(()=>{});s.listen(0,'127.0.0.1',()=>{fs.writeFileSync(path.join(process.argv[1],'DevToolsActivePort'),s.address().port+'\\n/devtools')})"
  const b = await settle(launchChrome({ chromePath: process.execPath, args: dir => ['-e', silentPort, dir], httpTimeoutMs: 500, readyTimeoutMs: 5000 }))
  check(!b.ok && b.ms < 4000, `a Chrome whose /json/new never answers is given up on (${b.ok ? 'launched' : `${b.ms} ms: ${b.message.slice(0, 60)}`})`)

  const c = await settle(launchChrome({ chromePath: process.execPath, args: () => ['-e', 'process.exit(3)'], readyTimeoutMs: 15_000 }))
  check(!c.ok && /exited with code 3/.test(c.message) && c.ms < 5000, `a Chrome that dies on start is reported at once, not after the wait (${c.ok ? 'launched' : `${c.ms} ms`})`)

  const d = await settle(launchChrome({ chromePath: process.execPath, args: () => ['-e', 'setInterval(()=>{},1000)'], readyTimeoutMs: 800 }))
  check(!d.ok && /did not start/.test(d.message) && d.ms < 4000, 'a Chrome that never opens its port ends with "did not start"')
}

async function realChromeCases(): Promise<void> {
  const browser = await launchChrome()
  try {
    await browser.page.send('Page.enable')
    const t0 = Date.now()
    const stuck = await settle(browser.page.send('Runtime.evaluate', { expression: 'new Promise(() => {})', awaitPromise: true }, 1500))
    check(!stuck.ok && /no answer/.test(stuck.message) && Date.now() - t0 < 6000, 'real Chrome: a page promise that never settles ends at the command limit')
    const alive = await settle(browser.page.send('Runtime.evaluate', { expression: '1 + 1', returnByValue: true }, 5000))
    check(alive.ok, 'real Chrome: still usable after a command timed out')
  } finally {
    browser.page.close()
    browser.stop()
  }

  let stopped = false
  const hang = await settle(withDocument('<html><body>x</body></html>', () => new Promise<never>(() => undefined), undefined, {
    timeoutMs: 1500,
    launch: async () => { const b = await launchChrome(); return { page: b.page, stop: () => { stopped = true; b.stop() } } },
  }))
  check(!hang.ok && /took longer/.test(hang.message) && stopped, 'real Chrome: a render that never finishes is closed at the document limit')

  const bad = await settle(Promise.resolve().then(() => faceCss({ family: 'Nope', weight: 400, pkg: '@fontsource/does-not-exist', file: 'x.woff2' })))
  check(!bad.ok && /@fontsource\/does-not-exist/.test(bad.message) && /npm install/.test(bad.message), 'a font package that is not installed gives a clear error')
}

async function glowRender(): Promise<void> {
  const file = path.join(GLOW_RUN, 'data.partial.json')
  if (!fs.existsSync(file)) { check(false, `the saved Glow data is missing (${file})`); return }
  const partial = JSON.parse(fs.readFileSync(file, 'utf8')) as { data: ReportBody }
  const checked = validateData({ ...partial.data, narrative: fallbackNarrative(partial.data) })
  check(checked.ok, `the saved Glow data validates with the template narrative${checked.ok ? '' : `: ${checked.issues.slice(0, 2).join(' | ')}`}`)
  if (!checked.ok) return
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-h4-render-'))
  try {
    const t0 = Date.now()
    const r = await renderFiles(checked.data, dir)
    check(r.pdfPages === 13, `the real renderer makes a PDF of 13 pages (${r.pdfPages}, ${Date.now() - t0} ms)`)
    check(r.problems.length === 0, `the real renderer reports 0 layout problems (${r.problems.slice(0, 3).join(' | ')})`)
    check(fs.existsSync(path.join(dir, 'report.pdf')) && fs.existsSync(path.join(dir, 'p13.png')), 'report.pdf and 13 page images are written')
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
}

async function main(): Promise<void> {
  await fakeCases()
  await launchCases()
  if (!process.argv.includes('--no-chrome')) { await realChromeCases(); await glowRender() }
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(f => `  - ${f}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
