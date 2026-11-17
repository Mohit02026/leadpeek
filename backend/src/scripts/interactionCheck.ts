import { loadInteractions, Interaction } from '../pitch/kit/interactions'
import { launchChrome, Cdp, CdpEvent } from '../pitch/kit/interactions/_check/cdp'
import { startHost } from '../pitch/kit/interactions/_check/host'
import { lintInteraction } from '../pitch/kit/interactions/_check/lint'
import { evalIn, delay, pressKey, runSteps, StepCtx } from '../pitch/kit/interactions/_check/steps'

// Usage: npx ts-node --transpile-only src/scripts/interactionCheck.ts [--sparse] [interaction-id ...]
// --sparse swaps the stub for a worst-case kit token set (3 sizes, 1 padding, no matching radius roles).
// Loads each snippet into a minimal host page in headless Chrome at 320, 390 and 1280 wide with
// reduced motion off and on. Asserts: no page or console errors, no horizontal overflow, the
// `test` steps from interaction.json, and a visible focus ring on every control reached by Tab.
// Exits non-zero if any cell fails. Dependency-free: drives Chrome over CDP directly.

const WIDTHS = [320, 390, 1280]
const MODES: Array<'motion' | 'reduced'> = ['motion', 'reduced']
const HEIGHT = 800

interface Cell { label: string; failures: string[] }

let sink: string[] = []

function collectErrors(page: Cdp): void {
  page.onEvent((e: CdpEvent) => {
    if (e.method === 'Runtime.exceptionThrown') {
      const d = (e.params.exceptionDetails ?? {}) as { exception?: { description?: string }; text?: string }
      sink.push(`page error: ${(d.exception?.description ?? d.text ?? '').split('\n')[0]}`)
    } else if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') {
      const args = (e.params.args ?? []) as Array<{ value?: unknown; description?: string }>
      sink.push(`console.error: ${args.map((a) => String(a.value ?? a.description ?? '')).join(' ').slice(0, 120)}`)
    } else if (e.method === 'Log.entryAdded') {
      const en = (e.params.entry ?? {}) as { level?: string; text?: string; url?: string }
      if (en.level === 'error') sink.push(`log error: ${en.text ?? ''} ${en.url ?? ''}`.slice(0, 160))
    }
  })
}

async function configure(page: Cdp, width: number, mode: 'motion' | 'reduced'): Promise<void> {
  await page.send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT, deviceScaleFactor: 1, mobile: false })
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: mode === 'reduced' ? 'reduce' : 'no-preference' }] })
}

async function load(page: Cdp, url: string): Promise<void> {
  let off = (): void => undefined
  const loaded = new Promise<void>((resolve) => { off = page.onEvent((e) => { if (e.method === 'Page.loadEventFired') resolve() }) })
  await page.send('Page.navigate', { url })
  await Promise.race([loaded, delay(8000)])
  off()
  await delay(250)
}

async function overflow(page: Cdp, where: string): Promise<string[]> {
  const o = await evalIn<number>(page, 'document.documentElement.scrollWidth - document.documentElement.clientWidth')
  return o > 0 ? [`horizontal overflow ${o}px ${where}`] : []
}

interface Focused { inRoot: boolean; ring: boolean; tag: string }

const ACTIVE_JS = `(() => { const a = document.activeElement; const root = document.querySelector('[data-ix]');
  if (!a || a === document.body) return { inRoot: false, ring: false, tag: 'body' };
  const cs = getComputedStyle(a); const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
  return { inRoot: root.contains(a), ring, tag: a.tagName.toLowerCase() + (a.className ? '.' + String(a.className).split(' ')[0] : '') }; })()`

