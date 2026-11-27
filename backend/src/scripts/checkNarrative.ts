import fs from 'node:fs'
import path from 'node:path'
import { HandoffPending, STAGE_MODELS, json, modelFor, requestBody, resetUsage, structuredOutput, usage } from '../ai/provider'
import type { Transport, TransportRequest } from '../ai/pitchTransport'
import { toApiSchema } from '../ai/pitchJsonSchema'
import { crossChecks } from '../report/checks'
import { Narrative } from '../report/types'
import type { ReportBody } from '../report/narrative/corpus'
import { fallbackNarrative } from '../report/narrative/fallback'
import { NARRATIVE_SYSTEM, narrativeUser } from '../report/narrative/prompt'
import { STAGE, writeNarrative } from '../report/narrative/stage'
import type { NarrativeResult } from '../report/narrative/stage'
import { validateNarrative } from '../report/narrative/validate'
import { ALL_VOCAB, COMPILED, FAMILIES } from '../report/narrative/vocab'
import { CACHE_DIR, HANDOFF_DIR, allUnavailable, cleanRun, clone, loadGolden, slotValue, withSlot } from './checkNarrativeKit'
import type { Golden } from './checkNarrativeKit'

// Usage: npx ts-node --transpile-only src/scripts/checkNarrative.ts
// Card R2.1, offline. (a) the validator on the Spec's own narrative, (b) planted
// bad text, (c) the template fallback, (d) the stage in PITCH_AI_MODE=handoff
// (writes research/seo-report/golden/glow/narrative-handoff/<id>.request.json, then
// reads the hand-written <id>.response.json and fills narrative-cache), (e) the
// repair round and the per-slot fallback with a fake transport. No network.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const results: Array<{ name: string; ok: boolean; note: string }> = []
const record = (name: string, ok: boolean, note = ''): void => { results.push({ name, ok, note }); out(`${ok ? 'ok  ' : 'FAIL'}  ${name}${note ? `  (${note})` : ''}`) }
const show = (issues: Array<{ slot: string; reason: string }>): string => issues.map(i => `${i.slot}: ${i.reason}`).join(' | ')

// The Spec text the validator flags, and why each flag is right. Decided per issue (see log.md).
const KNOWN_SPEC_FLAGS: Array<{ slot: string; name: string; why: string }> = [
  { slot: 'backlinks.whatsNext', name: 'River Oaks', why: 'neighbourhood from the author, not in the data' },
  { slot: 'backlinks.whatsNext', name: 'Galleria-area', why: 'neighbourhood from the author, not in the data' },
  { slot: 'aiCheck.focusSummary', name: 'River Oaks', why: 'in the AI answer the author read, but the stored quote stops at "a physician-owned practice"' },
  { slot: 'measurements.needsFromYou', name: 'WordPress', why: 'the data does not say which CMS the site runs on' },
]

function specChecks(g: Golden): void {
  const issues = validateNarrative(g.body, g.narrative)
  const unknown = issues.filter(i => !KNOWN_SPEC_FLAGS.some(k => k.slot === i.slot && i.reason.includes(`"${k.name}"`)))
  const missing = KNOWN_SPEC_FLAGS.filter(k => !issues.some(i => i.slot === k.slot && i.reason.includes(`"${k.name}"`)))
  record('a: Spec narrative has no issue beyond the 4 decided ones', unknown.length === 0, unknown.length ? show(unknown) : `${issues.length} flagged, all decided`)
  record('a: the 4 decided flags are still raised (validator not loosened)', missing.length === 0)
  let n = g.narrative
  n = withSlot(n, 'backlinks.whatsNext', slotValue(n, 'backlinks.whatsNext').replace('River Oaks and Galleria-area business groups', 'Houston business groups'))
  n = withSlot(n, 'aiCheck.focusSummary', slotValue(n, 'aiCheck.focusSummary').replace(' in River Oaks', ''))
  n = withSlot(n, 'measurements.needsFromYou', slotValue(n, 'measurements.needsFromYou').replace('a WordPress login', 'a login for your website'))
  const left = validateNarrative(g.body, n)
  record('a: Spec narrative with those 3 phrases made data-only has 0 issues', left.length === 0, show(left))
  record('a: Spec narrative passes checks.ts narrative key rules', crossChecks({ ...g.body, narrative: g.narrative }).filter(m => m.startsWith('narrative.')).length === 0)
}

