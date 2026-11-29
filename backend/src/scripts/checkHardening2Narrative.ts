import type { Transport, TransportRequest } from '../ai/pitchTransport'
import { PitchApiError } from '../ai/pitchTransport'
import { fallbackNarrative, setSlot } from '../report/narrative/fallback'
import { writeNarrative } from '../report/narrative/stage'
import { validateNarrative } from '../report/narrative/validate'
import { loadGolden, withSlot } from './checkNarrativeKit'

// Usage: npx tsx src/scripts/checkHardening2Narrative.ts
// Hardening batch 2, offline: the narrative stage pays for a second call only when the first came back with text to repair (o),
// reports text that still fails the validator (p), and shows a template slot it could not place (r).

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

function fake(replies: Array<string | Error>): { transport: Transport; calls: TransportRequest[] } {
  const calls: TransportRequest[] = []
  const transport: Transport = async req => {
    calls.push({ ...req, messages: [...req.messages] })
    const r = replies[Math.min(calls.length - 1, replies.length - 1)]
    if (r instanceof Error) throw r
    return { text: r, inputTokens: 10, outputTokens: 10 }
  }
  return { transport, calls }
}
const live = (transport: Transport, extra: Record<string, unknown> = {}) => ({ json: { mode: 'live' as const, transport }, ...extra })

async function transportErrors(): Promise<void> {
  out('\n== o: a failed call is not paid for twice')
  const g = loadGolden()
  process.env.REPORT_VOCAB_GATE = 'off'
  const fb = fallbackNarrative(g.body)
  for (const [name, err] of [['a generic error', new Error('boom')], ['a 400 from the API', new PitchApiError('report-narrative', 400, 'invalid request')], ['a cut-off reply', new PitchApiError('report-narrative', 200, 'output cut off at max_tokens')], ['a timeout', Object.assign(new Error('timed out'), { name: 'TimeoutError' })]] as const) {
    const f = fake([err])
    const r = await writeNarrative(g.body, live(f.transport))
    check(f.calls.length === 1 && JSON.stringify(r.narrative) === JSON.stringify(fb), `${name}: one call, then the template (${f.calls.length} calls)`)
    check(r.narrativeTrail.some(t => t.kind === 'fallback' && t.slot === '*'), `${name}: the trail says every slot is template text`)
  }
  const junk = fake(['not json at all', 'still not json'])
  const r = await writeNarrative(g.body, live(junk.transport))
  check(validateNarrative(g.body, r.narrative).length === 0, 'unparseable replies still end in valid template text')
  const bad = JSON.stringify(withSlot(fb, 'cover.headline', '1,420 reviews. Three clinics.'))
  const repair = fake([bad, JSON.stringify(fb)])
  const r2 = await writeNarrative(g.body, live(repair.transport))
  check(repair.calls.length === 2 && r2.unresolved.length === 0, 'a reply with validator issues is still repaired once')
}

async function unresolved(): Promise<void> {
  out('\n== p: text that still fails is reported')
  const g = loadGolden()
  process.env.REPORT_VOCAB_GATE = 'off'
  const fb = fallbackNarrative(g.body)
  const clean = await writeNarrative(g.body, live(fake([JSON.stringify(fb)]).transport))
  check(Array.isArray(clean.unresolved) && clean.unresolved.length === 0, 'an accepted narrative has nothing unresolved')
  const badTemplate = (r: typeof g.body) => withSlot(fallbackNarrative(r), 'cover.headline', '1,420 reviews. Three clinics.')
  const bad = JSON.stringify(withSlot(fb, 'cover.headline', '1,421 reviews. Three clinics.'))
  const r = await writeNarrative(g.body, live(fake([bad]).transport, { template: badTemplate }))
  check(r.unresolved.some(i => i.slot === 'cover.headline'), `template text that still fails is listed (${r.unresolved.map(i => i.slot).join(',') || 'nothing'})`)
  check(r.narrative.cover.headline === '1,420 reviews. Three clinics.', 'the narrative is still returned, nothing crashes')
}

function slots(): void {
  out('\n== r: a slot that cannot be placed is visible')
  const target: Record<string, unknown> = { a: { b: 1 } }
  const trail: string[] = []
  setSlot(target, 'x.y.z', 'v', msg => trail.push(msg))
  check(trail.length === 1 && /x\.y\.z/.test(trail[0] ?? ''), 'setSlot reports a path whose parent is missing')
  setSlot(target, 'a.c', 'ok', msg => trail.push(msg))
  check(trail.length === 1 && (target.a as Record<string, unknown>).c === 'ok', 'setSlot places a slot whose parent exists, silently')
}

async function main(): Promise<void> {
  await transportErrors()
  await unresolved()
  slots()
  out(fails.length ? `\nFAIL ${fails.length}: ${fails.join('; ')}` : '\nPASS all checks')
  process.exit(fails.length ? 1 : 0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack : String(e)}\n`); process.exit(1) })
