import { launchChrome, type Cdp } from '../../pitch/kit/interactions/_check/cdp'
import { FONT_LOADS } from './fonts'

// HTML to PDF with headless Chrome. v0 draws its PDF with react-pdf and has no HTML
// path, so this uses the only Chrome code path in the repo, the dependency-free CDP
// launcher the pitch QA uses. A fresh Chrome per call, closed in finally.

interface Doc { cdp: Cdp }

async function loadFonts(cdp: Cdp): Promise<void> {
  const loads = FONT_LOADS.map(f => `document.fonts.load('${f}')`).join(',')
  await cdp.send('Runtime.evaluate', { expression: `Promise.all([${loads}]).then(() => document.fonts.ready).then(() => true)`, awaitPromise: true })
}

export async function withDocument<T>(html: string, fn: (doc: Doc) => Promise<T>, size?: { width: number; height: number }): Promise<T> {
  const browser = await launchChrome()
  const cdp = browser.page
  try {
    await cdp.send('Page.enable')
    if (size) await cdp.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false })
    const tree = (await cdp.send('Page.getFrameTree')) as { frameTree: { frame: { id: string } } }
    await cdp.send('Page.setDocumentContent', { frameId: tree.frameTree.frame.id, html })
    await loadFonts(cdp)
    return await fn({ cdp })
  } finally {
    cdp.close()
    browser.stop()
  }
}

export async function toPdf(html: string): Promise<Buffer> {
  return withDocument(html, async ({ cdp }) => {
    const res = (await cdp.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false })) as { data: string }
    const pdf = Buffer.from(res.data, 'base64')
    assertHasText(pdf)
    return pdf
  })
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
