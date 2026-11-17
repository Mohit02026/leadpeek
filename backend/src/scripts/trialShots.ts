import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { launchChrome } from '../pitch/kit/interactions/_check/cdp'
import type { Cdp } from '../pitch/kit/interactions/_check/cdp'
import { delay, evalIn } from '../pitch/kit/interactions/_check/steps'
import { DesignBrief } from '../pitch/types'

// Card C7 side-by-side for the user. Per trial site: the trial page's fold at 1440x900,
// its phone fold at 390x844 (inside an iframe: headless Chrome crops below ~500px), the
// fold screenshots of both chosen references, and v3 as the bar, composed in one local
// HTML page at the same height and captured to trial/compare-<host>.png. Also a
// full-page 1440 light capture to trial/full-<host>.png.
// Usage: npx ts-node --transpile-only src/scripts/trialShots.ts <host> <ref1> <ref2> [...more host ref1 ref2]

const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')
const TRIAL = path.join(ROOT, 'trial')
const SHOTS = path.join(TRIAL, 'shots')
const V3 = path.join(ROOT, 'reference-build', 'final_top.png')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

// Files served by absolute path; only the ones registered here.
const files = new Map<string, string>()
const pages = new Map<string, string>()
let origin = ''

function serve(): Promise<void> {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url?.split('?')[0] ?? '')
    const page = pages.get(url)
    const file = files.get(url)
    if (page !== undefined) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page); return }
    if (file && fs.existsSync(file)) { res.writeHead(200, { 'content-type': 'image/png' }); res.end(fs.readFileSync(file)); return }
    res.writeHead(404); res.end()
  })
  return new Promise(r => server.listen(0, '127.0.0.1', () => { origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; server.unref(); r() }))
}

async function open(p: Cdp, url: string, width: number, height: number, wait = 3500): Promise<void> {
  await p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }] })
  await p.send('Page.navigate', { url })
  await delay(wait)
}

// Client photos are 2560px files on a slow host: wait (max 30s) until every image that
// has started loading is complete, so captures do not show empty frames.
async function images(p: Cdp): Promise<void> {
  await evalIn(p, `(async () => { const t0 = Date.now(); while (Date.now() - t0 < 30000) { const imgs = [...document.images].filter(i => i.loading !== 'lazy' || i.getBoundingClientRect().top < innerHeight * 2); if (imgs.every(i => i.complete)) break; await new Promise(r => setTimeout(r, 250)) } })()`)
  await delay(400)
}

async function capture(p: Cdp, file: string, width: number, height: number): Promise<void> {
  const r = await p.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: true })
  fs.writeFileSync(file, Buffer.from(String(r.data), 'base64'))
  files.set(`/f/${path.basename(file)}`, file)
}

async function pageShots(p: Cdp, host: string): Promise<void> {
  pages.set(`/${host}.html`, fs.readFileSync(path.join(TRIAL, `${host}.html`), 'utf8'))
  await open(p, `${origin}/${host}.html`, 1440, 900)
  await images(p)
  await capture(p, path.join(SHOTS, `${host}-1440.png`), 1440, 900)
  pages.set(`/${host}-phone.html`, `<!doctype html><body style="margin:0;background:#888"><iframe src="/${host}.html" width="390" height="844" style="border:0;display:block"></iframe></body>`)
  await open(p, `${origin}/${host}-phone.html`, 600, 844, 8000)
  await capture(p, path.join(SHOTS, `${host}-390.png`), 390, 844)
  await open(p, `${origin}/${host}.html`, 1440, 900)
  const h = Math.min(await evalIn<number>(p, 'document.documentElement.scrollHeight'), 16000)
  // Keep the 900px viewport (vh/svh units stay as a visitor sees them); scroll through
  // once so lazy images load, then capture beyond the viewport.
  await evalIn(p, `(async () => { for (let y = 0; y < ${h}; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 400)) } })()`)
  await evalIn(p, `(async () => { const t0 = Date.now(); while (Date.now() - t0 < 30000 && ![...document.images].every(i => i.complete)) await new Promise(r => setTimeout(r, 250)) })()`)
  await evalIn(p, 'scrollTo(0, 0)')
  await delay(1500)
  await capture(p, path.join(TRIAL, `full-${host}.png`), 1440, h)
}

const H = 560
const tile = (label: string, src: string, w: number, h = H): string =>
  `<figure><figcaption>${label}</figcaption><img src="${src}" style="height:${h}px;width:${w}px;object-fit:cover;object-position:top"></figure>`

function composePage(host: string, refs: string[]): { html: string; width: number } {
  const wide = Math.round((H * 1440) / 900), phone = Math.round((H * 390) / 844)
  refs.forEach(r => files.set(`/f/ref-${r}.png`, path.join(ROOT, 'references-shots', `${r}.png`)))
  files.set('/f/v3.png', V3)
  const tiles = [
    tile(`Trial: ${host} at 1440x900`, `/f/${host}-1440.png`, wide), tile('Trial at 390x844', `/f/${host}-390.png`, phone),
    ...refs.map(r => tile(`Chosen reference: ${r}`, `/f/ref-${r}.png`, wide)),
    // v3 is only the quality tier, not a look to copy: small, labelled, last.
    tile('Quality-tier bar only (v3, other client)', '/f/v3.png', Math.round(wide / 3), Math.round(H / 3)),
  ]
  const width = wide + phone + refs.length * wide + Math.round(wide / 3) + 24 * (tiles.length + 1)
  return { width, html: `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#1d1d1b;font:600 18px/1.3 Arial,sans-serif;color:#f4f1ea}
.row{display:flex;gap:24px;padding:24px;width:max-content}figure{margin:0}figcaption{margin-bottom:10px}img{display:block;background:#333}</style><div class="row">${tiles.join('')}</div>` }
}

async function compare(p: Cdp, host: string, refs: string[]): Promise<void> {
  const c = composePage(host, refs)
  pages.set(`/compare-${host}.html`, c.html)
  await open(p, `${origin}/compare-${host}.html`, c.width, H + 90, 2000)
  const w = await evalIn<number>(p, 'document.querySelector(".row").scrollWidth')
  await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: H + 90, deviceScaleFactor: 1, mobile: false })
  await delay(500)
  await capture(p, path.join(TRIAL, `compare-${host}.png`), w, H + 90)
}

// References come from the brief recorded for the site (state/<host>.brief.json) or argv.
function refsFor(host: string): string[] {
  const f = path.join(TRIAL, 'state', `${host}.brief.json`)
  return fs.existsSync(f) ? DesignBrief.parse(JSON.parse(fs.readFileSync(f, 'utf8'))).references.map(r => r.id) : []
}

async function main(): Promise<void> {
  const hosts = process.argv.slice(2)
  fs.mkdirSync(SHOTS, { recursive: true })
  await serve()
  const browser = await launchChrome()
  try {
    await browser.page.send('Page.enable')
    for (const host of hosts) {
      await pageShots(browser.page, host)
      await compare(browser.page, host, refsFor(host))
      out(`${host}: ${path.join(TRIAL, `compare-${host}.png`)} and ${path.join(TRIAL, `full-${host}.png`)}`)
    }
  } finally { browser.stop() }
  process.exit(0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
