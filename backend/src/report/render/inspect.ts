import { withDocument } from './pdf'

// Dev tooling for the check scripts: one PNG per page and an overflow measurement.
// Not used by renderReport or toPdf.

export interface PageIssue { page: number; kind: string; detail: string }

const PAGE_PX = { width: 816, height: 1056 }

// Runs in the page. For each .page: any text-bearing element whose box leaves the
// content width, or whose bottom passes the footer rule, or a clipped scroll box.
const MEASURE = `(() => {
  const out = []
  const pages = [...document.querySelectorAll('.page')]
  pages.forEach((pg, i) => {
    const pr = pg.getBoundingClientRect()
    const foot = pg.querySelector('.foot').getBoundingClientRect()
    const content = pg.querySelector('.content')
    const cr = content ? content.getBoundingClientRect() : pr
    const bodyEls = [...pg.querySelectorAll('.content *, .cover-body *')].filter(e => e.children.length === 0 || e.tagName === 'P')
    let bottom = 0
    bodyEls.forEach(e => {
      const r = e.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return
      bottom = Math.max(bottom, r.bottom - pr.top)
      if (r.right > pr.right - 36 || r.left < pr.left + 36) out.push({ page: i + 1, kind: 'horizontal', detail: (e.textContent || '').trim().slice(0, 60) + ' [' + Math.round(r.left - pr.left) + '..' + Math.round(r.right - pr.left) + ']' })
      if (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible') out.push({ page: i + 1, kind: 'clipped', detail: (e.textContent || '').trim().slice(0, 60) })
    })
    if (bottom > foot.top - pr.top - 6) out.push({ page: i + 1, kind: 'vertical', detail: 'content bottom ' + Math.round(bottom) + 'px, footer top ' + Math.round(foot.top - pr.top) + 'px' })
    if (cr.bottom < 0) out.push({ page: i + 1, kind: 'layout', detail: 'content box off page' })
  })
  return out
})()`

// The overflow findings alone, without the page images: what a delivered report is judged on.
export async function pageIssues(html: string): Promise<PageIssue[]> {
  return withDocument(html, async ({ cdp }) => {
    const found = (await cdp.send('Runtime.evaluate', { expression: MEASURE, returnByValue: true })) as { result: { value: PageIssue[] } }
    return found.result.value
  }, PAGE_PX)
}

export async function pagePngs(html: string): Promise<{ pngs: Buffer[]; issues: PageIssue[] }> {
  return withDocument(html, async ({ cdp }) => {
    const found = (await cdp.send('Runtime.evaluate', { expression: MEASURE, returnByValue: true })) as { result: { value: PageIssue[] } }
    const pngs: Buffer[] = []
    const count = ((await cdp.send('Runtime.evaluate', { expression: 'document.querySelectorAll(".page").length', returnByValue: true })) as { result: { value: number } }).result.value
    for (let i = 0; i < count; i++) {
      const clip = { x: 0, y: i * PAGE_PX.height, width: PAGE_PX.width, height: PAGE_PX.height, scale: 1 }
      const shot = (await cdp.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true })) as { data: string }
      pngs.push(Buffer.from(shot.data, 'base64'))
    }
    return { pngs, issues: found.result.value }
  }, PAGE_PX)
}
