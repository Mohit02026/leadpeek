import type { CollectContext, ResolvedLocation, ToolSession } from '../report/collect/context'
import { collectAiCheck, judgeAnswer, parseExplore } from '../report/collect/aiCheck'

// Usage: npx tsx src/scripts/checkHardening2Ai.ts
// Hardening batch 2, offline: the AI check keeps the answers it can read and pays only for the models that are missing (d),
// matches the client by its real names (h, i) and names the assistant that was left out (j).

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

const loc: ResolvedLocation = {
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 0, longitude: 0, cid: '1', profileTitle: 'Glow Medspa Houston', serpLocationName: 'Houston,Texas,United States',
}
const makeCtx = (session: ToolSession): CollectContext => ({
  company: { name: 'Glow MedSpa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com' },
  locations: [loc],
  treatments: [{ key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true }],
  session, now: () => '2026-11-16T00:00:00.000Z',
})

const ok = (model: string, text = `For this search, try Glow MedSpa in Houston. (${model})`): Record<string, unknown> => ({ status: 'success', model, text, citations: [] })

interface Fake { session: ToolSession; calls: string[][] }
function fake(reply: (call: number, models: string[]) => unknown): Fake {
  const calls: string[][] = []
  const session: ToolSession = {
    async callStructured(_name, args) {
      const models = args.models as string[]
      calls.push(models)
      const r = reply(calls.length, models)
      if (r instanceof Error) throw r
      return { text: '', structured: r }
    },
  }
  return { session, calls }
}
const all = (models: string[]): unknown => ({ results: models.map(m => ok(m)) })

async function partialParse(): Promise<void> {
  out('\n== d: one unreadable answer does not cost the others')
  const rows = parseExplore({ text: '', structured: { results: [ok('chat_gpt'), { status: 'success', model: 'gemini', text: null }, { status: 'success', model: 'claude', text: 'x', citations: [{ title: 'no url' }] }] } })
  check(rows.length === 2 && rows.every(r => r.status === 'success' && r.text), 'parseExplore drops only the null-text item and keeps the one with a broken citation')
  let threw = false
  try { parseExplore({ text: '', structured: { nope: 1 } }) } catch { threw = true }
  check(threw, 'parseExplore still throws when there is no results list at all')

  const badOne = fake((n, models) => (n === 1 ? { results: models.map(m => (m === 'gemini' ? { status: 'success', model: m, text: null } : ok(m))) } : all(models)))
  const sec = await collectAiCheck(makeCtx(badOne.session))
  check(sec.status === 'ok' && sec.assistants.length === 4, 'one null-text answer is retried and the check ends with all four assistants')
  check(badOne.calls[1]?.length === 1 && badOne.calls[1]?.[0] === 'gemini', `the retry asks only the missing model (asked ${JSON.stringify(badOne.calls[1])})`)

  const noUrl = fake((_n, models) => ({ results: models.map(m => ({ ...ok(m), citations: [{ title: 'a page with no url' }] })) }))
  const sec2 = await collectAiCheck(makeCtx(noUrl.session))
  check(sec2.status === 'ok' && noUrl.calls.length === 4, `a citation with no url costs no second call (${noUrl.calls.length} calls for 2 questions, 2 calls each)`)

  const unreadable = fake(() => ({ weird: true }))
  const sec3 = await collectAiCheck(makeCtx(unreadable.session))
  check(sec3.status === 'unavailable' && unreadable.calls.length === 4, `an answer in an unreadable shape is not asked for again (${unreadable.calls.length} calls for 2 questions, one call for the three and one for Gemini)`)

  let n = 0
  const flaky = fake((_c, models) => (++n === 1 ? new Error('provider 502') : all(models)))
  const sec4 = await collectAiCheck(makeCtx(flaky.session))
  check(sec4.status === 'ok' && flaky.calls.length === 5 && flaky.calls[1]?.length === 3, `a transport failure is still retried once (${flaky.calls.length} calls for 2 questions)`)
}

async function dropped(): Promise<void> {
  out('\n== j: the assistant that was left out is named')
  const noClaude = fake((_n, models) => ({ results: models.filter(m => m !== 'claude').map(m => ok(m)) }))
  const sec = await collectAiCheck(makeCtx(noClaude.session))
  check(sec.status === 'ok' && JSON.stringify(sec.dropped) === '["Claude"]', `the section lists Claude as dropped (${sec.status === 'ok' ? JSON.stringify(sec.dropped) : sec.status})`)
  check(noClaude.calls.length === 6 && noClaude.calls[1]?.join() === 'claude', 'the missing model is asked once more per question, alone, and no more')
}

function aliases(): void {
  out('\n== h, i: who counts as the client')
  const base = { clientNames: ['Glow MedSpa'], ownDomain: 'glow.com', knownNames: ['Glow Medical Aesthetics'] }
  const v = judgeAnswer({ ...base, text: 'The best choice is **Glow Medical Aesthetics** in Houston, which has great reviews.' })
  check(!v.named, 'h: a short domain stem ("glow") does not make a rival called "Glow Medical Aesthetics" the client')
  check(v.pickedInstead.includes('Glow Medical Aesthetics'), 'h: the rival stays in pickedInstead')
  const longStem = judgeAnswer({ clientNames: ['Smith & Sons'], ownDomain: 'smithplumbing.com', knownNames: [], text: 'Call Smith Plumbing for leaks.' })
  check(longStem.named, 'h: a long domain stem that is a whole name still counts')
  const suffix = judgeAnswer({ clientNames: ['Smith Plumbing, LLC'], ownDomain: 'example.com', knownNames: [], text: 'I recommend Smith Plumbing for a burst pipe.' })
  check(suffix.named, 'i: "Smith Plumbing, LLC" is matched by "Smith Plumbing" in the answer')
  const the = judgeAnswer({ clientNames: ['The Glow Spa Inc.'], ownDomain: 'example.com', knownNames: [], text: 'Visit Glow Spa today.' })
  check(the.named, 'i: a leading "The" and a trailing "Inc." are not needed to match')
  const other = judgeAnswer({ clientNames: ['Smith Plumbing, LLC'], ownDomain: 'example.com', knownNames: [], text: 'I recommend Jones Plumbing for a burst pipe.' })
  check(!other.named, 'i: a different business is still not the client')
}

async function main(): Promise<void> {
  await partialParse()
  await dropped()
  aliases()
  out(fails.length ? `\nFAIL ${fails.length}: ${fails.join('; ')}` : '\nPASS all checks')
  process.exit(fails.length ? 1 : 0)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack : String(e)}\n`); process.exit(1) })
