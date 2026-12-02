import { readFileSync } from 'fs'
import { resolve } from 'path'
import { crossChecks } from '../report/checks'
import type { CollectContext, ResolvedLocation, ToolSession } from '../report/collect/context'
import { collectProfiles } from '../report/collect/profiles'
import { deriveAll } from '../report/derive'
import { fallbackNarrative } from '../report/narrative/fallback'
import { validateNarrative } from '../report/narrative/validate'
import { pageOf, renderReport } from '../report/render'
import { compareReports } from '../report/run/compare'
import { Profiles, ReportData, isOk } from '../report/types'
import { assemble, clone, pickMeasured } from './checkDeriveCases'

// Usage: cd backend && npx ts-node --transpile-only src/scripts/checkHardening5Profiles.ts
// Offline. A Google profile that does not say whether it is claimed, or has reviews but no star breakdown, stays on page 6 with
// that field unknown (null). Unknown is printed as "not shown" and is never read as "not claimed" or "no one-star reviews".

let failures = 0
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string, note = ''): void => { if (!ok) failures++; out(`${ok ? 'ok  ' : 'FAIL'} ${what}${note ? `  (${note})` : ''}`) }

const loc = (id: string, cid: string): ResolvedLocation => ({
  id, label: id, city: id, region: 'Texas', address: null, phone: null, profileUrl: null,
  latitude: 29.7, longitude: -95.4, cid, profileTitle: `Glow Med Spa ${id}`, serpLocationName: 'Houston,Texas,United States',
})
const A = loc('houston', 'a1')
const B = loc('dallas', 'b2')

interface RawSpec { claimed?: boolean | null; distribution?: Record<string, number> | null; votes: number }
const reply = (cid: string, s: RawSpec): unknown => ({
  profile: {
    title: `Glow Med Spa ${cid}`, cid, address: '1 Main St, Houston, TX 77001', phone: '(713) 555-0100', category: 'Med spa', latitude: 29.7, longitude: -95.4,
    rating: { value: 4.5, votes_count: s.votes },
    ...(s.distribution === null ? {} : { rating_distribution: s.distribution ?? { '1': 2, '5': s.votes - 2 } }),
    ...(s.claimed === null ? {} : { is_claimed: s.claimed ?? true }),
  },
})

function session(specs: Record<string, RawSpec>): ToolSession {
  return {
    async callStructured(name, args) {
      if (name === 'get_business_profile') return { text: '', structured: reply(String(args.cid), specs[String(args.cid)]) }
      return { text: '', structured: { results: [{ title: 'Rival Spa', cid: 'r1', rank_group: 1, rating: { value: 4.8, votes_count: 900 }, address: '9 Oak St, Houston, TX 77002' }] } }
    },
  }
}

const ctxFor = (s: ToolSession, locations: ResolvedLocation[]): CollectContext => ({
  company: { name: 'Glow Med Spa', domain: 'glowmedspa.com', url: 'https://glowmedspa.com/' }, locations,
  treatments: [{ key: 'med-spa', keyword: 'med spa', perDoor: true, perCity: true }], session: s, now: () => '2026-11-16T00:00:00Z',
})

async function collecting(): Promise<void> {
  out('\ncollector: unknown fields keep the profile')
  const warnings: string[] = []
  const noClaim = await collectProfiles(ctxFor(session({ a1: { votes: 100, claimed: null } }), [A]), { warn: m => warnings.push(m) })
  check(noClaim.status === 'ok' && noClaim.rows.length === 1 && noClaim.rows[0].claimed === null, 'a profile that does not say if it is claimed is kept with claimed null', noClaim.status === 'ok' ? String(noClaim.rows[0]?.claimed) : noClaim.reason)
  check(noClaim.status === 'ok' && noClaim.rows[0].oneStar === 2 && noClaim.rows[0].reviews === 100, 'and keeps what it did say')
  const noStars = await collectProfiles(ctxFor(session({ a1: { votes: 100, distribution: null } }), [A]), { warn: m => warnings.push(m) })
  check(noStars.status === 'ok' && noStars.rows.length === 1 && noStars.rows[0].oneStar === null && noStars.rows[0].claimed === true, 'reviews with no star breakdown: kept with oneStar null', noStars.status === 'ok' ? String(noStars.rows[0]?.oneStar) : noStars.reason)
  const none = await collectProfiles(ctxFor(session({ a1: { votes: 0, distribution: null } }), [A]), {})
  check(none.status === 'ok' && none.rows[0].oneStar === 0, 'no reviews and no breakdown is a real zero')
  const two = await collectProfiles(ctxFor(session({ a1: { votes: 100, distribution: null, claimed: null }, b2: { votes: 50, distribution: { '1': 5, '5': 45 } } }), [A, B]), {})
  check(two.status === 'ok' && two.rows.length === 2 && two.totalReviews === 150, 'one unknown profile does not cost its sibling, and its reviews are still counted', two.status === 'ok' ? String(two.rows.length) : two.reason)
  check(two.status === 'ok' && two.mostOneStar?.locationId === 'dallas' && two.mostOneStar.pct === 10, 'the most one-star location is picked among the ones that are known', two.status === 'ok' ? JSON.stringify(two.mostOneStar) : '')
  const allNull = await collectProfiles(ctxFor(session({ a1: { votes: 100, distribution: null }, b2: { votes: 50, distribution: null } }), [A, B]), {})
  check(allNull.status === 'ok' && allNull.rows.length === 2 && allNull.mostOneStar === null, 'every one-star count unknown: no "most one-star" claim', allNull.status === 'ok' ? JSON.stringify(allNull.mostOneStar) : allNull.reason)
  check(Profiles.safeParse(noClaim).success && Profiles.safeParse(allNull).success, 'null claimed and null oneStar fit the contract')
}

