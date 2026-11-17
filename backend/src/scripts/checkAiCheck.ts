import { readFileSync } from 'fs'
import { resolve } from 'path'
import { AiCheck } from '../report/types'
import type { ResolvedLocation, CollectContext, ToolSession } from '../report/collect/context'
import type { OpenSeoResult } from '../services/openseo'
import { collectAiCheck, judgeAnswer, parseExplore, plainText, wrongBusinessNamed } from '../report/collect/aiCheck'
import type { AiCheckSection } from '../report/collect/aiCheck'

// Usage: npx ts-node --transpile-only src/scripts/checkAiCheck.ts
// Replays the saved explore_prompt responses (no network) through collectAiCheck,
// validates the section against the contract, recounts the tallies as checks.ts
// does, and prints value differences against expected.json as info. Exit 1 on a
// shape or schema failure.

const GLOW = '../research/seo-report/golden/glow'
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const read = (p: string): unknown => JSON.parse(readFileSync(resolve(`${GLOW}/${p}`), 'utf8'))
const failures: string[] = []
const fail = (s: string): void => { failures.push(s); out(`FAIL  ${s}`) }
const info = (s: string): void => out(`info  ${s}`)

interface RawFile { reply: { result: { content: Array<{ text: string }>; structuredContent: unknown } } }
const asResult = (file: string): OpenSeoResult => {
  const r = (read(`raw/${file}.json`) as RawFile).reply.result
  return { text: r.content[0]?.text ?? '', structured: r.structuredContent }
}

// Houston's first call returns Gemini as an error; the retry returns Gemini alone, as in the saved files.
function replay(): { session: ToolSession; calls: Array<{ prompt: string; models: unknown }> } {
  const calls: Array<{ prompt: string; models: unknown }> = []
  let houston = 0
  const session: ToolSession = {
    async callStructured(name, args) {
      calls.push({ prompt: String(args.prompt), models: args.models })
      if (name !== 'explore_prompt') throw new Error(`unexpected tool ${name}`)
      if (String(args.prompt).includes('Houston')) return asResult(houston++ === 0 ? 'ai_prompt_houston' : 'ai_prompt_houston_gemini')
      return asResult('ai_prompt_mckinney')
    },
  }
  return { session, calls }
}

const TITLES = ['Glow Medspa Houston', 'Glow Medspa - Colleyville', 'Glow Medspa McKinney']
const loc = (id: string, city: string, i: number): ResolvedLocation => ({
  id, label: city, city, region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 0, longitude: 0, cid: String(i), profileTitle: TITLES[i], serpLocationName: `${city},Texas,United States`,
})

function makeCtx(session: ToolSession): CollectContext {
  return {
    company: { name: 'Glow MedSpa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com' },
    locations: [loc('houston', 'Houston', 0), loc('colleyville', 'Colleyville', 1), loc('mckinney', 'McKinney', 2)],
    treatments: [
      { key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true },
      { key: 'laser-hair-removal', keyword: 'laser hair removal', perDoor: true, perCity: true },
    ],
    session,
    now: () => '2026-11-16T00:00:00.000Z',
  }
}

// Names the rankings collectors would have seen: door SERP rows plus the Spec's map-pack winners.
function knownNames(): string[] {
  const titles = ['door_serp_houston_med_spa_v2', 'door_serp_mckinney_lhr', 'door_serp_colleyville_lhr'].flatMap(f => {
    const rows = ((read(`raw/${f}.json`) as RawFile).reply.result.structuredContent as { results?: Array<{ title?: string }> }).results ?? []
    return rows.map(r => r.title ?? '')
  })
  const exp = read('expected.json') as { standing: { citySearches: Array<{ mapWinners: Array<{ name: string }> }> } }
  const winners = exp.standing.citySearches.flatMap(c => c.mapWinners.map(w => w.name))
  return [...new Set([...titles, ...winners].filter(n => n.length > 2))]
}

type Exp = { assistants: string[]; questions: Array<{ id: string; text: string }>; answers: Array<Record<string, unknown>>; tallies: unknown }
const show = (v: unknown): string => JSON.stringify(v)

