import fs from 'node:fs'
import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { launchChrome } from '../kit/interactions/_check/cdp'
import type { Browser, Cdp } from '../kit/interactions/_check/cdp'
import { delay, evalIn } from '../kit/interactions/_check/steps'

// Check helper (not used in production): serves built pages over localhost,
// asks headless Chrome whether the hero H1 is fully visible above the fold, and
// screenshots the fold. Phone screenshots go through an iframe on a wide page
// because headless Chrome crops screenshots narrower than about 500px.

export type Scheme = 'light' | 'dark'
export interface FoldResult { width: number; height: number; visible: boolean; detail: string }

const H1_JS = `(() => {
  const h = document.querySelector('h1');
  if (!h) return { visible: false, detail: 'no h1' };
  const r = h.getBoundingClientRect(), s = getComputedStyle(h);
  const shown = s.visibility !== 'hidden' && Number(s.opacity) > 0.5 && r.height > 0;
  const inside = r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1;
  return { visible: shown && inside, detail: 'h1 ' + Math.round(r.top) + '-' + Math.round(r.bottom) + 'px of ' + innerHeight + ', ' + Math.round(r.width) + 'px wide, ' + s.fontSize };
})()`

// The hero photo (largest image in the hero row) as rendered in the first screen.
const PHOTO_JS = `(() => {
  const hero = document.querySelector('main > section[data-section="hero"]') || document.querySelector('main > section');
  const imgs = hero ? [...hero.querySelectorAll('img')].filter(i => !/^data:/.test(i.src)) : [];
  if (!imgs.length) return null;
  const vis = r => Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
  const best = imgs.map(i => ({ i, r: i.getBoundingClientRect() })).sort((a, b) => vis(b.r) - vis(a.r))[0];
  return { width: Math.round(best.r.width), height: Math.round(best.r.height), share: vis(best.r) / (innerWidth * innerHeight), natural: best.i.naturalWidth, fit: getComputedStyle(best.i).objectFit };
})()`

export interface PhotoResult { width: number; height: number; share: number; natural: number; fit: string }

// Problems a photo-led first screen must not have, as sentences for the builder.
export function photoProblems(w: number, p: PhotoResult | null): string[] {
  if (!p) return [`at ${w}px the hero shows no photo`]
  const out: string[] = []
  const wide = p.width >= w * (w < 600 ? 0.85 : 0.55)
  if (!wide && p.share < 0.35) out.push(`at ${w}px the hero photo is ${p.width}x${p.height} (${Math.round(p.share * 100)}% of the first screen): make it full-bleed or the dominant share of the first screen`)
  if (p.natural && p.width > p.natural * 1.05) out.push(`at ${w}px the hero photo is shown at ${p.width}px but is only ${p.natural}px wide: do not enlarge it`)
  return out
}

export class FoldChecker {
  private pages = new Map<string, string>()
  private server: Server | null = null
  private origin = ''
  private browser: Browser | null = null

  private async page(): Promise<Cdp> {
    if (!this.server) {
      this.server = createServer((req, res) => {
        const body = this.pages.get(req.url?.split('?')[0] ?? '')
        res.writeHead(body === undefined ? 404 : 200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(body ?? '')
      })
      await new Promise<void>(r => this.server?.listen(0, '127.0.0.1', r))
      this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
    }
    if (!this.browser) {
      this.browser = await launchChrome()
      await this.browser.page.send('Page.enable')
    }
    return this.browser.page
  }

  private async open(path: string, width: number, height: number, wait: number, scheme: Scheme = 'light'): Promise<Cdp> {
    const p = await this.page()
    await p.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] })
    await p.send('Page.navigate', { url: this.origin + path })
    await delay(wait)
    return p
  }

  async fold(name: string, html: string, width: number, height: number): Promise<FoldResult> {
    this.pages.set(`/${name}.html`, html)
    const p = await this.open(`/${name}.html`, width, height, 2500)
    const r = await evalIn<{ visible: boolean; detail: string }>(p, H1_JS)
    return { width, height, ...r }
  }

  async heroPhoto(name: string, html: string, width: number, height: number): Promise<PhotoResult | null> {
    this.pages.set(`/${name}.html`, html)
    const p = await this.open(`/${name}.html`, width, height, 3500)
    await evalIn(p, `new Promise(r => { const t = Date.now(); const go = () => [...document.images].every(i => i.complete) || Date.now() - t > 15000 ? r(true) : setTimeout(go, 200); go(); })`)
    return evalIn<PhotoResult | null>(p, PHOTO_JS)
  }

  // Render probe for the builder: H1 fold and (tier A) the hero photo's share, at 390x844 and 1440x900.
  async probe(name: string, html: string, photoLed: boolean): Promise<string[]> {
    const out: string[] = []
    for (const [w, h] of [[390, 844], [1440, 900]]) {
      const f = await this.fold(name, html, w, h)
      if (!f.visible) out.push(`at ${w}x${h} the H1 is not fully visible in the first screen (${f.detail})`)
      if (photoLed) out.push(...photoProblems(w, await this.heroPhoto(name, html, w, h)))
    }
    return out
  }

  async shot(name: string, width: number, height: number, file: string, scheme: Scheme = 'light'): Promise<void> {
    const framed = width < 500
    const path = framed ? `/${name}-frame.html` : `/${name}.html`
    if (framed) this.pages.set(path, `<!doctype html><body style="margin:0;background:#888"><iframe src="/${name}.html" width="${width}" height="${height}" style="border:0;display:block"></iframe></body>`)
    const p = await this.open(path, framed ? 600 : width, height, 4000, scheme)
    const clip = { x: 0, y: 0, width, height, scale: 1 }
    const r = await p.send('Page.captureScreenshot', { format: 'png', clip })
    fs.writeFileSync(file, Buffer.from(String(r.data), 'base64'))
  }

  // Whole page at a desktop width, viewport kept at 900px high (vh units stay honest).
  async full(name: string, width: number, file: string): Promise<void> {
    const p = await this.open(`/${name}.html`, width, 900, 3500)
    await evalIn(p, `new Promise(r => { const t = Date.now(); const go = () => [...document.images].every(i => i.complete) || Date.now() - t > 45000 ? r(true) : setTimeout(go, 250); [...document.images].forEach(i => { i.loading = 'eager' }); go(); })`)
    const h = await evalIn<number>(p, 'document.documentElement.scrollHeight')
    const r = await p.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: Math.min(h, 16000), scale: 1 } })
    fs.writeFileSync(file, Buffer.from(String(r.data), 'base64'))
  }

  close(): void {
    this.browser?.stop()
    this.server?.close()
    this.browser = null
    this.server = null
  }
}
