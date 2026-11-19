import { createServer, Server } from 'http'
import type { AddressInfo } from 'net'
import { Browser, Cdp, CdpEvent, launchChrome } from '../kit/interactions/_check/cdp'
import { delay, evalIn, runSteps } from '../kit/interactions/_check/steps'
import { loadInteractions, Interaction } from '../kit/interactions'
import { CellReport, RenderReport, Renderer, ScreenReport, SCHEMES, WIDTHS, Scheme } from './renderTypes'
import type { Shot, ShotOptions } from './renderTypes'
import { LAYOUT_JS, TAIL_JS } from './probeLayout'
import { SCREEN_JS } from './probeScreen'
import { FORM_COUNT_JS, MEASURE_JS, PRESENT_INTERACTIONS_JS } from './measure'
import { testForm } from './formTest'
import { pageSteps } from './ixSteps'

// The LOCAL Renderer: installed Chrome over the DevTools protocol, the page served from
// a local http server. The production render worker (card E3) returns the same
// RenderReport over HTTP. Measuring runs with reduced motion emulated so entrance
// animations are at their final state (final rendering = reduced-motion rendering).

const HEIGHT = 800
const FUNCTIONAL_WIDTH = 1280
type RenderError = RenderReport['pageErrors'][number]

// The two first-screen sizes the fold, scale and strip checks (R4) are judged at.
export const SCREENS: ReadonlyArray<{ width: number; height: number }> = [{ width: 1440, height: 900 }, { width: 390, height: 844 }]

async function configure(page: Cdp, width: number, scheme: Scheme, reduced: boolean, height = HEIGHT): Promise<void> {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await page.send('Emulation.setEmulatedMedia', { features: [
    { name: 'prefers-color-scheme', value: scheme },
    { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' },
  ] })
}

// The document and the window that scrolls it: the page itself, or the iframe that stands in for a phone.
const docOf = (framed: boolean): string => (framed ? "document.querySelector('iframe').contentDocument" : 'document')
const winOf = (framed: boolean): string => (framed ? "document.querySelector('iframe').contentWindow" : 'window')

// Applies fullPage and scrollTo; returns the height to capture. Lazy images and reveals need a moment after a scroll.
async function positioned(page: Cdp, o: ShotOptions, framed: boolean): Promise<number> {
  const total = await evalIn<number>(page, `${docOf(framed)}.documentElement.scrollHeight`)
  if (o.fullPage) {
    // Lazy photos load only when scrolled to; walk down the page once, then return to the top.
    await evalIn(page, `(async () => { for (let y = 0; y < ${Math.min(total, 7000)}; y += 600) { ${winOf(framed)}.scrollTo(0, y); await new Promise(r => setTimeout(r, 250)) } ${winOf(framed)}.scrollTo(0, 0) })()`)
    await waitImages(page)
    await delay(600)
    return Math.min(Math.max(total, o.height), 7000)
  }
  if (o.scrollTo) {
    const y = o.scrollTo === 'end' ? Math.max(0, total - o.height) : Math.max(0, Math.round((total - o.height) / 2))
    await evalIn(page, `${winOf(framed)}.scrollTo(0, ${y})`)
    await delay(900)
    await waitImages(page)
  }
  return o.height
}

async function load(page: Cdp, url: string): Promise<void> {
  let off = (): void => undefined
  const loaded = new Promise<void>(resolve => { off = page.onEvent(e => { if (e.method === 'Page.loadEventFired') resolve() }) })
  await page.send('Page.navigate', { url })
  await Promise.race([loaded, delay(10_000)])
  off()
  await delay(120)
}

interface Sinks { errors: RenderError[]; resources: string[]; ctx: { width?: number; scheme?: Scheme } }

function listen(page: Cdp, s: Sinks): void {
  page.onEvent((e: CdpEvent) => {
    if (e.method === 'Runtime.exceptionThrown') {
      const d = (e.params.exceptionDetails ?? {}) as { exception?: { description?: string }; text?: string }
      s.errors.push({ kind: 'exception', message: (d.exception?.description ?? d.text ?? '').split('\n')[0], ...s.ctx })
    } else if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') {
      const args = (e.params.args ?? []) as Array<{ value?: unknown; description?: string }>
      s.errors.push({ kind: 'console', message: args.map(a => String(a.value ?? a.description ?? '')).join(' ').slice(0, 160), ...s.ctx })
    } else if (e.method === 'Log.entryAdded') {
      const en = (e.params.entry ?? {}) as { level?: string; text?: string; url?: string; source?: string }
      if (en.level === 'error' && en.source === 'network') s.resources.push(`${en.text ?? ''} ${en.url ?? ''}`.trim().slice(0, 200))
    }
  })
}

