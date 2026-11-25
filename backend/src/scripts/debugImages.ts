import fs from 'node:fs'
import { LocalRenderer } from '../pitch/qa/localRenderer'

// Debug: for a saved page, each image's state after forcing it eager and waiting. No model call.
//   npx tsx src/scripts/debugImages.ts <page.html>
async function main(): Promise<void> {
  const file = process.argv[2]
  if (!file) { console.log('usage: debugImages.ts <page.html>'); process.exit(1) }
  const r = new LocalRenderer()
  try {
    const out = await r.probe<unknown[]>(fs.readFileSync(file, 'utf8'), 1440, `(async () => { const imgs = [...document.images]; imgs.forEach(i => { i.loading = 'eager' }); await new Promise(res => setTimeout(res, 6000)); return imgs.map(i => ({ src: i.currentSrc || i.src, srcAttr: i.getAttribute('src'), complete: i.complete, w: i.naturalWidth, loading: i.getAttribute('loading'), display: getComputedStyle(i).display, parent: i.parentElement && i.parentElement.tagName })) })()`)
    console.log(JSON.stringify(out, null, 1))
  } finally { r.close() }
}
main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })
