import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { launchChrome } from '../pitch/kit/interactions/_check/cdp'
import type { Cdp } from '../pitch/kit/interactions/_check/cdp'
import { evalIn } from '../pitch/kit/interactions/_check/steps'
import { MOTION_CSS, MOTION_JS } from '../pitch/kit/motion'

// Browser check of the motion kit on two saved pages. No model, no network beyond localhost. Run:
//   npx ts-node --transpile-only src/scripts/checkMotion.ts
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }
const delay = (ms: number): Promise<void> => new Promise(r => setTimeout(r, ms))

const dir = path.resolve(__dirname, '../../../research/pitch-pipeline/trial2/exp')
const withMotion = (h: string): string => h.replace('</style>', `${MOTION_CSS}\n</style>`).replace('</body>', `<script>\n${MOTION_JS}\n</script>\n</body>`)

async function main(): Promise<void> {
  const pages = new Map<string, string>()
  const server = http.createServer((req, res) => { const h = pages.get(req.url ?? ''); res.writeHead(h ? 200 : 404, { 'content-type': 'text/html' }); res.end(h ?? '') })
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const { page, stop } = await launchChrome()
  const errs: string[] = []
  page.onEvent(e => { if (e.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(e.params).slice(0, 200)) })
  await page.send('Runtime.enable')
  const open = async (key: string, width: number, reduced: boolean): Promise<void> => {
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false })
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] })
    await page.send('Page.navigate', { url: origin + key })
    await delay(1800)
  }
  const count = (p: Cdp, js: string): Promise<number> => evalIn<number>(p, js)

  for (const name of ['skill-1.html', 'locked-2.html']) {
    const src = fs.readFileSync(path.join(dir, name), 'utf8')
    pages.set(`/${name}-m`, withMotion(src))
    pages.set(`/${name}-o`, src)

    await open(`/${name}-m`, 1440, true)
    check((await count(page, "document.documentElement.classList.contains('mk') ? 1 : 0")) === 0, `${name}: with reduced motion the kit does nothing (no mk class)`)
    check((await count(page, "document.querySelectorAll('[data-mk-reveal],[data-mk-stagger],[data-mk-clip]').length")) === 0, `${name}: with reduced motion nothing is tagged or hidden`)

    await open(`/${name}-m`, 1440, false)
    const tagged = await count(page, "document.querySelectorAll('[data-mk-reveal],[data-mk-stagger],[data-mk-clip]').length")
    check(tagged >= 3, `${name}: with motion allowed ${tagged} elements are tagged for reveal`)
    check((await count(page, "document.documentElement.classList.contains('mk-loaded') ? 1 : 0")) === 1, `${name}: the load entrance ran`)
    const w = await count(page, 'document.documentElement.scrollWidth - innerWidth')
    check(w <= 0, `${name}: no horizontal overflow with the kit at 1440 (${w}px)`)
    await evalIn(page, 'window.scrollTo(0, document.documentElement.scrollHeight)')
    await delay(2200)
    const hidden = await count(page, "[...document.querySelectorAll('[data-mk-reveal],[data-mk-stagger],[data-mk-clip]')].filter(e => !e.classList.contains('mk-in')).length")
    check(hidden === 0, `${name}: after jumping to the end nothing is left hidden (${hidden})`)
    const stuck = await count(page, "[...document.querySelectorAll('[data-mk-reveal]')].filter(e => parseFloat(getComputedStyle(e).opacity) < 0.99).length")
    check(stuck === 0, `${name}: every revealed heading ends fully opaque (${stuck} not)`)

    await open(`/${name}-m`, 390, false)
    await evalIn(page, 'window.scrollTo(0, document.documentElement.scrollHeight)')
    await delay(2200)
    const w2 = await count(page, 'document.documentElement.scrollWidth - innerWidth')
    check(w2 <= 0, `${name}: no horizontal overflow with the kit at 390 (${w2}px)`)
    check((await count(page, "[...document.querySelectorAll('[data-mk-reveal],[data-mk-stagger],[data-mk-clip]')].filter(e => !e.classList.contains('mk-in')).length")) === 0, `${name}: at 390 nothing is left hidden after scrolling to the end`)
  }
  check(errs.length === 0, `no script errors${errs.length ? `: ${errs[0]}` : ''}`)
  stop()
  server.close()
  process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
  process.exit(bad === 0 ? 0 : 1)
}

main().catch(e => { process.stdout.write(`failed: ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