const dedupe = <T>(items: T[], key: (t: T) => string): T[] => [...new Map(items.map(i => [key(i), i])).values()]

async function measureCell(page: Cdp, url: string, width: number, scheme: Scheme, fontErrors: Set<string>): Promise<CellReport> {
  await configure(page, width, scheme, true)
  await load(page, url)
  // C7b: a slow first fetch of a large client photo outlasts the load-event cap, so wait for images
  // before reading img.complete; otherwise the first cells report a working photo as broken.
  await waitImages(page)
  const raw = await evalIn<CellReport & { fontErrors: string[] }>(page, MEASURE_JS)
  raw.fontErrors.forEach(f => fontErrors.add(f))
  const { fontErrors: _drop, ...cell } = raw
  const layout = await evalIn<Pick<CellReport, 'collisions' | 'tail' | 'hierarchy'>>(page, LAYOUT_JS)
  return CellReport.parse({ ...cell, ...layout, width, scheme })
}

async function waitImages(page: Cdp): Promise<void> {
  await evalIn(page, `(async () => { const t0 = Date.now(); while (Date.now() - t0 < 20000 && ![...document.images].every(i => i.complete)) await new Promise(r => setTimeout(r, 150)) })()`)
}

async function measureMotionTail(page: Cdp, url: string): Promise<RenderReport['motionTail']> {
  await configure(page, 1440, 'light', false, 900)
  await load(page, url)
  await evalIn(page, `(async () => { const h = Math.min(document.documentElement.scrollHeight, 20000); for (let y = 0; y < h; y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)) } scrollTo(0, 0) })()`)
  await waitImages(page)
  await delay(400)
  return evalIn<{ px: number; allow: number }>(page, TAIL_JS)
}

async function measureScreen(page: Cdp, url: string, s: { width: number; height: number }): Promise<ScreenReport> {
  await configure(page, s.width, 'light', true, s.height)
  await load(page, url)
  await waitImages(page)
  return ScreenReport.parse({ ...(await evalIn<object>(page, SCREEN_JS)), ...s })
}

export class LocalRenderer implements Renderer {
  private pages = new Map<string, string>()
  private server: Server | null = null
  private origin = ''
  private browser: Browser | null = null
  private seq = 0
  private sinks: Sinks = { errors: [], resources: [], ctx: {} }
  private items: Interaction[] | null = null

