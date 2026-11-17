import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { launchChrome } from '../pitch/kit/interactions/_check/cdp'
import type { Cdp } from '../pitch/kit/interactions/_check/cdp'
import { delay, evalIn } from '../pitch/kit/interactions/_check/steps'
import { DesignBrief } from '../pitch/types'

// Card C7b pictures for the user (extends trialShots.ts to trial2/). Per site: the page's
// first screen at 1440x900 and 390x844, its two chosen reference screenshots as the main
// comparison and v3 as a small last tile labelled "Quality-tier bar only" -> compare-<host>.png;
// a full-page 1440 capture after scrolling through and waiting for every image, with a
// blank-photo report -> full-<host>.png; and one contact sheet of all first screens -> contact-sheet.png.
// Usage: npx ts-node --transpile-only src/scripts/trial2Shots.ts <host> [...host]

const ROOT = path.resolve(__dirname, '../../../research/pitch-pipeline')
const TRIAL = path.join(ROOT, 'trial2')
const SHOTS = path.join(TRIAL, 'shots')
const V3 = path.join(ROOT, 'reference-build', 'final_top.png')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }

const files = new Map<string, string>()
const pages = new Map<string, string>()
let origin = ''

function serve(): Promise<void> {
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url?.split('?')[0] ?? '')
    const page = pages.get(url), file = files.get(url)
    if (page !== undefined) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page); return }
    if (file && fs.existsSync(file)) { res.writeHead(200, { 'content-type': 'image/png' }); res.end(fs.readFileSync(file)); return }
    res.writeHead(404); res.end()
  })
  return new Promise(r => server.listen(0, '127.0.0.1', () => { origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; server.unref(); r() }))
}

async function open(p: Cdp, url: string, width: number, height: number, wait = 3500): Promise<void> {
  await p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'no-preference' }] })
  await p.send('Page.navigate', { url })
  await delay(wait)
}

const WAIT_ALL = `(async () => { const t0 = Date.now(); while (Date.now() - t0 < 60000 && ![...document.images].every(i => i.complete)) await new Promise(r => setTimeout(r, 250)) })()`
const BLANK = `[...document.images].filter(i => !i.complete || i.naturalWidth === 0).map(i => (i.currentSrc || i.src).slice(0, 90))`

async function capture(p: Cdp, file: string, width: number, height: number): Promise<void> {
  const r = await p.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 }, captureBeyondViewport: true })
  fs.writeFileSync(file, Buffer.from(String(r.data), 'base64'))
  files.set(`/f/${path.basename(file)}`, file)
}

async function firstScreens(p: Cdp, host: string): Promise<void> {
  // The AI build is what the sameness and look judgement is about; for a site that shipped the
  // floor page (<host>.html) the AI build is <host>.ai.html.
  const ai = path.join(TRIAL, `${host}.ai.html`)
  pages.set(`/${host}.html`, fs.readFileSync(fs.existsSync(ai) ? ai : path.join(TRIAL, `${host}.html`), 'utf8'))
  await open(p, `${origin}/${host}.html`, 1440, 900)
  await evalIn(p, WAIT_ALL)
  await delay(1200)
  await capture(p, path.join(SHOTS, `${host}-1440.png`), 1440, 900)
  pages.set(`/${host}-phone.html`, `<!doctype html><body style="margin:0;background:#888"><iframe src="/${host}.html" width="390" height="844" style="border:0;display:block"></iframe></body>`)
  await open(p, `${origin}/${host}-phone.html`, 600, 844, 9000)
  await capture(p, path.join(SHOTS, `${host}-390.png`), 390, 844)
}

// Viewport stays 900px high (vh units honest); scroll through so lazy photos and count-ups fire.
async function fullPage(p: Cdp, host: string): Promise<string[]> {
  await open(p, `${origin}/${host}.html`, 1440, 900)
  const h = Math.min(await evalIn<number>(p, 'document.documentElement.scrollHeight'), 16000)
  await evalIn(p, `(async () => { for (let y = 0; y < ${h}; y += 450) { scrollTo(0, y); await new Promise(r => setTimeout(r, 500)) } })()`)
  await evalIn(p, `[...document.images].forEach(i => { i.loading = 'eager' })`)
  await evalIn(p, WAIT_ALL)
  await evalIn(p, 'scrollTo(0, 0)')
  await delay(2000)
  const blank = await evalIn<string[]>(p, BLANK)
  const hh = Math.min(await evalIn<number>(p, 'document.documentElement.scrollHeight'), 16000)
  await capture(p, path.join(TRIAL, `full-${host}.png`), 1440, hh)
  return blank
}

const H = 560
const tile = (label: string, src: string, w: number, h = H): string =>
  `<figure><figcaption>${label}</figcaption><img src="${src}" style="height:${h}px;width:${w}px;object-fit:cover;object-position:top"></figure>`

function comparePage(host: string, refs: string[]): string {
  const wide = Math.round((H * 1440) / 900), phone = Math.round((H * 390) / 844)
  refs.forEach(r => files.set(`/f/ref-${r}.png`, path.join(ROOT, 'references-shots', `${r}.png`)))
  files.set('/f/v3.png', V3)
  const tiles = [
    tile(`Page: ${host} at 1440x900`, `/f/${host}-1440.png`, wide), tile('Page at 390x844', `/f/${host}-390.png`, phone),
    ...refs.map(r => tile(`Chosen reference: ${r}`, `/f/ref-${r}.png`, wide)),
    tile('Quality-tier bar only', '/f/v3.png', Math.round(wide / 3), Math.round(H / 3)),
  ]
  return sheet(tiles.join(''))
}

const sheet = (inner: string): string => `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#1d1d1b;font:600 18px/1.3 Arial,sans-serif;color:#f4f1ea}
.row{display:flex;gap:24px;padding:24px;width:max-content;align-items:flex-start}figure{margin:0}figcaption{margin-bottom:10px}img{display:block;background:#333}</style><div class="row">${inner}</div>`

function contactPage(hosts: string[]): string {
  const w = 576, h = 360, pw = 166
  const col = (host: string): string => `<figure><figcaption>${host}</figcaption><img src="/f/${host}-1440.png" style="width:${w}px;height:${h}px"><img src="/f/${host}-390.png" style="width:${pw}px;height:${Math.round(pw * 844 / 390)}px;margin-top:12px"></figure>`
  return sheet(hosts.map(col).join(''))
}

async function compose(p: Cdp, name: string, html: string, file: string): Promise<void> {
  pages.set(`/${name}.html`, html)
  await open(p, `${origin}/${name}.html`, 1600, 900, 2000)
  const w = await evalIn<number>(p, 'document.querySelector(".row").scrollWidth')
  const h = await evalIn<number>(p, 'document.querySelector(".row").scrollHeight')
  await p.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false })
  await delay(600)
  await capture(p, file, w, h)
}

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
      await firstScreens(browser.page, host)
      const blank = await fullPage(browser.page, host)
      await compose(browser.page, `compare-${host}`, comparePage(host, refsFor(host)), path.join(TRIAL, `compare-${host}.png`))
      out(`${host}: compare + full written; images not loaded in the full capture: ${blank.length ? blank.join(', ') : 'none'}`)
    }
    if (hosts.length > 1) await compose(browser.page, 'contact', contactPage(hosts), path.join(TRIAL, 'contact-sheet.png'))
  } finally { browser.stop() }
  process.exit(0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
