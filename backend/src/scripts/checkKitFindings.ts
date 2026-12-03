import { deriveAll, ledgerRows } from '../report/derive'
import { addressVerdict, phonesDiffer } from '../report/derive/profileSiteMatch'
import { pickFixToday } from '../report/derive/summary'
import { fallbackNarrative } from '../report/narrative/fallback'
import type { ReportBody } from '../report/narrative/corpus'
import { validateNarrative } from '../report/narrative/validate'
import { renderReport } from '../report/render'
import { pageIssues } from '../report/render/inspect'
import { resolvePath } from '../report/checks'
import { ReportData, isOk } from '../report/types'
import type { Finding, HomepageFacts, Narrative } from '../report/types'
import { asData, clone, glowBody } from './checkHardening9Kit'

// Usage: ../node_modules/.bin/ts-node --transpile-only src/scripts/checkKitFindings.ts </dev/null
// Offline. The profile-vs-site findings (profile-site-mismatch, profile-hours-missing) on the saved Glow data, with homepage
// facts written in by the script. No network, no model call: the narrative is the template text.

const fails: string[] = []
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
const check = (ok: boolean, what: string): void => { if (!ok) fails.push(what); out(`${ok ? 'ok  ' : 'FAIL'} ${what}`) }

type Site = Extract<ReportBody['website'], { status: 'ok' }>
type Row = Extract<ReportBody['profiles'], { status: 'ok' }>['rows'][number]

const HOUSTON_PHONE = '(713) 783-2000'
const HOURS_OK = { present: true, raw: ['Mon-Fri 9am-5pm'] }

// A copy of the body with its homepage facts set by `facts`; undefined removes the homepage.
function withHome(b: ReportBody, facts: (base: ReportBody) => HomepageFacts | undefined): ReportBody {
  const c = clone(b)
  if (!isOk(c.website)) throw new Error('fixture website is not ok')
  const { homepage: _old, ...rest } = c.website
  const home = facts(c)
  const site: Site = home === undefined ? rest : { ...rest, homepage: home }
  return { ...c, website: site }
}

const streetsOf = (b: ReportBody): string[] => b.meta.locations.map(l => (l.address ?? '').split(',')[0])

// Every location's own street is listed by default, so a test changes only what it names.
function facts(b: ReportBody, o: { streets?: string[]; telephone?: string | null; hours?: { present: boolean; raw: string[] } }): HomepageFacts {
  const streets = o.streets ?? streetsOf(b)
  return {
    address: null,
    addresses: streets.map(street => ({ street, locality: null, region: null, postal: null })),
    telephone: o.telephone === undefined ? HOUSTON_PHONE : o.telephone,
    hours: o.hours,
  }
}

function setRows(b: ReportBody, edit: (row: Row) => void): ReportBody {
  const c = clone(b)
  if (!isOk(c.profiles)) throw new Error('fixture profiles not ok')
  c.profiles.rows.forEach(edit)
  return c
}

// The site-wrong-phone finding present or absent: 'clear' drops it so the homepage phone is the only phone test.
function localPhone(b: ReportBody, status: 'found' | 'clear'): ReportBody {
  const c = clone(b)
  if (!isOk(c.website)) throw new Error('fixture website is not ok')
  const { source } = c.website.defects.localPhone
  if (status === 'clear') c.website.defects.localPhone = { status: 'clear', evidence: null, note: null, source }
  return c
}

function setAddressNull(b: ReportBody, id: string): ReportBody {
  const c = clone(b)
  c.meta.locations = c.meta.locations.map(l => (l.id === id ? { ...l, address: null } : l))
  return c
}

const kindsOf = (d: ReportData, kind: string): Finding[] => d.findings.filter(f => f.kind === kind)
const findingsOf = (b: ReportBody): Finding[] => deriveAll(b).findings
const NEW_KINDS = ['profile-site-mismatch', 'profile-hours-missing']

// Derives the findings the way the report does, then writes the data with its template narrative (asData runs the cross checks).
function build(b: ReportBody): ReportData {
  const full: ReportBody = { ...b, ...deriveAll(b) }
  return asData(full, fallbackNarrative(full))
}

function addressChecks(): void {
  out('-- address and phone verdicts (pure)')
  check(addressVerdict('1200 N Central Expy, Suite 100, Dallas, TX', ['1200 North Central Expressway']) === 'match', 'N and Expy equal North and Expressway')
  check(addressVerdict('100 Main Street', ['100 Main St.']) === 'match', 'Street equals St')
  check(addressVerdict('100 Main St #4B', ['100 Main Street']) === 'match', 'a # unit is ignored')
  check(addressVerdict('100 Main St', ['101 Main St']) === 'number', 'a different street number is number')
  check(addressVerdict('100 Main St', ['100 Oak Ave', '100 Main St']) === 'match', 'one matching site address is enough')
  check(addressVerdict('100 Main St', ['100 Oak Ave']) === 'name', 'same number, other street name is name')
  check(addressVerdict('Main St', ['100 Main St']) === null, 'a profile address with no number is not compared')
  check(phonesDiffer('(713) 783-2000', '+1 713 783 2000') === false, 'phones compare by digits')
  check(phonesDiffer('(713) 783-2000', '(713) 783-2001') === true, 'phones with other digits differ')
  check(phonesDiffer('783-2000', '(713) 783-2000') === null, 'a short phone cannot be judged')
}