  private async ensure(): Promise<Cdp> {
    if (!this.server) {
      this.server = createServer((req, res) => {
        const html = this.pages.get(req.url?.split('?')[0] ?? '')
        if (html === undefined) { res.writeHead(404); res.end(); return }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end(html)
      })
      await new Promise<void>(r => this.server?.listen(0, '127.0.0.1', r))
      this.origin = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`
    }
    if (!this.browser) {
      this.browser = await launchChrome()
      const p = this.browser.page
      await Promise.all(['Runtime', 'Log', 'Page'].map(d => p.send(`${d}.enable`)))
      listen(p, this.sinks)
    }
    return this.browser.page
  }

  async render(html: string): Promise<RenderReport> {
    const t0 = Date.now()
    const page = await this.ensure()
    const path = `/p${++this.seq}.html`
    this.pages.set(path, html)
    this.sinks.errors = []
    this.sinks.resources = []
    const fontErrors = new Set<string>()
    const cells: CellReport[] = []
    for (const scheme of SCHEMES) {
      for (const width of WIDTHS) {
        this.sinks.ctx = { width, scheme }
        cells.push(await measureCell(page, this.origin + path, width, scheme, fontErrors))
      }
    }
    this.sinks.ctx = {}
    const screens: ScreenReport[] = []
    for (const s of SCREENS) screens.push(await measureScreen(page, this.origin + path, s))
    const motionTail = await measureMotionTail(page, this.origin + path)
    const functional = await this.functional(page, this.origin + path, html)
    this.pages.delete(path)
    return RenderReport.parse({
      cells,
      pageErrors: dedupe(this.sinks.errors, e => `${e.kind}|${e.message}|${e.width ?? ''}|${e.scheme ?? ''}`),
      resourceErrors: [...new Set(this.sinks.resources)],
      fontErrors: [...fontErrors],
      ...functional,
      screens,
      motionTail,
      ms: Date.now() - t0,
    })
  }

  // A PNG of the first screen for the vision review. Headless Chrome crops windows narrower
  // than about 500px, so a phone width is shown inside an iframe on a wider page.
  async screenshot(html: string, o: ShotOptions): Promise<Shot> {
    const page = await this.ensure()
    const path = `/s${++this.seq}.html`
    this.pages.set(path, html)
    const framed = o.width < 500
    const host = `/s${this.seq}-frame.html`
    if (framed) this.pages.set(host, `<!doctype html><body style="margin:0;background:#888"><iframe src="${path}" width="${o.width}" height="${o.height}" style="border:0;display:block"></iframe></body>`)
    await configure(page, framed ? 600 : o.width, o.scheme ?? 'light', true, o.height)
    await load(page, this.origin + (framed ? host : path))
    await waitImages(page)
    if (framed) await delay(1500)
    const height = await positioned(page, o, framed)
    const r = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !!o.fullPage, clip: { x: 0, y: 0, width: o.width, height, scale: 1 } })
    this.pages.delete(path)
    this.pages.delete(host)
    return { mediaType: 'image/png', base64: String(r.data) }
  }

  // Runs one in-page script on the loaded page at a given width and returns its JSON result.
  // Reduced motion is emulated so entrance animations are at rest; images are awaited before measuring.
  async probe<T>(html: string, width: number, js: string, scheme: Scheme = 'light', reducedMotion = true): Promise<T> {
    const page = await this.ensure()
    const path = `/q${++this.seq}.html`
    this.pages.set(path, html)
    await configure(page, width, scheme, reducedMotion, HEIGHT)
    await load(page, this.origin + path)
    await waitImages(page)
    const out = await evalIn<T>(page, js)
    this.pages.delete(path)
    return out
  }

  // Same as probe(), but loads a live URL directly instead of serving a saved page (JS-rendered sites need this).
  async probeUrl<T>(url: string, width: number, js: string, scheme: Scheme = 'light', reducedMotion = false): Promise<T> {
    const page = await this.ensure()
    await configure(page, width, scheme, reducedMotion, HEIGHT)
    await load(page, url)
    await waitImages(page)
    return evalIn<T>(page, js)
  }

  // Screenshots of a live page at several scroll offsets in one visit. The page is scrolled down in steps so scroll-triggered
  // reveals have fired, and each shot waits for entrance animations to settle.
  async screenshotsUrl(url: string, width: number, height: number, offsets: number[]): Promise<Shot[]> {
    const page = await this.ensure()
    await configure(page, width, 'light', false, height)
    await load(page, url)
    await waitImages(page)
    const shots: Shot[] = []
    let at = 0
    for (const y of [...offsets].sort((a, b) => a - b)) {
      await evalIn(page, `(async () => { for (let p = ${at}; p <= ${y}; p += 400) { scrollTo(0, p); await new Promise(r => setTimeout(r, 220)); } scrollTo(0, ${y}); await new Promise(r => setTimeout(r, 1500)); })()`)
      at = y
      const r = await page.send('Page.captureScreenshot', { format: 'png' })
      shots.push({ mediaType: 'image/png', base64: String(r.data) })
    }
    return shots
  }

  private interactionItems(): Interaction[] {
    this.items ??= loadInteractions()
    return this.items
  }

  private async functional(page: Cdp, url: string, html: string): Promise<Pick<RenderReport, 'forms' | 'interactions'>> {
    await configure(page, FUNCTIONAL_WIDTH, 'light', false)
    await load(page, url)
    const forms: RenderReport['forms'] = []
    const count = await evalIn<number>(page, FORM_COUNT_JS)
    for (let i = 0; i < count; i++) {
      forms.push({ selector: `form[${i}]`, problems: await testForm(page, i, url) })
      await load(page, url)
    }
    const present = await evalIn<string[]>(page, PRESENT_INTERACTIONS_JS)
    const interactions: RenderReport['interactions'] = []
    for (const item of this.interactionItems().filter(i => present.includes(i.id))) {
      const problems = await runSteps({ page, mode: 'motion', memory: new Map() }, pageSteps(item.id, item.test, html))
      interactions.push({ id: item.id, problems, untestable: problems.some(p => /cannot reach|null|not found/i.test(p)) })
      await load(page, url)
    }
    return { forms, interactions }
  }

  close(): void {
    this.browser?.stop()
    this.server?.close()
    this.browser = null
    this.server = null
  }
}