interface Plant { name: string; slot: string; text: string; expect: string }

const PLANTS: Plant[] = [
  { name: 'invented number', slot: 'cover.headline', text: '1,420 reviews. Three clinics.', expect: 'number "1,420"' },
  { name: 'invented percentage', slot: 'summary.cityText', text: 'Houston is 91% of the monthly searches we could measure.', expect: 'number "91%"' },
  { name: 'invented business', slot: 'summary.working', text: '1,240 Google reviews. Radiance Skin Studio ranks below you at every door.', expect: 'name "Radiance Skin Studio"' },
  { name: 'ownership claim without the hedge', slot: 'summary.fixBody', text: '“New Look Asthetics” sits at 19 Briar Hollow Ln. It is owned by your former landlord and it beats you for “laser hair removal”.', expect: 'without the hedge' },
  { name: 'ownership claim about the lookalike domain', slot: 'backlinks.lookalikeText', text: 'newlookhouston.com belongs to a competitor and has linked to you since 2019.', expect: 'without the hedge' },
  { name: 'guarantee', slot: 'plan.protect', text: 'We guarantee the plan will rank you #1 in Houston.', expect: 'banned wording' },
  { name: 'over-length', slot: 'cover.headline', text: '1,240 reviews. Three clinics. And a long tail of extra words that run past the limit.', expect: 'over length' },
  { name: 'not-just contrast', slot: 'standing.headline', text: 'Not just strong at the door, missing from Houston.', expect: 'contrast' },
  { name: 'best as a claim', slot: 'profiles.headline', text: 'The best med spa clinics earn 1,240 reviews.', expect: '"best"' },
  { name: 'phone not in the data', slot: 'summary.fixBody', text: 'Call (713) 555-0199 to see the other profile.', expect: 'phone number (713) 555-0199' },
  { name: 'path not in the data', slot: 'plan.steps[1].detail', text: 'Fix /spa-menu/ and pull the test pages.', expect: 'path /spa-menu/' },
  { name: 'quote not in the data', slot: 'aiCheck.focusSummary', text: 'Gemini called it “the top-rated clinic in town”.', expect: 'quoted text' },
  { name: 'position not in the data', slot: 'aiCheck.verdicts[4].text', text: '#17, via a directory', expect: 'position "#17"' },
  { name: 'two numbers no field pairs', slot: 'profiles.intro', text: '2 of 569 reviews in Colleyville are one-star.', expect: 'no field pairs' },
  { name: 'domain not in the data', slot: 'backlinks.whatYouHave', text: 'Directories such as bestmedspas.net already list you.', expect: 'domain bestmedspas.net' },
  { name: 'step names a business its findings do not cover', slot: 'plan.steps[2].detail', text: 'Merge the duplicates, then ask Clear Image Laser Studio to stop using the pages.', expect: 'none of the findings' },
  { name: 'a count of 1 with a plural noun', slot: 'summary.working', text: '1 reviews across 1 profile.', expect: 'singular' },
  { name: 'of the 1 with a plural noun', slot: 'summary.notWorking', text: 'Houston: not in the map pack for any of the 1 city searches we checked.', expect: 'singular' },
  { name: 'a step that talks about work none of its findings is about', slot: 'plan.steps[0].detail', text: 'Fix the booking link that errors.', expect: 'booking link' },
]

function plantChecks(g: Golden): void {
  for (const p of PLANTS) {
    const issues = validateNarrative(g.body, withSlot(g.narrative, p.slot, p.text))
    const hit = issues.filter(i => i.slot.startsWith(p.slot.replace(/\.(text|detail)$/, '')) && i.reason.includes(p.expect))
    record(`b: rejects ${p.name}`, hit.length > 0, hit.length ? `${hit[0].slot}: ${hit[0].reason}` : `got: ${show(issues)}`)
  }
  const wrongOrder = clone(g.narrative)
  wrongOrder.grids.captions.reverse()
  const o = validateNarrative(g.body, wrongOrder)
  record('b: rejects captions out of order', o.some(i => i.slot === 'grids.captions'), show(o))
}