function siteChecks(base: ReportBody): void {
  out('-- profile-site-mismatch')
  check(findingsOf(withHome(base, b => facts(b, {}))).every(f => f.kind !== 'profile-site-mismatch'), 'matching homepage: no address finding')
  const number = withHome(base, b => facts(b, { streets: streetsOf(b).map(s => s.replace('19 Briar', '21 Briar')) }))
  const n = kindsOf(build(number), 'profile-site-mismatch')
  check(n.length === 1 && n[0].severity === 'critical' && n[0].locationId === 'houston', 'street number differs: one critical finding at Houston')
  const suffix = withHome(base, b => facts(b, { streets: streetsOf(b).map(s => s.replace('Ln #115', 'Lane').replace('Blvd Ste 102', 'Boulevard')) }))
  check(findingsOf(suffix).every(f => f.kind !== 'profile-site-mismatch'), 'suffix variants and a dropped suite: no finding')
  const several = withHome(base, b => facts(b, { streets: ['1 Elsewhere Rd', ...streetsOf(b)] }))
  check(findingsOf(several).every(f => f.kind !== 'profile-site-mismatch'), 'several site addresses, one matching: no finding')
  const houston = base.meta.locations.find(l => l.id === 'houston')?.address?.split(',')[0] ?? ''
  const others = streetsOf(base).filter(s => s !== houston)
  const second = withHome(base, b => facts(b, { streets: ['1 Elsewhere Rd', houston, ...others] }))
  check(houston !== '' && findingsOf(second).every(f => f.kind !== 'profile-site-mismatch'), 'profile address matches the SECOND homepage address: no finding')
  const name = withHome(base, b => facts(b, { streets: streetsOf(b).map(s => s.replace('Briar Hollow Ln', 'Briar Hollow Dr')) }))
  const nm = kindsOf(build(name), 'profile-site-mismatch')
  check(nm.length === 1 && nm[0].severity === 'warning', 'only the street name differs: warning, not critical')
  const phoneOnly = withHome(localPhone(base, 'clear'), b => facts(b, { telephone: '(972) 555-0142' }))
  const ph = kindsOf(build(phoneOnly), 'profile-site-mismatch')
  check(ph.length === 1 && ph[0].severity === 'warning', 'phone differs and site-wrong-phone is silent: warning')
  const silent = withHome(base, b => facts(b, { telephone: '(972) 555-0142' }))
  check(findingsOf(silent).every(f => f.kind !== 'profile-site-mismatch'), 'phone differs but site-wrong-phone fires: phone left to it')
  check(findingsOf(withHome(base, () => undefined)).every(f => !NEW_KINDS.includes(f.kind)), 'missing homepage facts: no profile finding')
  const noAddr = withHome(setAddressNull(base, 'houston'), b => facts(b, { streets: streetsOf(b).map(s => s.replace('19 Briar', '21 Briar')) }))
  check(findingsOf(noAddr).every(f => f.kind !== 'profile-site-mismatch'), 'profile address missing: no finding there')
}

function hoursChecks(base: ReportBody): void {
  out('-- profile-hours-missing')
  const hoursMissing = setRows(withHome(base, b => facts(b, { hours: HOURS_OK })), r => { if (r.locationId === 'houston') r.hasHours = false })
  const hm = kindsOf(build(hoursMissing), 'profile-hours-missing')
  check(hm.length === 1 && hm[0].severity === 'warning' && hm[0].locationId === 'houston', 'hasHours false and site hours: warning at Houston')
  const unknownProfile = setRows(withHome(base, b => facts(b, { hours: HOURS_OK })), r => { delete r.hasHours })
  check(findingsOf(unknownProfile).every(f => f.kind !== 'profile-hours-missing'), 'hasHours undefined: no finding')
  const siteNoHours = setRows(withHome(base, b => facts(b, { hours: { present: false, raw: [] } })), r => { r.hasHours = false })
  check(findingsOf(siteNoHours).every(f => f.kind !== 'profile-hours-missing'), 'site shows no hours: no finding')
  const siteUnknown = setRows(withHome(base, b => facts(b, {})), r => { r.hasHours = false })
  check(findingsOf(siteUnknown).every(f => f.kind !== 'profile-hours-missing'), 'site hours undefined: no finding')
}

