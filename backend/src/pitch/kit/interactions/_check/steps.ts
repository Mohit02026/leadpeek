import type { Cdp, Json } from './cdp'
import type { TestStep } from '../index'

// Executes one `test` step from interaction.json inside the page. Real input events go through
// CDP (mouse, keyboard), so clicks and key presses behave as a visitor's would.

export interface StepCtx { page: Cdp; mode: 'motion' | 'reduced'; memory: Map<string, string> }

const KEYS: Record<string, { key: string; code: string; vk: number; text?: string }> = {
  Tab: { key: 'Tab', code: 'Tab', vk: 9 },
  Enter: { key: 'Enter', code: 'Enter', vk: 13, text: '\r' },
  Space: { key: ' ', code: 'Space', vk: 32, text: ' ' },
  End: { key: 'End', code: 'End', vk: 35 },
  Home: { key: 'Home', code: 'Home', vk: 36 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
}

export async function evalIn<T>(page: Cdp, expression: string): Promise<T> {
  const r = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (r.exceptionDetails) {
    const d = r.exceptionDetails as { exception?: { description?: string }; text?: string }
    throw new Error(d.exception?.description?.split('\n')[0] ?? d.text ?? 'evaluate failed')
  }
  return (r.result as { value: T }).value
}

const q = (sel: string): string => `document.querySelector(${JSON.stringify(sel)})`
export const delay = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export async function pressKey(page: Cdp, name: string): Promise<void> {
  const k = KEYS[name]
  if (!k) throw new Error(`unknown key ${name}`)
  const base: Json = { key: k.key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk }
  await page.send('Input.dispatchKeyEvent', { ...base, type: k.text ? 'keyDown' : 'rawKeyDown', ...(k.text ? { text: k.text } : {}) })
  await page.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' })
}

async function center(page: Cdp, sel: string): Promise<{ x: number; y: number }> {
  const r = await evalIn<{ x: number; y: number; w: number } | null>(page, `(() => {
    const el = ${q(sel)}; if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width };
  })()`)
  if (!r || r.w === 0) throw new Error(`cannot reach ${sel}`)
  return r
}

async function mouse(page: Cdp, type: string, x: number, y: number, pressed = false): Promise<void> {
  await page.send('Input.dispatchMouseEvent', { type, x, y, button: pressed || type === 'mouseReleased' ? 'left' : 'none', buttons: pressed ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 })
}

async function drag(page: Cdp, sel: string, dx: number): Promise<void> {
  const { x, y } = await center(page, sel)
  await mouse(page, 'mouseMoved', x, y)
  await mouse(page, 'mousePressed', x, y, true)
  for (let i = 1; i <= 6; i++) await mouse(page, 'mouseMoved', x + (dx * i) / 6, y, true)
  await mouse(page, 'mouseReleased', x + dx, y)
}

async function doAction(ctx: StepCtx, s: TestStep): Promise<void> {
  const { page } = ctx
  const sel = s.sel ?? ''
  switch (s.do) {
    case 'click': { const c = await center(page, sel); await mouse(page, 'mouseMoved', c.x, c.y); await mouse(page, 'mousePressed', c.x, c.y, true); await mouse(page, 'mouseReleased', c.x, c.y); break }
    case 'hover': { const c = await center(page, sel); await mouse(page, 'mouseMoved', c.x, c.y); break }
    case 'focus': await evalIn(page, `${q(sel)}.focus()`); break
    case 'press': await pressKey(page, s.name ?? ''); break
    case 'drag': await drag(page, sel, s.dx ?? 0); break
    case 'scrollTo': await evalIn(page, `${q(sel)}.scrollIntoView({ block: ${JSON.stringify(s.align ?? 'center')}, behavior: 'instant' })`); break
    case 'scrollBy': await evalIn(page, `window.scrollBy(0, ${s.y ?? 0})`); break
    case 'scrollToEnd': await evalIn(page, 'window.scrollTo(0, document.documentElement.scrollHeight)'); break
    case 'wait': await delay(s.ms ?? 100); break
    case 'remember': ctx.memory.set(s.key ?? '', await evalIn<string>(page, `getComputedStyle(${q(sel)})[${JSON.stringify(s.name)}]`)); break
    default: throw new Error('step has no action')
  }
  if (s.do !== 'wait') await delay(60)
}

function compare(label: string, actual: number, s: TestStep): string | null {
  if (s.eq !== undefined && actual !== s.eq) return `${label} is ${actual}, expected ${s.eq}`
  if (s.gt !== undefined && !(actual > s.gt)) return `${label} is ${actual}, expected > ${s.gt}`
  if (s.lt !== undefined && !(actual < s.lt)) return `${label} is ${actual}, expected < ${s.lt}`
  return null
}

const VISIBLE_JS = (sel: string): string => `(() => { const el = ${q(sel)}; if (!el) return false;
  const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
  return b.width > 0 && b.height > 0 && cs.visibility === 'visible' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.5; })()`

type Read = <T>(expr: string) => Promise<T>

async function checkDom(read: Read, s: TestStep): Promise<string | null> {
  const sel = s.sel ?? ''
  const want = s.value ?? ''
  const jn = JSON.stringify(s.name)
  switch (s.expect) {
    case 'attr': { const v = await read<string | null>(`${q(sel)}.getAttribute(${jn})`); return v === want ? null : `${sel} ${s.name}="${v}", expected "${want}"` }
    case 'prop': {
      const v = await read<string>(`String(${q(sel)}[${jn}])`)
      return s.value !== undefined ? (v === want ? null : `${sel}.${s.name}="${v}", expected "${want}"`) : compare(`${sel}.${s.name}`, Number(v), s)
    }
    case 'text': { const v = await read<string>(`${q(sel)}.textContent.trim().replace(/\\s+/g, ' ')`); return new RegExp(want).test(v) ? null : `${sel} text "${v.slice(0, 60)}" does not match /${want}/` }
    case 'visible': return (await read<boolean>(VISIBLE_JS(sel))) ? null : `${sel} is not visible`
    case 'hidden': return (await read<boolean>(VISIBLE_JS(sel))) ? `${sel} is visible, expected hidden` : null
    case 'style': { const v = await read<string>(`getComputedStyle(${q(sel)})[${jn}]`); return v === want ? null : `${sel} ${s.name}="${v}", expected "${want}"` }
    case 'hasClass': return (await read<boolean>(`${q(sel)}.classList.contains(${JSON.stringify(want)})`)) ? null : `${sel} lacks class ${want}`
    case 'count': return compare(`count(${sel})`, await read<number>(`document.querySelectorAll(${JSON.stringify(sel)}).length`), s)
    default: return null
  }
}

async function checkState(ctx: StepCtx, read: Read, s: TestStep): Promise<string | null> {
  const sel = s.sel ?? ''
  const jn = JSON.stringify(s.name)
  switch (s.expect) {
    case 'cssvar': {
      const v = await read<string>(`getComputedStyle(${q(sel)}).getPropertyValue(${jn}).trim()`)
      return s.value !== undefined ? (v === s.value ? null : `${s.name}="${v}", expected "${s.value}"`) : compare(s.name ?? '', parseFloat(v), s)
    }
    case 'focused': return (await read<boolean>(`document.activeElement === ${q(sel)}`)) ? null : `${sel} is not focused`
    case 'changed':
    case 'same': {
      const now = await read<string>(`getComputedStyle(${q(sel)})[${jn}]`)
      const differs = now !== ctx.memory.get(s.key ?? '')
      return differs === (s.expect === 'changed') ? null : `${sel} ${s.name} ${s.expect === 'changed' ? 'did not change' : 'changed'}`
    }
    default: return `unknown expectation ${s.expect}`
  }
}

const DOM_EXPECTS = ['attr', 'prop', 'text', 'visible', 'hidden', 'style', 'hasClass', 'count']

function checkExpect(ctx: StepCtx, s: TestStep): Promise<string | null> {
  const read: Read = (expr) => evalIn(ctx.page, expr)
  return DOM_EXPECTS.includes(s.expect ?? '') ? checkDom(read, s) : checkState(ctx, read, s)
}

// Runs every step that applies to this motion mode; returns failure messages (stops at the first).
export async function runSteps(ctx: StepCtx, steps: TestStep[]): Promise<string[]> {
  for (const [i, s] of steps.entries()) {
    if (s.only && s.only !== ctx.mode) continue
    try {
      const err = s.do ? (await doAction(ctx, s), null) : await checkExpect(ctx, s)
      if (err) return [`step ${i + 1}: ${err}`]
    } catch (e) {
      return [`step ${i + 1} (${s.do ?? s.expect} ${s.sel ?? ''}): ${(e as Error).message}`]
    }
  }
  return []
}
