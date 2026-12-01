import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { OpenSeoError } from '../services/openseo'
import type { CollectContext, ResolvedLocation, Treatment } from '../report/collect/context'
import { collectOtherNames } from '../report/collect/otherNames'
import { collectStanding } from '../report/collect/rankings'
import { collectTreatments } from '../report/collect/treatments'
import { collectVolumes } from '../report/collect/volumes'
import { parseRunConfig } from '../report/run/config'
import { volumes } from '../report/run/collect'
import type { Env } from '../report/run/collect'
import { RunSession } from '../report/run/session'
import type { Transport } from '../report/run/session'
import type { Located } from '../report/run/setup'

// Usage: npx tsx src/scripts/checkHardening7Cost.ts   (run from backend/)
// Offline. Cost of a run: an empty answer from the volumes tool is not bought again for a subset of the same phrases, and a search that
// cannot succeed (a blank location name) is not sent. The two live runs behind this: Bloomfield bought get_keyword_metrics twice (18 phrases,
// then 8 of them, both with no rows); bbhoneybee sent get_serp_results with locationName "" seven times, each refused.

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }
const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e))
const NOW = '2026-12-01T00:00:00.000Z'

const loc = (id: string, serpLocationName: string): ResolvedLocation => ({
  id, label: 'Pontiac', city: 'Pontiac', region: 'Michigan', address: null, phone: null, profileUrl: null,
  latitude: 42.6, longitude: -83.2, cid: `cid-${id}`, profileTitle: 'Bloomfield Pointe', serpLocationName,
})
const treat = (keyword: string): Treatment => ({ key: keyword.replace(/ /g, '-'), keyword, perDoor: true, perCity: true })
const tmp = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'lp-h7c-'))
const session = (t: Transport): RunSession => new RunSession({ runDir: tmp(), transport: t, projectId: 'p', maxCalls: 100 } as ConstructorParameters<typeof RunSession>[0])
const ctxOf = (s: RunSession, locations: ResolvedLocation[], treatments: Treatment[] = []): CollectContext =>
  ({ company: { name: 'Bloomfield Pointe', domain: 'bloomfield.test', url: 'https://bloomfield.test/' }, locations, treatments, session: s, now: () => NOW })

const SERVICES = ['veterinarian', 'animal clinic east', 'fracture repair', 'cruciate ligament repair', 'boarding', 'general surgery', 'grooming', 'dental cleaning', 'vaccinations', 'spay and neuter', 'x-ray', 'emergency care', 'pet pharmacy', 'puppy wellness']

async function plannedEnv(rows: (keywords: string[]) => unknown, failFirst = false): Promise<{ env: Env; metrics: string[][]; plan: Awaited<ReturnType<typeof collectTreatments>> }> {
  const metrics: string[][] = []
  const s = session(async (tool, args) => {
    if (tool !== 'get_keyword_metrics') return { text: '', structured: {} }
    metrics.push(args.keywords as string[])
    if (failFirst && metrics.length === 1) throw new OpenSeoError('Internal SE Server Error')
    return { text: '', structured: rows(args.keywords as string[]) }
  })
  const here = loc('a', 'Pontiac,Michigan,United States')
  const plan = await collectTreatments(ctxOf(s, [here]), { services: SERVICES, categories: ['Veterinarian'] })
  const located = { forCity: [here], resolved: [here], contactUrl: undefined } as unknown as Located
  const config = parseRunConfig({ company: { name: 'Bloomfield Pointe', url: 'https://bloomfield.test' }, locations: [{ city: 'Pontiac' }] })
  return { env: { config, located, plan, session: s, o: {}, notes: { warn: () => undefined, add: () => undefined } } as unknown as Env, metrics, plan }
}

async function emptyAnswer(): Promise<void> {
  out('\nD/E. an empty answer from the volumes tool is bought once')
  const { env, metrics, plan } = await plannedEnv(() => ({ keywords: [] }))
  check(plan.source !== null && !plan.volumeChecked && metrics.length === 1, 'the plan asked once and measured nothing', `${metrics.length} calls, ${plan.pairs.length} pairs`)
  const r = await volumes(env)
  check(metrics.length === 1, 'the volumes stage sends no second get_keyword_metrics for a subset of the same phrases', `${metrics.length} calls`)
  check(r.status === 'unavailable' && /no search volume data/.test(r.reason), 'the section stays unavailable with the data-limit reason', r.status === 'unavailable' ? r.reason : 'ok')
  const direct = await collectVolumes(ctxOf(env.session, [loc('a', 'X')], [treat('boarding')]), { queries: [{ locationId: 'a', query: 'boarding pontiac' }], answeredEmpty: true })
  check(direct.status === 'unavailable' && metrics.length === 1, 'answeredEmpty alone is enough: no call', direct.status)
}

async function otherCases(): Promise<void> {
  out('\nD. numbers already measured are still reused, and a failed first call is still asked again')
  const some = await plannedEnv(ks => ({ keywords: ks.slice(0, 3).map(k => ({ keyword: k, search_volume: 50 })) }))
  const r = await volumes(some.env)
  check(some.metrics.length === 1 && r.status === 'ok', 'a plan with measured rows costs one call in all', `${some.metrics.length} calls`)
  const failed = await plannedEnv(ks => ({ keywords: ks.map(k => ({ keyword: k, search_volume: 10 })) }), true)
  const r2 = await volumes(failed.env)
  check(failed.metrics.length === 2 && r2.status === 'ok', 'when the first call failed, the volumes stage asks once more (one retry, nothing was answered)', `${failed.metrics.length} calls`)
}

async function bbhoneybee(): Promise<void> {
  out('\nF. bbhoneybee: a blank location name is not sent')
  const sent: string[] = []
  const refuse: Transport = async (tool, args) => {
    sent.push(tool)
    if (tool === 'get_serp_results') throw new OpenSeoError(`Input validation error: Invalid arguments for tool get_serp_results: queries.0.locationName: Too small (${JSON.stringify(args).length})`)
    return { text: '', structured: { results: [] } }
  }
  const s = session(refuse)
  const blank = loc('a', '')
  const t = [treat('pest control'), treat('service establishment')]
  await collectStanding(ctxOf(s, [blank], t), { warn: () => undefined })
  await collectOtherNames(ctxOf(s, [blank], t), { doorSerps: [] })
  const serp = sent.filter(x => x === 'get_serp_results').length
  check(serp === 0, 'no get_serp_results leaves the run (the log held 7 refused ones)', `${serp} calls`)
  sent.length = 0
  const named = loc('a', 'Knoxville,Tennessee,United States')
  await collectStanding(ctxOf(session(refuse), [named], t), { warn: () => undefined })
  const refused = sent.filter(x => x === 'get_serp_results').length
  check(refused === 3, 'even with a name, a validation error costs one call per read (3), not two', `${refused} calls`)
}

async function main(): Promise<number> {
  for (const [name, fn] of [['empty answer', emptyAnswer], ['other cases', otherCases], ['bbhoneybee', bbhoneybee]] as const) {
    try { await fn() } catch (e) { check(false, name, `threw: ${msg(e).slice(0, 160)}`) }
  }
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