async function renderChecks(base: ReportBody): Promise<void> {
  out('-- fix this today, evidence, ledger, narrative, render')
  const both = setRows(withHome(base, b => facts(b, { hours: HOURS_OK, streets: streetsOf(b).map(s => s.replace('19 Briar', '21 Briar')) })), r => { if (r.locationId === 'houston') r.hasHours = false })
  const full = build(both)
  const siteId = kindsOf(full, 'profile-site-mismatch')[0]?.id
  const hoursId = kindsOf(full, 'profile-hours-missing')[0]?.id
  const dupId = kindsOf(full, 'duplicate-profile')[0]?.id
  check(dupId !== undefined && full.summary.fixTodayFindingId === dupId, 'the Day 1 second profile is the fix today, as plan step 1 says')
  check(siteId !== undefined && full.plan.steps.some(s => s.key === 'local-numbers-live-pages' && s.cites.includes(siteId)), 'the address finding sits in the Week 1 plan step')
  check(hoursId !== undefined, 'hours finding raised alongside the address one')
  check(pickFixToday(full, full.findings.filter(f => f.kind !== 'duplicate-profile')) === siteId, 'address finding is the fix today, ahead of hours, when the Day 1 profile is absent')
  check(pickFixToday(full, full.findings.filter(f => !['duplicate-profile', 'profile-site-mismatch'].includes(f.kind))) === hoursId, 'hours finding is the fix today when the address one is absent')
  const refs = full.findings.filter(f => NEW_KINDS.includes(f.kind)).flatMap(f => f.evidence.map(e => resolvePath(full, e.path)))
  check(refs.length > 0 && refs.every(v => v !== undefined), 'profile findings: every evidence path resolves')
  const rows = ledgerRows(full, full.findings).filter(r => [siteId, hoursId].includes(r.id))
  check(rows.length === 2, 'both findings have a ledger row')
  const issues = validateNarrative(full, full.narrative)
  check(issues.length === 0, `template narrative passes the validator (${issues.map(i => `${i.slot}: ${i.reason}`).slice(0, 3).join(' | ')})`)
  const missing = validateNarrative(full, { ...full.narrative, profileChecks: undefined } as Narrative)
  check(missing.some(i => i.slot === 'profileChecks'), 'a raised profile finding with no text is an issue')
  const html = renderReport(full).html
  check(html.includes('class="pr"') && html.includes('Hours are missing from Google.'), 'page 9 shows the profile rows')
  const problems = await pageIssues(html)
  check(problems.length === 0, `full report with both findings renders without page problems (${problems.map(p => `p${p.page} ${p.kind}`).join(', ')})`)

  out('-- old stored report')
  const old = build(base)
  check(old.findings.every(f => !NEW_KINDS.includes(f.kind)) && !old.narrative.profileChecks, 'no profile findings or text in an old report')
  check(!renderReport(old).html.includes('class="pr"'), 'old stored report renders with no profile rows')
  check(ReportData.safeParse(JSON.parse(JSON.stringify(old))).success, 'old stored report parses')
}

// The fix-today card is the finding plan step 1 cites. Inside that step an unconfirmed lookalike name ranks last,
// and it is never picked from a later step while a verifiable fix comes first.
function fixTodayChecks(base: ReportBody): void {
  out('-- fix this today: verifiable before unconfirmed lookalike')
  const m = clone(base)
  const f = (id: number, kind: Finding['kind'], severity: Finding['severity'], locationId: string | null): Finding => ({ id, kind, severity, locationId, evidence: [{ path: 'meta.locations[0]' }] })
  const phone = f(2, 'site-wrong-phone', 'warning', null)
  check(pickFixToday(m, [f(1, 'different-business-name', 'warning', 'houston'), phone]) === 2, 'a wrong phone (Week 1) is the fix today, ahead of a lookalike name (Weeks 2-4)')
  check(pickFixToday(m, [f(1, 'different-business-name', 'critical', 'houston'), f(2, 'closed-listing', 'warning', 'houston')]) === 2, 'in the names step a closed listing is the fix today, ahead of an unconfirmed lookalike')
  check(pickFixToday(m, [f(1, 'different-business-name', 'warning', 'houston')]) === 1, 'a lookalike name alone is still the fix today when nothing verifiable exists')
  check(pickFixToday(m, [f(1, 'different-business-name', 'warning', 'houston'), f(2, 'profile-site-mismatch', 'warning', 'houston')]) === 2, 'a profile address mismatch is the fix today, ahead of a lookalike name')
  const full = build(base)
  const step = full.plan.steps[0]
  check(full.summary.fixTodayFindingId === null || (step !== undefined && step.cites.includes(full.summary.fixTodayFindingId)), 'glow: fix-today is a finding plan step 1 cites')
}

async function main(): Promise<void> {
  const base = glowBody()
  addressChecks()
  siteChecks(base)
  hoursChecks(base)
  fixTodayChecks(base)
  await renderChecks(base)
  out(fails.length ? `${fails.length} FAIL` : 'all checks pass')
  process.exit(fails.length ? 1 : 0)
}

main().catch(e => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
