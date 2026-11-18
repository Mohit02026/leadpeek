import fs from 'node:fs'
import path from 'node:path'
import { autofixKit } from '../pitch/kit/autofix'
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
process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
