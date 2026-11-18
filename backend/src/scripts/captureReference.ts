import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'

// Usage: npx ts-node --transpile-only src/scripts/captureReference.ts <id> <url> <outDir>
// One polite page load of a live reference site in headless Chrome over the
// DevTools protocol (Node's built-in WebSocket, no extra dependency). Writes
// <outDir>/<id>.png (1440x900 fold) and <outDir>/<id>.measure.json (computed
// type, spacing, radius and colour shares read from the DOM). REF_FULL_DIR, when
// set, also gets a half-scale full-page JPEG for judging section rhythm.
// A bot wall (challenge page) stops the run with exit 3: it is never bypassed.

const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const PORT = Number(process.env.CDP_PORT ?? 9339)
const W = 1440
const H = 900

interface Sock {
  send(data: string): void
  close(): void
  addEventListener(type: string, fn: (e: { data?: unknown }) => void): void
}
type SockCtor = new (url: string) => Sock
interface Reply { id?: number; method?: string; result?: Record<string, unknown>; error?: { message: string } }

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

class Cdp {
  private next = 1
  private pending = new Map<number, (r: Reply) => void>()
  private waiters = new Map<string, () => void>()
  constructor(private sock: Sock) {
    sock.addEventListener('message', (e) => {
      const msg = JSON.parse(String(e.data)) as Reply
      if (msg.id !== undefined) this.pending.get(msg.id)?.(msg)
      if (msg.method) this.waiters.get(msg.method)?.()
    })
  }
  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.next++
    return new Promise((resolve, reject) => {
      this.pending.set(id, (r) => (r.error ? reject(new Error(`${method}: ${r.error.message}`)) : resolve(r.result ?? {})))
      this.sock.send(JSON.stringify({ id, method, params }))
    })
  }
  waitFor(method: string, timeoutMs: number): Promise<boolean> {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), timeoutMs)
      this.waiters.set(method, () => { clearTimeout(t); resolve(true) })
    })
  }
  async evaluate<T>(expression: string): Promise<T> {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(`page script failed: ${JSON.stringify(r.exceptionDetails).slice(0, 300)}`)
    return (r.result as { value: T }).value
  }
}

function launch(): ChildProcess {
  const profile = path.join(os.tmpdir(), `ref-capture-${process.pid}`)
  return spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, `--window-size=${W},${H}`, `--remote-debugging-port=${PORT}`, 'about:blank'], { stdio: 'ignore' })
}

async function pageSocket(): Promise<string> {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json() as { type: string; webSocketDebuggerUrl: string }[]
      const page = list.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch { /* Chrome not listening yet */ }
    await sleep(250)
  }
  throw new Error('Chrome DevTools endpoint did not come up')
}

async function connect(url: string): Promise<Cdp> {
  const Ctor = (globalThis as unknown as { WebSocket?: SockCtor }).WebSocket
  if (!Ctor) throw new Error('Node with a global WebSocket (22+) is required')
  const sock = new Ctor(url)
  await new Promise<void>((resolve, reject) => {
    sock.addEventListener('open', () => resolve())
    sock.addEventListener('error', () => reject(new Error('DevTools socket failed')))
  })
  return new Cdp(sock)
}

// Challenge pages from common bot-protection vendors. Matching one ends the run.
const WALL = `(() => { const t = document.title + ' ' + (document.body ? document.body.innerText.slice(0, 2000) : '');
  const hit = /just a moment|attention required|verify you are human|checking your browser|are you a robot|access denied|request unsuccessful|pardon our interruption|enable javascript and cookies|40[13] forbidden/i.exec(t);
  const dom = document.querySelector('#challenge-form, #cf-challenge-running, [id^="cf-chl"], #px-captcha, iframe[src*="captcha"], iframe[src*="challenges.cloudflare"]');
  return hit ? hit[0] : dom ? 'challenge element ' + (dom.id || dom.tagName) : '' })()`

