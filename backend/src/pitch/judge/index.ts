import { json } from '../../ai/pitchJson'
import type { JsonOptions } from '../../ai/pitchJson'
import type { ImageInput } from '../../ai/pitchTransport'
import type { Renderer } from '../qa/renderTypes'
import { judgeSystem, judgeUser } from './prompt'
import { CHECKLIST, GATE_CHECKS, JudgeReply } from './schema'
import type { JudgeResult } from './schema'

// Step F: one vision judge. The new page and the client's homepage are compared in both A/B orders (position bias
// is real), the checklist is answered once, and code turns the answers into a verdict. A page "beats" the original
// only when it wins the pairwise comparison and passes at least 90% of the checklist.

export const PASS_SHARE = 0.9
export interface JudgeMeta { business: string; trade: string }
type Winner = 'ours' | 'theirs' | 'tie'

const asImage = (s: { mediaType: 'image/png'; base64: string }): ImageInput => ({ mediaType: s.mediaType, base64: s.base64 })

export function combine(a: Winner, b: Winner): Winner {
  if (a === b) return a
  if (a === 'tie') return b
  if (b === 'tie') return a
  return 'tie'
}

const ofReply = (r: JudgeReply, newIs: 'A' | 'B'): Winner => (r.pairwise.winner === 'tie' ? 'tie' : r.pairwise.winner === newIs ? 'ours' : 'theirs')

export function verdict(first: JudgeReply, second: JudgeReply): JudgeResult {
  const byId = new Map(first.items.map(i => [i.id, i]))
  const all = CHECKLIST.map(c => ({ id: c.id, creative: c.group === 'creative', pass: byId.get(c.id)?.pass === true, why: byId.get(c.id)?.why ?? 'not answered' }))
  const rows = all.filter(r => !r.creative)
  const flair = all.filter(r => r.creative)
  const passed = rows.filter(r => r.pass).length
  const gateRows = GATE_CHECKS.filter(g => byId.has(g.id)).map(g => ({ id: g.id, pass: byId.get(g.id)?.pass === true, why: byId.get(g.id)?.why ?? 'not answered' }))
  const pairwise = [
    { order: 'ours-first' as const, winner: ofReply(first, 'A'), reasons: first.pairwise.reasons },
    { order: 'theirs-first' as const, winner: ofReply(second, 'B'), reasons: second.pairwise.reasons },
  ]
  const winner = combine(pairwise[0].winner, pairwise[1].winner)
  const fixes = [...first.fixes, ...second.fixes.filter(f => !first.fixes.some(g => g.region === f.region))].slice(0, 8)
  return { passed, total: rows.length, failed: rows.filter(r => !r.pass).map(({ id, why }) => ({ id, why })), creative: { passed: flair.filter(r => r.pass).length, total: flair.length, failed: flair.filter(r => !r.pass).map(({ id, why }) => ({ id, why })) }, ...(gateRows.length ? { gate: { passed: gateRows.filter(r => r.pass).length, total: gateRows.length, failed: gateRows.filter(r => !r.pass).map(({ id, why }) => ({ id, why })) } } : {}), pairwise, winner, fixes, beats: winner === 'ours' && passed >= Math.ceil(rows.length * PASS_SHARE) }
}

// theirs: a screenshot of the client's homepage (PNG), first screen at 1440.
export async function judgePage(html: string, renderer: Renderer, theirs: Buffer, meta: JudgeMeta, opts: JsonOptions = {}, gate = false): Promise<JudgeResult> {
  if (!renderer.screenshot) throw new Error('the renderer has no screenshot method')
  const shot = async (width: number, height: number): Promise<ImageInput> => asImage(await renderer.screenshot!(html, { width, height }))
  const ours = await shot(1440, 900)
  const full = asImage(await renderer.screenshot(html, { width: 1440, height: 900, fullPage: true }))
  const phone = await shot(390, 844)
  const phoneMid = asImage(await renderer.screenshot(html, { width: 390, height: 844, scrollTo: 'mid' }))
  const phoneEnd = asImage(await renderer.screenshot(html, { width: 390, height: 844, scrollTo: 'end' }))
  const their: ImageInput = { mediaType: 'image/png', base64: theirs.toString('base64') }
  const extra = [full, phone, phoneMid, phoneEnd]
  const first = await json('judge', judgeSystem(gate), judgeUser('A', meta.business, meta.trade), JudgeReply, [ours, their, ...extra], opts)
  const second = await json('judge', judgeSystem(gate), judgeUser('B', meta.business, meta.trade), JudgeReply, [their, ours, ...extra], opts)
  return verdict(first, second)
}

export type { JudgeResult } from './schema'
