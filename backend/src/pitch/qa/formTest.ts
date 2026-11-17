import type { Cdp } from '../kit/interactions/_check/cdp'
import { evalIn, delay } from '../kit/interactions/_check/steps'

// Functional test for forms (qa-environment.md): submit empty (URL must not change,
// an inline message must appear, focus must reach a field), then submit valid sample
// data and expect a visible success message. A page that navigates natively fails.

interface FormState { url: string; focusInField: boolean; message: string }

const STATE_JS = (i: number): string => String.raw`(() => {
  const f = document.forms[${i}];
  if (!f) return { url: location.href, focusInField: false, message: '' };
  const shown = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const sel = '[role=alert],[role=status],[aria-live],.error,.errors,.field-error,[data-error],[id*=error],[id*=status],[id*=msg],[id*=success],.success,.form-msg';
  const msgs = [...document.querySelectorAll(sel)].filter((e) => shown(e) && e.innerText.trim());
  const a = document.activeElement;
  return { url: location.href, focusInField: !!a && f.contains(a) && /^(input|select|textarea)$/i.test(a.tagName), message: msgs.map((e) => e.innerText.trim()).join(' | ').slice(0, 120) };
})()`

const SUBMIT_JS = (i: number): string => String.raw`(() => {
  const f = document.forms[${i}];
  const b = f.querySelector('[type=submit],button:not([type=button]):not([type=reset])');
  if (b) b.click(); else f.requestSubmit();
})()`

const FILL_JS = (i: number): string => String.raw`(() => {
  const f = document.forms[${i}];
  const fire = (e) => { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  [...f.elements].forEach((e) => {
    const t = (e.type || '').toLowerCase();
    if (e.disabled || /^(hidden|submit|button|reset|file)$/.test(t)) return;
    if (t === 'checkbox' || t === 'radio') { e.checked = true; fire(e); return; }
    if (e.tagName === 'SELECT') { const o = [...e.options].find((x) => x.value); if (o) e.value = o.value; fire(e); return; }
    const hint = (e.name + ' ' + e.id + ' ' + (e.placeholder || '')).toLowerCase();
    e.value = t === 'email' || /mail/.test(hint) ? 'test@example.com' : t === 'tel' || /phone|tel/.test(hint) ? '5125550100'
      : t === 'number' ? '1' : t === 'url' ? 'https://example.com' : /name/.test(hint) ? 'Test Person' : 'Test message';
    fire(e);
  });
})()`

async function submit(page: Cdp, i: number): Promise<FormState> {
  await evalIn(page, SUBMIT_JS(i))
  await delay(350)
  return evalIn<FormState>(page, STATE_JS(i))
}

export async function testForm(page: Cdp, i: number, url: string): Promise<string[]> {
  const problems: string[] = []
  const empty = await submit(page, i)
  if (empty.url !== url) return ['submitting empty navigated the page (native submit, personal data would land in the URL)']
  if (!empty.message) problems.push('submitting empty shows no inline message')
  if (!empty.focusInField) problems.push('submitting empty does not move focus to a field')
  await evalIn(page, FILL_JS(i))
  const valid = await submit(page, i)
  if (valid.url !== url) problems.push('submitting valid data navigated the page (native submit)')
  else if (!valid.message || valid.message === empty.message) problems.push('valid submission shows no success message')
  return problems
}
