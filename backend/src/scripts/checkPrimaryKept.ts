import type { ResolvedLocation, ToolSession } from '../report/collect/context'
import { collectTreatments } from '../report/collect/treatments'
import type { SearchPair, TreatmentContext, TreatmentPlan } from '../report/collect/treatments'

// Usage: cd backend && ../node_modules/.bin/ts-node --transpile-only src/scripts/checkPrimaryKept.ts </dev/null
// Offline check of the treatment list when the provider withholds a volume. A primary category ("head term") with a null volume
// must stay first in the pairs and must not be reported as dropped, while a service with no volume is still dropped. When no
// volume is measured at all, the candidates come back in order. A stub session answers get_keyword_metrics. Exit 1 on any failure.

const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const ok = (m: string): void => out(`ok    ${m}`)
let failures = 0
const fail = (m: string): void => { failures++; out(`FAIL  ${m}`) }

const HEAD = 'plastic surgeon'
const SERVICES = ['hair transplant', 'hair loss', 'hair restoration']
const CATEGORIES = ['Plastic surgeon']

interface Row { keyword: string; search_volume: number | null }

// "hair restoration" has no row at all, so its volume is null, the same as a provider that withholds it.
const MEASURED: Row[] = [
  { keyword: 'hair transplant houston', search_volume: 1000 },
  { keyword: 'hair loss houston', search_volume: 30 },
  { keyword: 'plastic surgeon houston', search_volume: null },
]
const NOTHING_MEASURED: Row[] = MEASURED.map(r => ({ ...r, search_volume: null }))

const location: ResolvedLocation = {
  id: 'houston', label: 'Houston', city: 'Houston', region: 'Texas', address: '1 Main St, Houston, TX', phone: null, profileUrl: null,
  latitude: 29.75, longitude: -95.36, cid: 'cid-1', profileTitle: 'Glow Medspa', serpLocationName: 'Houston,Texas,United States',
}

function stubSession(rows: Row[]): ToolSession {
  return {
    async callStructured(name) {
      if (name !== 'get_keyword_metrics') throw new Error(`unexpected tool ${name}`)
      return { text: '', structured: { keywords: rows } }
    },
  }
}

function contextFor(rows: Row[]): TreatmentContext {
  return { locations: [location], session: stubSession(rows), now: () => '2026-12-03T00:00:00Z' }
}

function planFor(rows: Row[]): Promise<TreatmentPlan> {
  return collectTreatments(contextFor(rows), { services: SERVICES, categories: CATEGORIES })
}

const keywordsOf = (pairs: SearchPair[]): string[] => pairs.map(p => p.keyword)

function checkHeadFirst(plan: TreatmentPlan): void {
  const first = plan.pairs[0]
  if (first?.keyword !== HEAD) fail(`head term: expected '${HEAD}' first in pairs, got ${JSON.stringify(keywordsOf(plan.pairs))}`)
  else if (first.volume !== null) fail(`head term: expected a null volume on the kept head, got ${String(first.volume)}`)
  else if (plan.treatments[0]?.keyword !== HEAD) fail(`head term: expected '${HEAD}' first in treatments, got ${JSON.stringify(plan.treatments.map(t => t.keyword))}`)
  else ok(`head kept: '${HEAD}' is first in pairs and treatments with a null volume`)
}

function checkHeadNotDropped(plan: TreatmentPlan): void {
  if (plan.dropped.some(d => d.keyword === HEAD)) fail(`head term: '${HEAD}' is listed in dropped although it was kept`)
  else ok(`head not dropped: '${HEAD}' is not in dropped`)
}

function checkServiceDropped(plan: TreatmentPlan): void {
  const service = 'hair restoration'
  const dropped = plan.dropped.some(d => d.keyword === service && d.volume === null)
  const paired = plan.pairs.some(p => p.keyword === service)
  if (!dropped || paired) fail(`service with null volume: '${service}' dropped=${String(dropped)} paired=${String(paired)}, expected dropped and not paired`)
  else ok(`service dropped: '${service}' with a null volume is in dropped and not in pairs`)
}

async function checkNothingMeasured(): Promise<void> {
  const plan = await planFor(NOTHING_MEASURED)
  const got = [...new Set(keywordsOf(plan.pairs))].sort().join(', ')
  const want = [HEAD, ...SERVICES].sort().join(', ')
  if (plan.volumeChecked) fail('all volumes null: volumeChecked is true, expected the unmeasured case')
  else if (got !== want) fail(`all volumes null: expected every candidate (${want}), got ${got}`)
  else if (plan.dropped.length !== 0) fail(`all volumes null: expected nothing dropped, got ${plan.dropped.length}`)
  else ok('all volumes null: every candidate is still searched in order, nothing dropped (measuredNothing unchanged)')
}

async function main(): Promise<number> {
  const plan = await planFor(MEASURED)
  checkHeadFirst(plan)
  checkHeadNotDropped(plan)
  checkServiceDropped(plan)
  await checkNothingMeasured()
  out(failures ? `\nFAIL ${failures} problem(s)` : '\nPASS a primary category with no volume is kept first and not dropped; no-volume services are still dropped')
  return failures ? 1 : 0
}

if (require.main === module) main().then(c => process.exit(c)).catch(e => { out(`FAIL ${e instanceof Error ? e.message : String(e)}`); process.exit(1) })
