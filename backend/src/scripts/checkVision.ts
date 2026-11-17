import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { HandoffPending } from '../ai/pitchJson'
import type { Transport } from '../ai/pitchTransport'
import { loop, runChecks } from '../pitch/qaLoop'
import type { QaContext } from '../pitch/qaLoop'
import { RenderReport } from '../pitch/qa/renderTypes'
import type { Renderer } from '../pitch/qa/renderTypes'
import { LocalRenderer } from '../pitch/qa/localRenderer'
import { referenceShots, reviewPage, verdictFailures, VisionVerdict } from '../pitch/qa/visionReview'
import { CONWAY_BRIEF, CONWAY_LEDGER, loadFacts, readReference } from '../pitch/qa/checkFixtures'
import { trialCase } from '../pitch/qa/checkPlants'

// Usage: npx ts-node --transpile-only src/scripts/checkVision.ts [--handoff <host>]
// Card R4 check of the vision review stage. Offline part (no Chrome, no model): verdict to
// failure mapping, reference screenshots, runChecks and loop with vision off and on (fake
// transport), a pending handoff propagating, a renderer without screenshot(). With
// --handoff <host> it runs the real review of that C7 trial page in handoff mode (own dir
// trial/handoff-r4/<host>/): it prints the request path while the answer is pending.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const rows: Array<[string, boolean]> = []
const record = (name: string, ok: boolean, detail: string): void => { rows.push([name, ok]); out(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`) }

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const EMPTY = RenderReport.parse({ cells: [], pageErrors: [], resourceErrors: [], fontErrors: [], forms: [], interactions: [], ms: 0 })

const verdict = (v: Partial<VisionVerdict>): VisionVerdict => VisionVerdict.parse({
  referenceMoveVisible: { visible: true, evidence: 'giant word' }, overlaps: [], emptyAreas: [], outOfScale: [], awkwardCrops: [], verdict: 'pass', fixes: [], ...v,
})

function mapping(): void {
  const fx = verdictFailures(verdict({
    verdict: 'fix', overlaps: [{ region: 'top-right of the 1440 shot', what: 'link crosses the word' }], awkwardCrops: [{ region: 'left of the 390 shot', what: 'face cut' }],
    fixes: [{ kind: 'overlap', selectorHint: 'caption links', change: 'add 24px of space' }, { kind: 'crop', selectorHint: 'hero image', change: 'object-position top' }],
  }))
  record('v1 overlap fix blocks, crop fix only warns', fx.some(f => f.check === 'vision-overlap' && f.severity === 'block' && f.selector === 'caption links') && fx.some(f => f.check === 'vision-crop' && f.severity === 'warn'), fx.map(f => `${f.severity} ${f.check}`).join(', '))
  const bare = verdictFailures(verdict({ verdict: 'fix', emptyAreas: [{ region: 'bottom of the 1440 shot', what: '150px blank' }], outOfScale: [{ region: 'centre of the 1440 shot', what: 'photo 450px' }] }))
  record('v2 a finding with no fix still yields a blocking failure', bare.filter(f => f.severity === 'block').length === 2, bare.map(f => f.check).join(', '))
  const gone = verdictFailures(verdict({ referenceMoveVisible: { visible: false, evidence: 'photo is not full-bleed' }, verdict: 'fail' }))
  record('v3 reference move missing warns, verdict fail blocks', gone.some(f => f.check === 'vision-reference' && f.severity === 'warn') && gone.some(f => f.check === 'vision-fail' && f.severity === 'block'), gone.map(f => f.check).join(', '))
  record('v4 a clean verdict yields nothing', verdictFailures(verdict({})).length === 0, 'none')
  const refs = referenceShots(CONWAY_BRIEF)
  record('v5 reference screenshots load for the brief references', refs.length === 2 && refs.every(r => typeof r.image !== 'string'), refs.map(r => r.id).join(', '))
}

function stub(shots: { n: number }, screenshot = true): Renderer {
  return { render: async () => EMPTY, ...(screenshot ? { screenshot: async () => { shots.n++; return { mediaType: 'image/png' as const, base64: PNG } } } : {}) }
}

const REPLY = JSON.stringify(verdict({ verdict: 'fix', overlaps: [{ region: 'centre of the 1440 shot', what: 'caption over word' }], fixes: [{ kind: 'overlap', selectorHint: 'caption row', change: 'space it out' }] }))

async function wiring(): Promise<void> {
  const calls = { n: 0 }
  const transport: Transport = async () => { calls.n++; return { text: REPLY, inputTokens: 0, outputTokens: 0 } }
  const html = readReference('conway_c0.html')
  const base = { facts: loadFacts('www.conwayelectric.com'), ledger: CONWAY_LEDGER, brief: CONWAY_BRIEF }
  const shots = { n: 0 }
  const off = await runChecks(html, { ...base, renderer: stub(shots) })
  record('w1 vision off by default: no screenshot, no model call, no vision failure', shots.n === 0 && calls.n === 0 && !off.some(f => f.check.startsWith('vision')), `shots ${shots.n}, calls ${calls.n}`)
  const ctx: QaContext = { ...base, renderer: stub(shots), vision: { json: { mode: 'live', transport } } }
  const on = await runChecks(html, ctx)
  record('w2 vision on: two page shots, one model call, blocking vision-overlap', shots.n === 2 && calls.n === 1 && on.some(f => f.check === 'vision-overlap' && f.severity === 'block'), `shots ${shots.n}, calls ${calls.n}`)
  const none = await runChecks(html, { ...ctx, renderer: stub({ n: 0 }, false) })
  record('w3 renderer without screenshot(): review skipped, no error', !none.some(f => f.check.startsWith('vision')), 'skipped')
  calls.n = 0
  const res = await loop(html, { ...base, renderer: stub(shots) }, async h => h, { maxRounds: 1, vision: { json: { mode: 'live', transport } } })
  record('w4 loop(opts.vision) puts the finding into the failures', res.failures.some(f => f.check === 'vision-overlap') && calls.n >= 1, `calls ${calls.n}, passed ${res.passed}`)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r4-handoff-'))
  let pending = false
  try { await runChecks(html, { ...base, renderer: stub(shots), vision: { json: { mode: 'handoff', handoffDir: dir, cacheDir: dir } } }) } catch (e) { pending = e instanceof HandoffPending }
  record('w5 a pending handoff propagates out of runChecks', pending, fs.readdirSync(dir).some(f => f.endsWith('.request.json')) ? 'request written' : 'no request file')
}

async function live(host: string): Promise<void> {
  const t = trialCase(host, false)
  if (!t) { out(`no trial case for ${host}`); return }
  const dir = path.resolve(__dirname, '../../../research/pitch-pipeline/trial/handoff-r4', host)
  fs.mkdirSync(dir, { recursive: true })
  const r = new LocalRenderer()
  try {
    const v = await reviewPage(t.html, r, t.brief, { json: { mode: 'handoff', handoffDir: dir, cacheDir: dir } })
    out(JSON.stringify(v, null, 1))
    verdictFailures(v).forEach(f => out(`  ${f.severity} ${f.check} ${f.selector ?? ''}: ${f.message}`))
  } catch (e) {
    if (e instanceof HandoffPending) out(`PENDING: answer ${e.responsePath} (request ${e.requestPath})`)
    else throw e
  } finally { r.close() }
}

async function main(): Promise<void> {
  const i = process.argv.indexOf('--handoff')
  if (i > 0) { await live(process.argv[i + 1]); return }
  mapping()
  await wiring()
  const bad = rows.filter(x => !x[1])
  out(bad.length ? `\nRESULT: FAIL (${bad.length} of ${rows.length})` : `\nRESULT: PASS (${rows.length} checks)`)
  process.exit(bad.length ? 1 : 0)
}

main().catch((e: Error) => { out(`check crashed: ${e.stack ?? e.message}`); process.exit(2) })
