import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { CollectContext } from '../report/collect/context'
import { otherNames } from '../report/run/collect'
import type { Env } from '../report/run/collect'
import { aiAnswerTexts } from '../report/run/recorded'
import type { RunSession } from '../report/run/session'
import { isOk } from '../report/types'
import type { ReportData } from '../report/types'
import { glowContext } from './checkBacklinks'
import { makeStub } from './checkLocations'

// Usage: npx tsx src/scripts/checkHardening9Assistants.ts
// An assistant the AI check left out (it did not answer every question) must not feed the other-names section: a lookalike
// business only that assistant named is not attributed to it, and a name two assistants gave is attributed to the kept one only.

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }
const RAW = resolve(process.cwd(), '../research/seo-report/golden/glow/raw')
const structured = (f: string): unknown => (JSON.parse(readFileSync(join(RAW, `${f}.json`), 'utf8')) as { reply: { result: { structuredContent: unknown } } }).reply.result.structuredContent
const NOW = '2026-11-16T00:00:00.000Z'
const ASK = 'What is the best med spa in Houston, Texas?'
const QUESTIONS = [{ id: 'q-houston', locationId: 'houston', text: ASK }]

interface Reply { model: string; status: string; text: string }
const answer = (model: string, text: string): Reply => ({ model, status: 'success', text })

// A session that holds the saved responses only: the door search and one explore_prompt answer set.
function session(ctx: CollectContext, replies: Reply[]): RunSession {
  const houston = ctx.locations.find(l => l.id === 'houston')
  const door = { args: { keyword: 'med spa', near: { latitude: houston?.latitude, longitude: houston?.longitude } }, result: { text: '', structured: structured('door_serp_houston_med_spa_v2') } }
  const asked = { args: { prompt: ASK }, result: { text: '', structured: { prompt: ASK, results: replies } } }
  return {
    responses: (tool: string) => (tool === 'get_local_serp_results' ? [door] : tool === 'explore_prompt' ? [asked] : []),
    callStructured: async () => { throw new Error('no network in this check') },
    now: () => NOW,
  } as unknown as RunSession
}

const LOOKALIKE = '**Glow Medical Aesthetics** in Houston is a popular choice for skin treatments.'
const REPLIES = [answer('chat_gpt', 'For a med spa in Houston, start with **True Skin Aesthetics**.'), answer('gemini', LOOKALIKE), answer('claude', 'There is no single best option in Houston.')]
const EVERY = ['ChatGPT', 'Perplexity', 'Gemini', 'Claude']

const aiCheck = (assistants: string[], questions = QUESTIONS): ReportData['aiCheck'] =>
  ({ status: 'ok', assistants, dropped: EVERY.filter(a => !assistants.includes(a)), questions }) as unknown as ReportData['aiCheck']

async function stageChecks(ctx: CollectContext): Promise<void> {
  const env = (sess: RunSession): Env => ({ config: { company: { name: ctx.company.name, url: ctx.company.url } }, located: { resolved: ctx.locations }, plan: { treatments: ctx.treatments }, session: sess, o: {} }) as unknown as Env
  const standing = { status: 'unavailable', reason: 'not used here' } as ReportData['standing']
  const noBacklinks = { status: 'unavailable', reason: 'no backlinks here' } as never
  const named = (sec: ReportData['otherNames']): string[] => (isOk(sec) ? sec.items.filter(i => /medical aesthetics/i.test(i.name)).flatMap(i => i.aiNamedBy) : ['unavailable'])
  const s = session(ctx, REPLIES)
  const dropped = await otherNames(env(s), standing, aiCheck(['ChatGPT', 'Perplexity', 'Claude']), noBacklinks)
  check(isOk(dropped), 'the other-names section is built')
  check(named(dropped).length === 0, `a lookalike only the dropped Gemini named is not attributed to it or to anyone (${JSON.stringify(named(dropped))})`)
  const everyone = await otherNames(env(s), standing, aiCheck(EVERY), noBacklinks)
  check(named(everyone).join() === 'Gemini', `with Gemini kept the same name is attributed to Gemini (${JSON.stringify(named(everyone))})`)
  const both = session(ctx, [answer('chat_gpt', LOOKALIKE), answer('gemini', LOOKALIKE), answer('claude', 'No single best option.')])
  const shared = await otherNames(env(both), standing, aiCheck(['ChatGPT', 'Perplexity', 'Claude']), noBacklinks)
  check(named(shared).join() === 'ChatGPT', `a name two assistants gave is attributed to the kept one only (${JSON.stringify(named(shared))})`)
  const noAi = await otherNames(env(s), standing, { status: 'unavailable', reason: 'no answers' } as ReportData['aiCheck'], noBacklinks)
  check(named(noAi).length === 0, 'with the AI check unavailable no answer feeds the section')
}

async function main(): Promise<void> {
  const ctx = await glowContext(makeStub().session)
  const s = session(ctx, REPLIES)
  const all = aiAnswerTexts(s, QUESTIONS, EVERY)
  check(all.length === 3 && all.some(a => a.assistant === 'Gemini'), `all kept: every assistant's answer is read (${all.map(a => a.assistant).join(', ')})`)
  const kept = aiAnswerTexts(s, QUESTIONS, ['ChatGPT', 'Perplexity', 'Claude'])
  check(kept.length === 2 && !kept.some(a => a.assistant === 'Gemini'), `Gemini left out: its answer is not read (${kept.map(a => a.assistant).join(', ')})`)
  await stageChecks(ctx)
  process.stdout.write(fails.length ? `\nFAIL ${fails.length} checks:\n${fails.map(f => `  - ${f}`).join('\n')}\n` : '\nPASS all checks\n')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { process.stdout.write(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