// Walk the page once so lazy sections and reveal animations settle before measuring.
const SETTLE = `(async () => { const s = (ms) => new Promise(r => setTimeout(r, ms)); const h = Math.min(document.documentElement.scrollHeight, 16000);
  for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await s(160) } window.scrollTo(0, 0); await s(1200); return h })()`

// Consent overlays are hidden for the screenshot only; nothing is clicked or accepted.
const HIDE_CMP = `(() => { const st = document.createElement('style'); st.textContent = '#onetrust-consent-sdk,#CybotCookiebotDialog,#usercentrics-root,.cky-consent-container,#cookie-law-info-bar,.cc-window,#truste-consent-track,[id*="cookie-banner" i],[class*="cookie-banner" i],[id*="consent-banner" i],[aria-label*="cookie" i][role="dialog"],#termly-code-snippet-support{display:none!important}'; document.head.appendChild(st);
  const big = (r) => r.width * r.height > innerWidth * innerHeight * 0.85;
  for (const e of document.querySelectorAll('body *')) { const s = getComputedStyle(e); if (s.position !== 'fixed') continue; const r = e.getBoundingClientRect(), t = e.innerText || '';
    if ((/cookie|consent/i.test(t) && t.length < 4000) || (big(r) && !t.trim() && s.backgroundImage === 'none' && !e.querySelector('img,video,canvas,svg'))) e.style.setProperty('display', 'none', 'important') }
  for (const e of [document.documentElement, document.body]) if (getComputedStyle(e).overflowY === 'hidden') e.style.setProperty('overflow', 'visible', 'important');
  return true })()`

