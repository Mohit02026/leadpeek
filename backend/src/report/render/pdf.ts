import { launchChrome, type Browser, type Cdp } from '../../pitch/kit/interactions/_check/cdp'
import { FONT_LOADS } from './fonts'

// HTML to PDF with headless Chrome. v0 draws its PDF with react-pdf and has no HTML
// path, so this uses the only Chrome code path in the repo, the dependency-free CDP
// launcher the pitch QA uses. A fresh Chrome per call, closed in finally.

interface Doc { cdp: Cdp }

// Limits so a Chrome that stops answering ends the render with an error instead of holding the run: one command
// (fonts, printing) and the whole document.
const FONT_WAIT_MS = 30_000
const PRINT_WAIT_MS = 120_000
const DOCUMENT_MS = 240_000

export interface DocumentOptions { launch?: () => Promise<Browser>; timeoutMs?: number }

interface Evaluated { exceptionDetails?: { text?: string; exception?: { description?: string } } }

async function loadFonts(cdp: Cdp): Promise<void> {
  const loads = FONT_LOADS.map(f => `document.fonts.load('${f}')`).join(',')
  const res = (await cdp.send('Runtime.evaluate', { expression: `Promise.all([${loads}]).then(() => document.fonts.ready).then(() => true)`, awaitPromise: true }, FONT_WAIT_MS)) as Evaluated
  // Chrome reports a rejected promise as details on a normal answer, not as an error.
  if (res.exceptionDetails) throw new Error(`Chrome could not load the report fonts (${(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? 'unknown error').split(/\r?\n/)[0].slice(0, 120)}).`)
}

async function prepare<T>(cdp: Cdp, html: string, fn: (doc: Doc) => Promise<T>, size?: { width: number; height: number }): Promise<T> {
  await cdp.send('Page.enable')
  if (size) await cdp.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false })
  const tree = (await cdp.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
  await cdp.send('Page.setDocumentContent', { frameId: tree.frameTree.frame.id, html })
  await loadFonts(cdp)
  return fn({ cdp })
}

export async function withDocument<T>(html: string, fn: (doc: Doc) => Promise<T>, size?: { width: number; height: number }, o: DocumentOptions = {}): Promise<T> {
  const browser = await (o.launch ?? launchChrome)()
  const cdp = browser.page
  const limitMs = o.timeoutMs ?? DOCUMENT_MS
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`The report page took longer than ${Math.round(limitMs / 1000)} s to render in Chrome, so Chrome was closed.`)), limitMs) })
  const work = prepare(cdp, html, fn, size)
  // If the limit wins, closing Chrome fails the work still in flight; that late failure has no reader.
  work.catch(() => undefined)
  try {
    return await Promise.race([work, limit])
  } finally {
    clearTimeout(timer)
    try { cdp.close() } catch { /* the socket is already gone */ }
    browser.stop()
  }
}

export async function toPdf(html: string, o: DocumentOptions = {}): Promise<Buffer> {
  return withDocument(html, async ({ cdp }) => {
    const res = (await cdp.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false }, PRINT_WAIT_MS)) as { data: string }
    const pdf = Buffer.from(res.data, 'base64')
    assertHasText(pdf)
    return pdf
  }, undefined, o)
}

// A server without fonts prints the page layout and no text. That PDF must never be stored or served.
export function assertHasText(pdf: Buffer): void {
  const raw = pdf.toString('latin1')
  if (!/\/Type\s*\/Font(?![a-zA-Z])/.test(raw) && !/Type3/.test(raw)) throw new Error('The PDF came out with no text: this server has no usable fonts for Chromium.')
}

// Chrome writes one "/Type /Page" object per page and one "/Type /Pages" for the tree.
export function pdfPageCount(pdf: Buffer): number {
  const text = pdf.toString('latin1')
  return (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length
}
