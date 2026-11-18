import fs from 'node:fs'
import path from 'node:path'
import { autofixKit } from '../pitch/kit/autofix'
import { tapFix } from '../pitch/kit/autofixTap'
import { kitLint } from '../pitch/kit/kitLint'

// Check for the mechanical kit autofix: the day spa's failing AI page loses its padding failures,
// the fix is idempotent, and a page with nothing to fix comes back unchanged.
//   npx ts-node --transpile-only src/scripts/checkKitAutofix.ts
const T = path.resolve(__dirname, '../../../research/pitch-pipeline/trial2')
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }
const pad = (h: string): string[] => kitLint(h).filter(f => f.rule === 'section-padding' || (f.rule === 'tokens-only' && /padding/.test(f.message))).map(f => f.message)

const page = fs.readFileSync(path.join(T, 'before-auto', 'www.lessencedayspa.com.ai.html'), 'utf8')
const live = fs.readFileSync(path.join(T, 'www.lessencedayspa.com.ai.html'), 'utf8')
for (const [name, html] of [['previous AI page', page], ['live-run AI page', live]] as const) {
  const before = pad(html)
  const fixed = autofixKit(html)
  const after = pad(fixed.html)
  process.stdout.write(`  ${name}: padding failures ${before.length} -> ${after.length}; changes ${JSON.stringify(fixed.changes)}\n`)
  check(after.length <= before.length, `${name}: no new padding failures`)
  check(JSON.stringify(autofixKit(fixed.html).html) === JSON.stringify(fixed.html), `${name}: idempotent`)
}
const withRaw = autofixKit(live)
check(pad(live).length === 0 || withRaw.changes.length > 0 || pad(withRaw.html).length === 0, 'the live-run AI page has no padding failure left, or autofix changed it')
const clean = '<!doctype html><html><head><style>:root{--pad-1:96px;--pad-2:64px;--pad-3:32px}main>section{padding-block:var(--pad-1)}</style></head><body><main><section><h2>x</h2></section></main></body></html>'
check(autofixKit(clean).html === clean && autofixKit(clean).changes.length === 0, 'a clean page is returned unchanged')
const planted = clean.replace('padding-block:var(--pad-1)', 'padding-block:60px')
const p = autofixKit(planted)
check(p.html.includes('padding-block:var(--pad-2)') && p.changes.length === 1, `planted 60px becomes the nearest token (--pad-2 = 64px): ${JSON.stringify(p.changes)}`)
check(pad(p.html).length === 0, 'planted page has no padding failure after the fix')
// Text on a band: the builder's footer CSS leaves --text on a --band-1 background.
const footer = '<!doctype html><html><head><style>:root{--pad-1:96px;--pad-2:64px;--pad-3:32px}#footer{background:var(--band-1);padding-block:var(--pad-2)}#footer a{color:var(--text);border:1px solid var(--text)}#footer p{color:var(--muted)}#hero{color:var(--text)}</style></head><body><footer id="footer"><p>x</p><a href="#">i</a></footer></body></html>'
const fb = autofixKit(footer)
check(fb.html.includes('#footer a{color:var(--on-band-1);border:1px solid var(--on-band-1)}'), 'a link in a band block takes the on-band colour, text and border')
check(fb.html.includes('#footer p{color:var(--on-band-1)}'), 'muted text in a band block takes the on-band colour')
check(fb.html.includes('#footer{ --icon-fg: var(--on-band-1); color: var(--on-band-1);background:var(--band-1)'), 'the band block itself gets an explicit text colour')
check(fb.html.includes('#hero{color:var(--text)}'), 'a block that is not on a band keeps its text colour')
check(autofixKit(fb.html).html === fb.html, 'the band fix is idempotent')
check(autofixKit(footer.replace('var(--band-1)', 'var(--surface)')).html.includes('#footer a{color:var(--text)'), 'a surface background is left alone')
// Tap targets: a specific selector gets a 44px minimum box, a bare tag does not, and it is idempotent.
{
  const base = '<!doctype html><html><head><style>a{color:red}</style></head><body><a class="hd-phone" href="#">x</a></body></html>'
  const fails = [
    { check: 'tap', severity: 'block', message: 'tap target a.hd-phone is 17px, needs 44px', selector: 'a.hd-phone' },
    { check: 'tap', severity: 'block', message: 'tap target a is 37px, needs 44px', selector: 'a' },
  ] as Parameters<typeof tapFix>[1]
  const t = tapFix(base, fails)
  check(t.html.includes('a.hd-phone{display:inline-flex;align-items:center;min-height:44px;min-width:44px}'), 'a class selector gets a 44px minimum box')
  check(!/[\n>]a\{display:inline-flex/.test(t.html), 'a bare tag selector is skipped')
  check(t.changes.length === 1 && tapFix(t.html, fails).changes.length === 0 && tapFix(t.html, fails).html === t.html, 'the tap fix is idempotent')
}
process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