// Measured in the page: text is weighted by character count, colour by sampled
// screen points (a 48px grid over every viewport, fixed/sticky bars skipped
// after the first screen), spacing by counts of the elements that carry it.
const MEASURE = `(async () => {
const W = innerWidth, H = innerHeight, sleep = ms => new Promise(r => setTimeout(r, ms)), gcs = e => getComputedStyle(e);
const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true }); const memo = {};
function hex(c) { if (c in memo) return memo[c]; cx.clearRect(0, 0, 1, 1); cx.fillStyle = 'rgba(0,0,0,0)'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
  const d = cx.getImageData(0, 0, 1, 1).data; return memo[c] = d[3] < 230 ? null : '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('') }
function add(m, k, w) { if (k === null || k === undefined || Number.isNaN(k)) return; m[k] = (m[k] || 0) + (w === undefined ? 1 : w) }
function top(m, n) { const e = Object.entries(m), t = e.reduce((s, x) => s + x[1], 0) || 1; return e.sort((a, b) => b[1] - a[1]).slice(0, n).map(x => ({ k: x[0], n: Math.round(x[1]), share: Math.round(x[1] / t * 1000) / 1000 })) }
function vis(e, r) { const s = gcs(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > 0.05 && s.display !== 'none' }
const px = v => Math.round(parseFloat(v) || 0), sy = scrollY;
const T = { fam: {}, size: {}, weight: {}, color: {}, edge: {}, lh: {}, upper: 0, chars: 0, tracked: {} }, iv = [], disp = [];
const G = { maxW: {}, centred: {}, gap: {}, cols: {}, pad: {}, rad: { button: {}, input: {}, image: {}, card: {} }, shadow: 0, border: 0, images: 0, bgBtn: {} };
function textPass(e, s, r) { const len = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').length; if (!len) return;
  const size = px(s.fontSize); add(T.fam, s.fontFamily.split(',')[0].replace(/["']/g, '').trim(), len); add(T.size, size, len); add(T.weight, s.fontWeight, len);
  add(T.color, hex(s.color), len); T.chars += len; if (s.textTransform === 'uppercase') T.upper += len;
  if (s.lineHeight !== 'normal') add(T.lh, size + ':' + (parseFloat(s.lineHeight) / size).toFixed(2), len);
  if (parseFloat(s.letterSpacing) > 0.5) add(T.tracked, size + ':' + s.letterSpacing, len);
  if (len >= 20 && r.left >= 0 && r.left < W / 2) add(T.edge, Math.round(r.left), len);
  if (size >= 30 && disp.length < 40) disp.push({ size, weight: s.fontWeight, fam: s.fontFamily.split(',')[0], lh: s.lineHeight, ls: s.letterSpacing, tt: s.textTransform, text: e.textContent.trim().slice(0, 60) });
  if (r.height < 400) iv.push([r.top + sy, r.bottom + sy]) }
function rowKids(e) { const k = [...e.children].map(c => c.getBoundingClientRect()).filter(r => r.width >= 120 && r.height > 0); return k.length >= 2 ? k.filter(r => Math.abs(r.top - k[0].top) < 4) : [] }
function layoutPass(e, s, r) { if (s.maxWidth.endsWith('px') && r.width >= 480) add(G.maxW, px(s.maxWidth));
  if (r.width >= 600 && r.width < W - 4 && r.left > 0 && Math.abs(r.left - (W - r.right)) < 2) add(G.centred, Math.round(r.width), r.height);
  const flexRow = s.display.includes('flex') && s.flexDirection.startsWith('row'), grid = s.display.includes('grid');
  if (flexRow || grid) { const row = rowKids(e); if (row.length >= 2) { const g = px(s.columnGap); add(G.gap, g || Math.round(row[1].left - row[0].right)); add(G.cols, row.length) } }
  if (r.width >= W - 20 && r.height >= 200) { const a = px(s.paddingTop), b = px(s.paddingBottom); if (a >= 24) add(G.pad, a); if (b >= 24) add(G.pad, b) } }
function radius(e, s, r) { const v = parseFloat(s.borderTopLeftRadius) || 0; return v >= r.height / 2 - 1 && v > 0 ? 999 : Math.round(v) }
function detailPass(e, s, r) { const t = e.tagName, bg = hex(s.backgroundColor), bd = parseFloat(s.borderTopWidth) > 0;
  const img = ['IMG', 'VIDEO', 'CANVAS', 'PICTURE'].includes(t) || (s.backgroundImage.includes('url(') && r.width >= 200);
  if (img && r.width >= 200 && r.height >= 120) { G.images++; add(G.rad.image, radius(e, s, r)); if (r.height < 1400) iv.push([r.top + sy, r.bottom + sy]); return }
  if ((t === 'A' || t === 'BUTTON') && r.height >= 28 && r.height <= 90 && r.width < 420 && (bg || bd)) { add(G.rad.button, radius(e, s, r)); add(G.bgBtn, bg); return }
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(t)) { add(G.rad.input, radius(e, s, r)); return }
  const shadow = s.boxShadow !== 'none', pbg = e.parentElement ? hex(gcs(e.parentElement).backgroundColor) : null;
  if (r.width >= 160 && r.width <= 900 && r.height >= 120 && (shadow || bd || (bg && bg !== pbg))) { add(G.rad.card, radius(e, s, r)); if (shadow) G.shadow++; if (bd) G.border++ } }
for (const e of document.body.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (!vis(e, r)) continue; const s = gcs(e); textPass(e, s, r); layoutPass(e, s, r); detailPass(e, s, r) }
const stuckMemo = new WeakMap();
function stuck(e) { if (!e) return false; if (stuckMemo.has(e)) return stuckMemo.get(e); const p = gcs(e).position, v = p === 'fixed' || p === 'sticky' || stuck(e.parentElement); stuckMemo.set(e, v); return v }
const pageBg = hex(gcs(document.body).backgroundColor) || hex(gcs(document.documentElement).backgroundColor) || '#ffffff';
function paint(e) { for (let a = e; a; a = a.parentElement) { const s = gcs(a); if (['IMG', 'VIDEO', 'CANVAS'].includes(a.tagName)) return 'image';
  if (s.backgroundImage.includes('url(') && a.offsetWidth * a.offsetHeight >= 30000) return 'image'; const h = hex(s.backgroundColor); if (h) return h } return pageBg }
const C = { all: {}, fold: {} }, docH = Math.min(document.documentElement.scrollHeight, 14000); let navSticky = null;
for (let y = 0; y < docH; y += H) { scrollTo(0, y); await sleep(150); if (y > 0 && navSticky === null) navSticky = stuck(document.elementFromPoint(W / 2, 20));
  for (let gy = 24; gy < H && y + gy < docH; gy += 48) for (let gx = 24; gx < W; gx += 48) { const e = document.elementFromPoint(gx, gy); if (!e || (y > 0 && stuck(e))) continue;
    const p = paint(e); add(C.all, p); if (y === 0) add(C.fold, p) } }
scrollTo(0, 0); await sleep(300);
const navLinks = [...document.querySelectorAll('a')].filter(a => { const r = a.getBoundingClientRect(); return r.top >= 0 && r.top < 140 && r.height > 0 && r.height < 70 && vis(a, r) }).length;
const menuBtn = [...document.querySelectorAll('button,[role=button]')].some(b => { const r = b.getBoundingClientRect(); return r.top < 140 && r.height > 0 && /menu|nav/i.test((b.getAttribute('aria-label') || '') + b.textContent) });
// Share of the first screen covered by media (img, video, canvas, large svg, or any element with a background image), and which half it sits in. Direct, so a video under an overlay still counts.
const heroMedia = (() => { const cols = Math.ceil(W / 48), rows = Math.ceil(H / 48), cov = new Uint8Array(cols * rows);
  const mark = (r) => { const x0 = Math.max(0, Math.floor(r.left / 48)), x1 = Math.min(cols - 1, Math.floor((r.right - 1) / 48)), y0 = Math.max(0, Math.floor(r.top / 48)), y1 = Math.min(rows - 1, Math.floor((r.bottom - 1) / 48)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) cov[y * cols + x] = 1 };
  const inFold = (r) => r.width >= 160 && r.height >= 120 && r.bottom > 0 && r.top < H;
  for (const e of document.querySelectorAll('img,video,canvas,picture,svg')) { const r = e.getBoundingClientRect(); if (inFold(r) && vis(e, r)) mark(r) }
  for (const e of document.querySelectorAll('body *')) { if (!gcs(e).backgroundImage.includes('url(')) continue; const r = e.getBoundingClientRect(); if (inFold(r) && vis(e, r)) mark(r) }
  let all = 0, left = 0, right = 0; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (cov[y * cols + x]) { all++; if (x < cols / 2) left++; else right++ }
  const total = cols * rows; return { share: Math.round(all / total * 1000) / 1000, left: Math.round(left / (total / 2) * 1000) / 1000, right: Math.round(right / (total / 2) * 1000) / 1000 } })();
const h1e = document.querySelector('h1'), h1s = h1e ? gcs(h1e) : null, h1r = h1e ? h1e.getBoundingClientRect() : null;
const libs = ['lenis', 'Lenis', 'gsap', 'ScrollTrigger', 'LocomotiveScroll', 'barba', 'Swiper', 'THREE', 'Splide', 'Flickity', 'lottie', 'Webflow'].filter(k => k in window);
const animated = [...document.querySelectorAll('body *')].filter(e => gcs(e).animationName !== 'none').length;
iv.sort((a, b) => a[0] - b[0]); const vg = {}; let end = iv.length ? iv[0][1] : 0;
for (const [a, b] of iv) { if (a - end >= 40) add(vg, Math.round((a - end) / 4) * 4); end = Math.max(end, b) }
return { title: document.title, finalUrl: location.href, docHeight: document.documentElement.scrollHeight, viewport: [W, H],
  type: { families: top(T.fam, 6), sizes: top(T.size, 14), weights: top(T.weight, 6), lineHeights: top(T.lh, 10), tracked: top(T.tracked, 6), uppercaseShare: Math.round(T.upper / (T.chars || 1) * 1000) / 1000, display: disp.slice(0, 16) },
  textColors: top(T.color, 8), textEdges: top(T.edge, 8),
  layout: { maxWidths: top(G.maxW, 8), centredContainers: top(G.centred, 6), gaps: top(G.gap, 10), rowColumns: top(G.cols, 6), sectionPaddings: top(G.pad, 10), verticalGaps: top(vg, 12) },
  radius: { button: top(G.rad.button, 4), input: top(G.rad.input, 3), image: top(G.rad.image, 4), card: top(G.rad.card, 4) },
  detail: { cardShadows: G.shadow, cardBorders: G.border, largeImages: G.images, buttonFills: top(G.bgBtn, 5), animatedElements: animated, libs,
    videos: document.querySelectorAll('video').length, canvases: document.querySelectorAll('canvas').length },
  colors: { page: top(C.all, 10), fold: top(C.fold, 8) },
  heroMedia,
  nav: { linksInTopBar: navLinks, menuButton: menuBtn, stickyOnScroll: navSticky },
  h1: h1e ? { text: h1e.textContent.trim().slice(0, 120), size: h1s.fontSize, weight: h1s.fontWeight, family: h1s.fontFamily, lineHeight: h1s.lineHeight, letterSpacing: h1s.letterSpacing, transform: h1s.textTransform, top: Math.round(h1r.top), left: Math.round(h1r.left), width: Math.round(h1r.width) } : null }
})()`