// ---------- the report built from the Glow golden ----------

function golden(): ReportData {
  const raw = JSON.parse(readFileSync(resolve(__dirname, '../../../research/seo-report/golden/glow/expected.json'), 'utf8')) as Record<string, unknown>
  delete raw._notes
  return ReportData.parse(raw)
}

type Rows = Extract<ReportData['profiles'], { status: 'ok' }>['rows']
const worstOf = (rows: Rows) => [...rows].filter(r => r.oneStar !== null).sort((a, b) => (b.oneStar ?? 0) - (a.oneStar ?? 0))[0]

function world(mutate: (rows: Rows) => void): ReportData {
  const d = clone(golden())
  const p = d.profiles
  if (!isOk(p)) throw new Error('golden profiles')
  mutate(p.rows)
  const w = worstOf(p.rows)
  p.mostOneStar = w && (w.oneStar ?? 0) > 0 ? { locationId: w.locationId, pct: Math.round(((w.oneStar ?? 0) / w.reviews) * 1000) / 10 } : null
  const full = assemble(d, deriveAll(pickMeasured(d)))
  return { ...full, narrative: fallbackNarrative(full) }
}

const unknownBoth = (rows: Rows): void => {
  Object.assign(rows[0], { claimed: null })
  Object.assign(rows[1], { oneStar: null })
}

function deriving(): void {
  out('\nderive: unknown is not false')
  const base = golden()
  const unknown = world(unknownBoth)
  const known = world(r => { r[0].claimed = true })
  const keep = (d: ReportData): string => JSON.stringify({ f: d.findings, p: d.plan, m: d.measurements, s: d.summary })
  check(keep(unknown) === keep(known), 'findings, plan and measurements are the same whether the claim is unknown or true: nothing is read as false')
  check(!unknown.findings.some(f => /claim|one-star/.test(f.kind)), 'no claim or one-star finding comes from an unknown value')
  check(crossChecks(unknown).length === 0, 'cross-checks of the changed data are clean', crossChecks(unknown).join(' | '))
  check(isOk(base.profiles) && isOk(unknown.profiles) && unknown.profiles.totalReviews === base.profiles.totalReviews, 'total reviews still counts the profile with an unknown field')
  check(isOk(unknown.profiles) && unknown.profiles.mostOneStar?.locationId === 'houston', 'most one-star skips the unknown row', JSON.stringify(isOk(unknown.profiles) ? unknown.profiles.mostOneStar : null))
}

function narrative(): void {
  out('\nnarrative and page 6: "not shown"')
  const d = world(unknownBoth)
  const n = d.narrative.profiles
  check(/Glow Houston: .*?claim status not shown/.test(n.yourProfiles) && !/not claimed/.test(n.yourProfiles), 'the profile text says the claim status is not shown, not "not claimed"', n.yourProfiles)
  check(/Glow Colleyville: .*?one-star count not shown/.test(n.yourProfiles), 'and the unknown one-star count is not shown', n.yourProfiles)
  const issues = validateNarrative(d, d.narrative)
  check(issues.length === 0, 'the template narrative passes the validator', issues.map(i => `${i.slot}: ${i.reason}`).join(' | '))
  const p6 = pageOf(renderReport(d), 6)
  check(/>not shown</.test(p6), 'page 6 prints "not shown" in the one-star chart for the unknown count', (p6.match(/class="bv"[^>]*>[^<]*</g) ?? []).join(' | '))
  check(!/class="bl you">Glow Colleyville<\/div><div class="bt"><div class="bar you"[^>]*><\/div><div class="bv"[^>]*>0</.test(p6), 'and does not draw it as a zero')
  const ok = pageOf(renderReport(world(() => undefined)), 6)
  check(!/>not shown</.test(ok), 'known values print no "not shown"')
}

function comparing(): void {
  out('\ncompare')
  const rows = compareReports(world(unknownBoth), golden())
  const claimed = rows.find(r => r.section === 'profiles' && r.item === 'houston claimed, rival present')
  const stars = rows.find(r => r.section === 'profiles' && r.item.startsWith('colleyville reviews'))
  check(!!claimed && claimed.actual.startsWith('not shown/'), 'the run comparison prints an unknown claim as "not shown"', claimed?.actual)
  check(!!stars && stars.actual.endsWith('/not shown'), 'and an unknown one-star count as "not shown"', stars?.actual)
}

async function main(): Promise<number> {
  await collecting()
  deriving()
  narrative()
  comparing()
  out(failures ? `\nFAIL ${failures} check(s)` : '\nPASS')
  return failures ? 1 : 0
}

main().then(c => process.exit(c)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