// A plan with no step about names must not get an intro about names, from the model or from the template.
function planFitChecks(g: Golden): void {
  const body = clone(g.body)
  body.plan = { steps: body.plan.steps.filter(s => !/^(second-profile|one-name-everywhere)$/.test(s.key)) }
  const fb = fallbackNarrative(body)
  record('p: a plan with no name step has an intro that does not talk about names', !/\bnames?\b/i.test(fb.plan.intro) && validateNarrative(body, fb).length === 0, fb.plan.intro)
  const bad = withSlot(fb, 'plan.intro', 'Clean up the names first, then work on Houston.')
  const issues = validateNarrative(body, bad)
  record('p: the validator rejects an intro about names when no step is about names', issues.some(i => i.slot === 'plan.intro' && i.reason.includes('names')), show(issues))
  const titles = fallbackNarrative(g.body).plan.steps.map(s => s.title)
  record('p: every step has its own title from its findings', new Set(titles).size === titles.length && titles.every(t => t.length > 0), titles.join(' | '))
}

// The same report with every trade word and signal taken out of the client's own data: what a business of no listed trade would hold.
const KEY_LIKE = /^[a-z0-9{}]+(?:-[a-z0-9{}]+)+$/
function scrub(v: unknown): unknown {
  if (typeof v === 'string') return KEY_LIKE.test(v) ? v : v.replace(ALL_VOCAB, 'service')
  if (Array.isArray(v)) return v.map(scrub)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)]))
  return v
}

function leafTexts(v: unknown, key = ''): string[] {
  if (typeof v === 'string') return key === 'key' || key === 'id' || key === 'locationId' || key === 'questionId' ? [] : [v]
  if (Array.isArray(v)) return v.flatMap(x => leafTexts(x, key))
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => leafTexts(x, k))
  return []
}

function tradeChecks(g: Golden): void {
  const body = scrub(clone(g.body)) as ReportBody
  const fb = fallbackNarrative(body)
  const text = leafTexts(fb).join(' | ')
  const used = COMPILED.flatMap(f => [...text.matchAll(f.words)].map(m => m[0].toLowerCase()))
  const near = (w: string): string => { const i = text.toLowerCase().indexOf(w); return `${w}: …${text.slice(Math.max(0, i - 40), i + 40)}…` }
  record('t: template text for a business with no trade words in its data uses none', used.length === 0, used.slice(0, 6).map(near).join(' / '))
  record('t: that template text passes the validator', validateNarrative(body, fb).length === 0, show(validateNarrative(body, fb)))
  for (const f of FAMILIES) {
    const word = f.words[0]
    const bad = validateNarrative(body, withSlot(fb, 'summary.working', `Our ${word} pages are listed on 1 profile.`))
    record(`t: rejects "${word}" when the data shows no ${f.label}`, bad.some(i => i.slot === 'summary.working' && i.reason.includes(f.label)), show(bad))
  }
  const ok = validateNarrative(g.body, g.narrative)
  record('t: Spec text for a spa is not flagged for clinic words (the data shows a spa)', !ok.some(i => i.reason.includes('which belongs to')), show(ok.filter(i => i.reason.includes('which belongs to'))))
  const own = clone(body)
  own.meta.company = { ...own.meta.company, name: 'Harbor Plumbing Co' }
  const plumber = validateNarrative(own, withSlot(fb, 'summary.working', 'Our plumbing pages are listed on 1 profile.'))
  record('t: a trade word is allowed once the data shows that trade (a plumber may say plumbing)', !plumber.some(i => i.slot === 'summary.working' && i.reason.includes('plumbing')), show(plumber))
}

function schemaFor(n: unknown): boolean { return Narrative.safeParse(n).success }

