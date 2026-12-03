import type { CollectContext, ResolvedLocation, ToolSession } from '../report/collect/context'
import type { OpenSeoResult } from '../services/openseo'
import { collectAiCheck } from '../report/collect/aiCheck'

// Usage: npx tsx src/scripts/checkKitAi.ts
// Offline: the AI check asks two explore_prompt calls per question (the three US-searched assistants, then Gemini alone
// with no country), retries only the models that are missing, and keeps one call's answers when the other fails.

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

interface Call { prompt: string; args: Record<string, unknown> }
type Reply = (call: Call, index: number) => OpenSeoResult

const ALL = ['chat_gpt', 'perplexity', 'claude', 'gemini']
const answered = (models: unknown): OpenSeoResult => ({
  text: '',
  structured: { results: (models as string[]).map(m => ({ status: 'success', model: m, text: `Glow MedSpa is a good choice (${m}).`, citations: [] })) },
})

function fake(reply: Reply = (c) => answered(c.args.models)): { session: ToolSession; calls: Call[] } {
  const calls: Call[] = []
  const session: ToolSession = {
    async callStructured(name, args) {
      if (name !== 'explore_prompt') throw new Error(`unexpected tool ${name}`)
      const call: Call = { prompt: String(args.prompt), args }
      calls.push(call)
      return reply(call, calls.length)
    },
  }
  return { session, calls }
}

const loc = (id: string, city: string, cid: string, profileTitle: string): ResolvedLocation => ({
  id, label: city, city, region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 0, longitude: 0, cid, profileTitle, serpLocationName: `${city},Texas,United States`,
})
const makeCtx = (session: ToolSession): CollectContext => ({
  company: { name: 'Glow MedSpa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com' },
  locations: [loc('houston', 'Houston', '1', 'Glow Medspa Houston'), loc('mckinney', 'McKinney', '2', 'Glow Medspa McKinney')],
  treatments: [{ key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true }],
  session, now: () => '2026-11-16T00:00:00.000Z',
})

const asksOf = (calls: Call[], prompt: string): Call[] => calls.filter(c => c.prompt === prompt)

async function twoCallsPerQuestion(): Promise<void> {
  out('\n== two calls per question, with the country on the first only')
  const f = fake()
  const sec = await collectAiCheck(makeCtx(f.session))
  check(f.calls.length === 4, `two questions make four calls (${f.calls.length})`)
  check(sec.status === 'ok' && sec.assistants.length === 4, 'all four assistants are kept when both calls answer')
  const prompts = [...new Set(f.calls.map(c => c.prompt))]
  check(prompts.length === 2, `two distinct questions were asked (${prompts.length})`)
  for (const prompt of prompts) {
    const [first, second] = asksOf(f.calls, prompt)
    check(first?.args.models !== undefined && JSON.stringify(first.args.models) === JSON.stringify(['chat_gpt', 'perplexity', 'claude']),
      `call 1 for "${prompt}" asks chat_gpt, perplexity and claude (${JSON.stringify(first?.args.models)})`)
    check(first?.args.webSearchCountryCode === 'US', `call 1 for "${prompt}" carries country US`)
    check(second !== undefined && JSON.stringify(second.args.models) === JSON.stringify(['gemini']), `call 2 for "${prompt}" is gemini alone`)
    check(second !== undefined && !('webSearchCountryCode' in second.args), `call 2 for "${prompt}" has no country key`)
    check(first?.args.webSearch === true && second?.args.webSearch === true, `both calls keep web search on`)
    check(first?.args.highlightBrand === 'Glow MedSpa' && second?.args.highlightBrand === 'Glow MedSpa', `both calls highlight the business name`)
  }
  const asked = f.calls.flatMap(c => c.args.models as string[]).sort()
  check(JSON.stringify([...new Set(asked)].sort()) === JSON.stringify([...ALL].sort()), 'the calls together ask for the same four assistants as before')
}

async function failedGeminiKeepsOthers(): Promise<void> {
  out('\n== a failed Gemini call does not lose the other three answers')
  const f = fake((c) => {
    if ((c.args.models as string[])[0] === 'gemini') throw new Error('gemini is down')
    return answered(c.args.models)
  })
  const sec = await collectAiCheck(makeCtx(f.session))
  const geminiCalls = f.calls.filter(c => JSON.stringify(c.args.models) === JSON.stringify(['gemini']))
  check(geminiCalls.length === 4, `gemini is retried once per question (${geminiCalls.length} gemini calls for 2 questions)`)
  check(sec.status === 'ok' && JSON.stringify(sec.assistants) === JSON.stringify(['ChatGPT', 'Perplexity', 'Claude']), `the three other assistants still make the check (${sec.status === 'ok' ? sec.assistants.join(', ') : sec.reason})`)
  check(sec.status === 'ok' && sec.dropped?.join() === 'Gemini', 'Gemini is reported as dropped')
  check(sec.status === 'ok' && sec.answers.length === 6, 'six answers, three assistants by two questions')
}

async function retryOnlyMissing(): Promise<void> {
  out('\n== the retry asks only for the model that came back empty')
  const f = fake((c, index) => {
    if (index === 1) return { text: '', structured: { results: [{ status: 'success', model: 'claude', text: '  ', citations: [] }, ...(answered(['chat_gpt', 'perplexity']).structured as { results: unknown[] }).results] } }
    return answered(c.args.models)
  })
  await collectAiCheck(makeCtx(f.session))
  const retry = f.calls[1]
  check(JSON.stringify(retry?.args.models) === JSON.stringify(['claude']), `the retry asks only claude (asked ${JSON.stringify(retry?.args.models)})`)
  check(retry?.args.webSearchCountryCode === 'US', 'the retry keeps the US country')
  check(f.calls.length === 5, `one retry only, five calls for two questions (${f.calls.length})`)
}

async function shapeErrorNotRetried(): Promise<void> {
  out('\n== an unreadable reply is not asked again, and Gemini is still asked')
  const f = fake((c, index) => (index === 1 ? { text: '', structured: { nope: true } } : answered(c.args.models)))
  const sec = await collectAiCheck(makeCtx(f.session))
  const firstPrompt = f.calls[0]?.prompt
  const firstQuestion = f.calls.filter(c => c.prompt === firstPrompt)
  check(firstQuestion.length === 2, `an unreadable call 1 is not retried (${firstQuestion.length} calls for that question)`)
  check(JSON.stringify(firstQuestion[1]?.args.models) === JSON.stringify(['gemini']), 'Gemini is still asked after an unreadable call 1')
  check(sec.status === 'ok' && JSON.stringify(sec.assistants) === JSON.stringify(['Gemini']), 'Gemini alone is kept, because it is the only assistant that answered both questions')
}

async function main(): Promise<void> {
  await twoCallsPerQuestion()
  await failedGeminiKeepsOthers()
  await retryOnlyMissing()
  await shapeErrorNotRetried()
}

main().then(() => {
  out(fails.length ? `FAIL ${fails.length} problem(s)` : 'PASS two-call design, country placement, retry and failure isolation')
  process.exit(fails.length ? 1 : 0)
}).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