// Tab through the page from the top. Every control inside the fragment that gets focus must show a ring.
async function focusWalk(page: Cdp): Promise<string[]> {
  const expected = await evalIn<number>(page, `document.querySelectorAll('[data-ix] a[href], [data-ix] button, [data-ix] input, [data-ix] [tabindex]:not([tabindex="-1"])').length`)
  if (expected === 0) return []
  await evalIn(page, 'document.activeElement && document.activeElement.blur()')
  const reached = new Set<string>()
  const failures: string[] = []
  for (let i = 0; i < 40; i++) {
    await pressKey(page, 'Tab')
    const f = await evalIn<Focused>(page, ACTIVE_JS)
    if (!f.inRoot) continue
    reached.add(f.tag)
    if (!f.ring) failures.push(`no visible focus ring on ${f.tag}`)
  }
  if (reached.size === 0) failures.push('no control reachable by Tab')
  return failures
}

async function runCase(page: Cdp, origin: string, item: Interaction, width: number, mode: 'motion' | 'reduced'): Promise<Cell> {
  const errors: string[] = []
  sink = errors
  await configure(page, width, mode)
  await load(page, `${origin}/host/${item.id}`)
  const failures: string[] = [...await overflow(page, 'on load')]
  if (width !== 320) failures.push(...await runSteps({ page, mode, memory: new Map() } as StepCtx, item.test))
  failures.push(...await overflow(page, 'after steps'))
  if (width !== 320) failures.push(...await focusWalk(page))
  await delay(100)
  return { label: `${width}${mode === 'reduced' ? 'r' : 'm'}`, failures: [...failures, ...new Set(errors)] }
}

function pad(s: string, n: number): string { return s.length >= n ? s : s + ' '.repeat(n - s.length) }

function printTable(rows: Array<{ id: string; lint: string[]; cells: Cell[] }>): void {
  const cols = ['lint', ...WIDTHS.flatMap((w) => MODES.map((m) => `${w}${m === 'reduced' ? 'r' : 'm'}`))]
  process.stdout.write(`${pad('interaction', 28)}${cols.map((c) => pad(c, 7)).join('')}\n`)
  for (const r of rows) {
    const cells = [r.lint.length ? 'FAIL' : 'ok', ...r.cells.map((c) => (c.failures.length ? 'FAIL' : 'ok'))]
    process.stdout.write(`${pad(r.id, 28)}${cells.map((c) => pad(c, 7)).join('')}\n`)
  }
  process.stdout.write('\nm = motion allowed, r = prefers-reduced-motion. 320 checks load, overflow, errors; 390 and 1280 also run the test steps and the Tab focus-ring walk.\n')
  for (const r of rows) {
    const lines = [...r.lint.map((l) => `lint: ${l}`), ...r.cells.flatMap((c) => c.failures.map((f) => `${c.label}: ${f}`))]
    if (lines.length) process.stdout.write(`\n${r.id}\n${lines.map((l) => `  ${l}`).join('\n')}\n`)
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2)
  const sparse = args.includes('--sparse')
  const only = args.filter((a) => !a.startsWith('--'))
  const items = loadInteractions().filter((i) => only.length === 0 || only.includes(i.id))
  const host = await startHost(items, sparse ? '_tokens.sparse.css' : '_tokens.css')
  const browser = await launchChrome()
  const rows: Array<{ id: string; lint: string[]; cells: Cell[] }> = []
  try {
    await browser.page.send('Runtime.enable')
    await browser.page.send('Log.enable')
    await browser.page.send('Page.enable')
    collectErrors(browser.page)
    for (const item of items) {
      const cells: Cell[] = []
      for (const w of WIDTHS) for (const m of MODES) cells.push(await runCase(browser.page, host.origin, item, w, m))
      rows.push({ id: item.id, lint: lintInteraction(item), cells })
    }
  } finally {
    browser.stop()
    host.close()
  }
  printTable(rows)
  const bad = rows.some((r) => r.lint.length > 0 || r.cells.some((c) => c.failures.length > 0))
  process.stdout.write(bad ? '\nRESULT: FAIL\n' : `\nRESULT: PASS (${rows.length} interactions)\n`)
  return bad ? 1 : 0
}

main().then((code) => process.exit(code), (e: Error) => { process.stdout.write(`check crashed: ${e.message}\n`); process.exit(2) })