function compare(section: Extract<AiCheckSection, { status: 'ok' }>, exp: Exp): void {
  if (show(section.assistants) !== show(exp.assistants)) fail(`assistants ${show(section.assistants)} vs expected ${show(exp.assistants)}`)
  if (show(section.questions.map(q => q.id)) !== show(exp.questions.map(q => q.id))) fail('question ids differ from expected')
  section.questions.forEach((q, i) => { if (q.text !== exp.questions[i]?.text) info(`question ${q.id}: "${q.text}" (expected "${exp.questions[i]?.text}")`) })
  if (section.answers.length !== exp.answers.length) fail(`answer count ${section.answers.length}, expected ${exp.answers.length}`)
  section.answers.forEach((a, i) => {
    const e = exp.answers[i]
    if (!e || e.questionId !== a.questionId || e.assistant !== a.assistant) return fail(`answer ${i} is ${a.questionId}/${a.assistant}, expected ${String(e?.questionId)}/${String(e?.assistant)}`)
    const mine = { named: a.named, position: a.position, picked: a.pickedInstead, lookalike: a.lookalikeNamed, cited: a.citedSource?.kind ?? null }
    const want = { named: e.named, position: e.position, picked: e.pickedInstead, lookalike: e.lookalikeNamed, cited: (e.citedSource as { kind: string } | null)?.kind ?? null }
    if (show(mine) !== show(want)) info(`${a.questionId} ${a.assistant}: ${show(mine)} (Spec ${show(want)})`)
  })
}

function recount(section: Extract<AiCheckSection, { status: 'ok' }>): void {
  const { answers, assistants, questions, tallies } = section
  if (answers.length !== assistants.length * questions.length) fail('answers != assistants x questions')
  if (tallies.asked !== answers.length) fail('tallies.asked')
  if (tallies.named !== answers.filter(a => a.named).length) fail('tallies.named')
  tallies.perQuestion.forEach(q => {
    const rows = answers.filter(a => a.questionId === q.questionId)
    if (q.asked !== rows.length || q.named !== rows.filter(a => a.named).length) fail(`tallies.perQuestion ${q.questionId}`)
  })
}

function checkQuotes(section: Extract<AiCheckSection, { status: 'ok' }>): void {
  const texts = new Map<string, string>()
  for (const [file, id] of [['ai_prompt_houston', 'q-houston'], ['ai_prompt_houston_gemini', 'q-houston'], ['ai_prompt_mckinney', 'q-mckinney']] as const) {
    for (const r of parseExplore(asResult(file))) if (r.status === 'success') texts.set(`${id}/${r.model}`, plainText(r.text).replace(/\s+/g, ' '))
  }
  const labels: Record<string, string> = { ChatGPT: 'chat_gpt', Perplexity: 'perplexity', Gemini: 'gemini', Claude: 'claude' }
  for (const a of section.answers) {
    const plain = texts.get(`${a.questionId}/${labels[a.assistant]}`)
    if (a.quote === null) continue
    if (a.quote.length > 160) fail(`${a.questionId} ${a.assistant}: quote is ${a.quote.length} characters`)
    if (!plain?.includes(a.quote)) fail(`${a.questionId} ${a.assistant}: quote is not a substring of the answer text`)
  }
  info(`quotes present on ${section.answers.filter(a => a.quote).length} of ${section.answers.length} answers, all checked as substrings`)
}

function unitChecks(): void {
  const base = { clientNames: ['Glow MedSpa', ...TITLES], ownDomain: 'glowmedspa.com', knownNames: [] as string[] }
  const v = (text: string) => judgeAnswer({ ...base, text })
  if (!v('Try Glow Med Spa on Main Street.').named) fail('"Glow Med Spa" must count as named')
  if (!v('See glowmedspa.com for prices.').named) fail('the own domain must count as named')
  const other = v('1. **Glow Medical Aesthetics** is a physician-owned practice.\n2. **PurA** is great.')
  if (other.named || !other.lookalikeNamed || other.pickedInstead[0] !== 'Glow Medical Aesthetics') fail('Glow Medical Aesthetics must be a lookalike, not the client')
  const ranked = v('1. **Dream** - nice\n2. **Glow MedSpa** - good\n3. **PurA** - fine')
  if (ranked.position !== 2) fail(`ranked list position is ${String(ranked.position)}, expected 2`)
  if (v('Glow MedSpa is a good choice.').position !== null) fail('a single-sentence answer must have no list position')
  if (wrongBusinessNamed([], ['x']).length !== 0) fail('wrongBusinessNamed on no answers must be empty')
}