function fallbackChecks(g: Golden): void {
  const variants: Array<[string, ReportBody]> = [['Glow data', g.body], ['every section unavailable', allUnavailable(g)], ['clean run', cleanRun(g)]]
  for (const [name, body] of variants) {
    const fb = fallbackNarrative(body)
    const issues = validateNarrative(body, fb)
    record(`c: fallback for ${name} is schema-valid`, schemaFor(fb))
    record(`c: fallback for ${name} passes the validator`, issues.length === 0, show(issues))
    record(`c: fallback for ${name} passes checks.ts narrative key rules`, crossChecks({ ...body, narrative: fb }).filter(m => m.startsWith('narrative.')).length === 0)
  }
  const a = fallbackNarrative(allUnavailable(g))
  record('c: unavailable sections get empty lists and one honest line', a.grids.captions.length === 0 && a.otherNames.cards.length === 0 && a.aiCheck.verdicts.length === 0 && /not available this run/.test(a.grids.headline))
  const fb = fallbackNarrative(g.body)
  record('c: fallback names the hedge where another business is named', /We have not confirmed who owns it/.test(fb.summary.fixBody))
  record('c: fallback is deterministic', JSON.stringify(fb) === JSON.stringify(fallbackNarrative(clone(g.body))))
}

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

const live = (transport: Transport) => ({ json: { mode: 'live' as const, transport } })
const trailKinds = (r: NarrativeResult): string => r.narrativeTrail.map(t => t.kind).join(',')

async function stageChecks(g: Golden): Promise<void> {
  const clean = JSON.stringify(withSlot(withSlot(withSlot(g.narrative, 'backlinks.whatsNext', 'Point new links at your Houston page. No bought links.'), 'aiCheck.focusSummary', 'For “What is the best med spa in Houston, Texas?”, 0 of 4 answers named you.'), 'measurements.needsFromYou', 'A login for your website, a 30-minute kickoff and manager access.'))
  const bad = (slot: string, t: string): string => JSON.stringify(withSlot(JSON.parse(clean) as typeof g.narrative, slot, t))
  const one = fake([clean])
  const r1 = await writeNarrative(g.body, live(one.transport))
  record('e: a valid reply is accepted with one call', one.calls.length === 1 && trailKinds(r1).endsWith('accepted'), trailKinds(r1))
  record('e: the request names the stage model and a structured output schema', one.calls[0].model === 'claude-opus-5-5' && one.calls[0].outputSchema !== undefined && one.calls[0].stage === STAGE)
  const two = fake([bad('cover.headline', '1,420 reviews. Three clinics.'), clean])
  const r2 = await writeNarrative(g.body, live(two.transport))
  const repairText = JSON.stringify(two.calls[1]?.messages[0]?.content ?? '')
  record('e: one repair round sends the issues back and is accepted', two.calls.length === 2 && repairText.includes('validator_issues') && repairText.includes('cover.headline') && r2.narrative.cover.headline === g.narrative.cover.headline, trailKinds(r2))
  const three = fake([bad('cover.headline', '1,420 reviews. Three clinics.'), bad('cover.headline', '1,421 reviews. Three clinics.')])
  const r3 = await writeNarrative(g.body, live(three.transport))
  const fb = fallbackNarrative(g.body)
  record('e: still failing after the repair gives template text for that slot only, in 2 calls', three.calls.length === 2 && r3.narrative.cover.headline === fb.cover.headline && r3.narrative.summary.working === g.narrative.summary.working, trailKinds(r3))
  record('e: the trail lists the fallback slot', r3.narrativeTrail.some(t => t.kind === 'fallback' && t.slot === 'cover.headline'))
  record('e: the merged narrative passes the validator', validateNarrative(g.body, r3.narrative).length === 0)
  const lists = fake([bad('grids.captions[0].locationId', 'colleyville')])
  const r4 = await writeNarrative(g.body, live(lists.transport))
  record('e: a wrong list key replaces the whole list from the template', r4.narrative.grids.captions.map(c => c.locationId).join() === 'houston,colleyville,mckinney')
  const down = fake([new Error('boom')])
  const r5 = await writeNarrative(g.body, live(down.transport))
  record('e: an API failure gives a full template narrative after 2 calls', down.calls.length === 2 && JSON.stringify(r5.narrative) === JSON.stringify(fb), trailKinds(r5))
  const junk = fake(['not json at all', 'still not json'])
  const r6 = await writeNarrative(g.body, live(junk.transport))
  record('e: unparseable replies give a full template narrative', schemaFor(r6.narrative) && validateNarrative(g.body, r6.narrative).length === 0)
}