async function shoot(cdp: Cdp, file: string, full: boolean): Promise<void> {
  const params: Record<string, unknown> = { format: full ? 'jpeg' : 'png' }
  if (full) {
    const m = await cdp.send('Page.getLayoutMetrics')
    const size = m.cssContentSize as { height: number }
    Object.assign(params, { quality: 55, captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: Math.min(size.height, 14000), scale: 0.5 } })
  }
  const r = await cdp.send('Page.captureScreenshot', params)
  fs.writeFileSync(file, Buffer.from(String(r.data), 'base64'))
}

async function load(cdp: Cdp, url: string): Promise<boolean> {
  await cdp.send('Page.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false })
  const loaded = cdp.waitFor('Page.loadEventFired', 45_000)
  await cdp.send('Page.navigate', { url })
  const ok = await loaded
  await sleep(3000)
  return ok
}

async function capture(cdp: Cdp, id: string, url: string, outDir: string): Promise<number> {
  const loadedInTime = await load(cdp, url)
  const wall = await cdp.evaluate<string>(WALL)
  const base = { id, url, capturedAt: new Date().toISOString(), loadedInTime }
  if (wall) {
    fs.writeFileSync(path.join(outDir, `${id}.measure.json`), JSON.stringify({ ...base, blocked: wall }, null, 2))
    process.stdout.write(`BLOCKED ${url}: ${wall}\n`)
    return 3
  }
  await cdp.evaluate<boolean>(HIDE_CMP)
  await cdp.evaluate<number>(SETTLE)
  await sleep(300)
  await shoot(cdp, path.join(outDir, `${id}.png`), false)
  const full = process.env.REF_FULL_DIR
  if (full) await shoot(cdp, path.join(full, `${id}-full.jpg`), true)
  const measured = await cdp.evaluate<Record<string, unknown>>(MEASURE)
  fs.writeFileSync(path.join(outDir, `${id}.measure.json`), JSON.stringify({ ...base, ...measured }, null, 2))
  process.stdout.write(`ok ${id} -> ${path.join(outDir, `${id}.png`)}\n`)
  return 0
}

async function main(): Promise<void> {
  const [id, url, outArg] = process.argv.slice(2)
  if (!id || !url || !outArg || !/^[a-z0-9-]+$/.test(id)) {
    process.stdout.write('Usage: captureReference.ts <id> <url> <outDir>\n')
    process.exit(1)
  }
  const outDir = path.resolve(outArg)
  fs.mkdirSync(outDir, { recursive: true })
  const chrome = launch()
  let code = 1
  try {
    const cdp = await connect(await pageSocket())
    code = await capture(cdp, id, url, outDir)
  } catch (err) {
    process.stdout.write(`FAIL ${url}: ${err instanceof Error ? err.message : String(err)}\n`)
  } finally {
    chrome.kill()
  }
  process.exit(code)
}

void main()