// Bug 2: a bare first name is a mention of the client, never a lookalike business (Juan & Only Plumber run).
function juanChecks(): void {
  const base = { clientNames: ['Juan & Only Plumber'], ownDomain: 'juanandonlyplumber.com', knownNames: [] as string[] }
  const v = (text: string, knownNames: string[] = []) => judgeAnswer({ ...base, knownNames, text })
  const claude = v('- **Juan & Only Plumber** and **Rooterman Plumbing** also show strong ratings on Yelp.')
  if (!claude.named || claude.lookalikeNamed || claude.pickedInstead.length) fail('Juan & Only Plumber in bold with an ampersand must be named, with no lookalike')
  const bare = v(['1. **Radiant Plumbing** is great.', '2. **Juan** is a plumber who works in Austin.', '3. **Abacus Plumbing** is fine.'].join('\n'))
  if (bare.lookalikeNamed || bare.pickedInstead.some(n => n === 'Juan')) fail('a bold bare first name "Juan" must not be a lookalike')
  if (v(['1. **Juan** is a plumber.', '2. **Radiant Plumbing** is great.'].join('\n'), ['Juan']).lookalikeNamed) fail('a bare first word must not be a lookalike even when it is a known name')
  const two = v(['1. **Juan Rodriguez Plumbing** is a local company.', '2. **Radiant Plumbing** is great.'].join('\n'))
  if (!two.lookalikeNamed || two.pickedInstead[0] !== 'Juan Rodriguez Plumbing') fail('a business name that starts with the first word is still a lookalike')
  if (wrongBusinessNamed([{ ...two, questionId: 'q', assistant: 'Claude', quote: null, position: null, citedSource: null, source: { tool: 'explore_prompt', query: 'q', at: '2026-11-16T00:00:00.000Z' } }], [], base.clientNames).length !== 1) fail('wrongBusinessNamed keeps the multi-word lookalike')
  out('ok    Juan & Only Plumber: bare first name is not a lookalike; multi-word lookalike still found')
}

async function main(): Promise<void> {
  const { session, calls } = replay()
  const names = knownNames()
  const section = await collectAiCheck(makeCtx(session), { knownNames: names })
  info(`${calls.length} explore_prompt calls replayed (expected 3: one per question plus a Gemini retry for Houston)`)
  if (calls.length !== 3) fail(`call count ${calls.length}`)
  if (section.status !== 'ok') { fail(`section unavailable: ${section.reason}`); return }
  const parsed = AiCheck.safeParse(section)
  if (!parsed.success) parsed.error.issues.forEach(i => fail(`schema ${i.path.join('.')}: ${i.message}`))
  recount(section)
  compare(section, (read('expected.json') as { aiCheck: Exp }).aiCheck)
  checkQuotes(section)
  section.answers.forEach(a => info(`${a.questionId} ${a.assistant}: named=${a.named} pos=${String(a.position)} picked=${show(a.pickedInstead)} lookalike=${a.lookalikeNamed} cited=${show(a.citedSource)} quote=${show(a.quote)}`))
  const wrong = wrongBusinessNamed(section.answers, names, ['Glow MedSpa', ...TITLES])
  info(`wrongBusinessNamed: ${show(wrong)}`)
  if (!wrong.some(w => w.name === 'Glow Medical Aesthetics' && w.lookalike && w.assistants.includes('Claude') && w.assistants.includes('Gemini'))) fail('wrongBusinessNamed missed Glow Medical Aesthetics from Claude and Gemini')
  unitChecks()
  juanChecks()
  const down = await collectAiCheck(makeCtx({ callStructured: () => Promise.reject(new Error('boom')) }))
  if (down.status !== 'unavailable') fail('a failing tool must give an unavailable section')
}

main().then(() => {
  out(failures.length ? `FAIL ${failures.length} problem(s)` : 'PASS shape, schema and recount match; value differences above are info')
  process.exit(failures.length ? 1 : 0)
}).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