function configChecks(g: Golden): void {
  const api = toApiSchema(Narrative)
  record('config: the Narrative schema converts for structured output', api.schema !== null, api.reasons.join('; '))
  record('config: structured output is on for the stage', structuredOutput(STAGE, modelFor(STAGE), Narrative) !== null)
  record('config: default model is in STAGE_MODELS and overridable', STAGE_MODELS[STAGE] === 'claude-opus-5-5' && modelFor(STAGE) === STAGE_MODELS[STAGE])
  const body = requestBody({ stage: STAGE, model: modelFor(STAGE), system: 's', messages: [], maxTokens: 10, outputSchema: api.schema ?? {} })
  record('config: the live request body carries output_config.format', JSON.stringify(body).includes('"json_schema"'))
  const user = narrativeUser(g.body)
  const order = ['<data>', '<findings>', '<plan>', '<expected>', '<slots>', '<task>', '<rules>', '<output_format>'].map(t => user.indexOf(t))
  record('config: prompt puts data first and the rules last', order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])))
  record('config: prompt is deterministic', narrativeUser(clone(g.body)) === user && NARRATIVE_SYSTEM.includes('<examples>'))
}

// Handoff: first run writes the request and stops; after the response file is written, the next run
// parses it, fills the replay cache and replays it. Reports whether the validator passed the first answer.
async function handoffChecks(g: Golden): Promise<void> {
  resetUsage()
  const opts = { json: { mode: 'handoff' as const, handoffDir: HANDOFF_DIR, cacheDir: CACHE_DIR } }
  let res: NarrativeResult
  try { res = await writeNarrative(g.body, opts) } catch (e) {
    if (!(e instanceof HandoffPending)) throw e
    const req = JSON.parse(fs.readFileSync(e.requestPath, 'utf8')) as Record<string, unknown>
    const ok = req.stage === STAGE && req.model === 'claude-opus-5-5' && typeof req.system === 'string' && String(req.user).includes('<data>') && typeof req.schema === 'object' && e.responsePath === req.respondWith
    record('d: handoff writes its request file the way other stages do', ok, path.relative(process.cwd(), e.requestPath))
    out(`PENDING  answer ${e.requestPath}\n         write the bare JSON narrative to ${e.responsePath}\n         then run this script again`)
    return
  }
  const first = res.narrativeTrail.find(t => t.kind === 'call')
  const accepted = res.narrativeTrail.some(t => t.kind === 'accepted' && t.attempt === 1)
  record('d: handoff response parsed into a schema-valid narrative', schemaFor(res.narrative))
  out(`INFO  handoff answer first-pass validator result: ${accepted ? 'PASSED, 0 issues' : 'FAILED'}  (${first?.message ?? ''})`)
  for (const t of res.narrativeTrail.filter(x => x.kind === 'issues' || x.kind === 'fallback')) out(`INFO    attempt ${t.attempt} ${t.kind} ${t.slot ?? ''}: ${t.message}`)
  record('d: the final narrative passes the validator', validateNarrative(g.body, res.narrative).length === 0)
  record('d: the cache holds the answer', fs.readdirSync(CACHE_DIR).some(f => f.endsWith('.json') && !f.includes('.request')))
  const replay = await writeNarrative(g.body, { json: { mode: 'replay', cacheDir: CACHE_DIR } })
  record('d: replay from the cache returns the same narrative with no call', JSON.stringify(replay.narrative) === JSON.stringify(res.narrative) && usage().some(u => u.cached))
}

async function main(): Promise<void> {
  const g = loadGolden()
  specChecks(g)
  plantChecks(g)
  planFitChecks(g)
  tradeChecks(g)
  fallbackChecks(g)
  configChecks(g)
  await stageChecks(g)
  await handoffChecks(g)
  const failed = results.filter(r => !r.ok)
  out(`\n${results.length - failed.length}/${results.length} ok`)
  process.exit(failed.length ? 1 : 0)
}

main().catch(e => { process.stderr.write(`${e instanceof Error ? e.stack : String(e)}\n`); process.exit(1) })
