import fs from 'node:fs'
import path from 'node:path'
import { candidatesOf } from '../pitch/autoRefs/candidates'
import type { IndexRecord } from '../pitch/autoRefs/candidates'
import { deriveTeardown, lightness } from '../pitch/autoRefs/derive'
import { Measure } from '../pitch/autoRefs/measureTypes'
import { photoCoverage } from '../pitch/autoRefs/pixels'
import { autoSelect, heroOf, isOutside, profileOf } from '../pitch/autoRefs/select'
import { loadReferences, outsideTrade } from '../pitch/director/library'
import { loadTrialInput } from '../pitch/trial/inputs'
import type { Teardown, Tier } from '../pitch/types'

// L0/L1 check for the automatic reference pipeline, no network and no model.
// Part 1: code-derived teardowns of the 17 hand-written references agree with them where the
// measurement can know. Part 2: the selector's rules hold for the five trial clients.
// Part 3: the candidate filter. Usage: npx ts-node --transpile-only src/scripts/checkAutoRefs.ts

const SHOTS = path.resolve(__dirname, '../../../research/pitch-pipeline/references-shots')
// Fresh captures (with the direct hero media measurement) win over the older measure files.
const FRESH = path.resolve(__dirname, '../../../research/pitch-pipeline/reference-library/auto/validate')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let bad = 0
const check = (ok: boolean, msg: string): void => { out(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) bad++ }

function part1(hand: Teardown[]): Teardown[] {
  out('--- part 1: derived vs hand teardowns')
  const derived: Teardown[] = []
  const stats = { n: 0, hero: 0, photos: 0, ground: 0, skeleton: 0 }
  for (const h of hand) {
    const fresh = path.join(FRESH, `${h.id}.measure.json`)
    const f = fs.existsSync(fresh) ? fresh : path.join(SHOTS, `${h.id}.measure.json`)
    if (!fs.existsSync(f)) { out(`  (no measurement for ${h.id})`); continue }
    const png = f.replace('.measure.json', '.png')
    const photo = fs.existsSync(png) ? photoCoverage(fs.readFileSync(png)) : undefined
    const r = deriveTeardown(Measure.parse(JSON.parse(fs.readFileSync(f, 'utf8'))), { id: `auto-${h.id}`, name: h.name, text: `${h.name} ${h.trades.join(' ')}`, prior: 5, screenshot: h.screenshot, photo })
    if (!r.teardown) { out(`  ${h.id}: not derived (${r.reason})`); continue }
    const d = r.teardown
    derived.push(d)
    stats.n++
    stats.hero += Number(heroOf(d.hero.pattern) === heroOf(h.hero.pattern))
    stats.photos += Number(d.needsPhotos === h.needsPhotos)
    stats.ground += Number(Math.abs(lightness(d.palette[0]?.hex ?? '#fff') - lightness(h.palette[0]?.hex ?? '#fff')) < 0.25)
    stats.skeleton += Number(!d.usesDefaultSkeleton)
    out(`  ${h.id.padEnd(18)} hero ${heroOf(h.hero.pattern).padEnd(10)} -> ${heroOf(d.hero.pattern).padEnd(10)} photos ${h.needsPhotos} -> ${d.needsPhotos}  moods ${d.moods.join('/')}`)
  }
  const pct = (k: number): number => Math.round((k / Math.max(1, stats.n)) * 100)
  check(stats.n >= 12, `${stats.n} of ${hand.length} hand references derive`)
  check(stats.skeleton / stats.n >= 0.85, `${pct(stats.skeleton)}% are not flagged as the default skeleton (hand: 100%)`)
  check(stats.ground / stats.n >= 0.7, `${pct(stats.ground)}% page-ground lightness within 0.25 of hand`)
  check(stats.photos / stats.n >= 0.75, `${pct(stats.photos)}% needsPhotos agrees with hand`)
  check(stats.hero / stats.n >= 0.6, `${pct(stats.hero)}% hero class agrees with hand`)
  return derived
}

const SITES: Array<{ host: string; tier: Tier }> = [
  { host: 'www.conwayelectric.com', tier: 'B' }, { host: 'www.trianglecrc.com', tier: 'A' }, { host: 'www.stephen.photography', tier: 'A' },
  { host: 'crystalclearpainting.com', tier: 'B' }, { host: 'www.lessencedayspa.com', tier: 'C' },
]

function part2(lib: Teardown[]): void {
  out('--- part 2: selector rules on the five trial clients')
  const picksOf: Record<string, string> = {}
  for (const s of SITES) {
    const { facts } = loadTrialInput(s.host)
    const p = profileOf(facts, s.tier, s.host.replace(/^www\./, ''))
    const a = autoSelect(lib, p)
    const b = autoSelect(lib, p)
    const ids = a.picked.map(x => x.ref.id)
    picksOf[s.host] = ids.join('+')
    out(`  ${s.host} (${facts.business.trade}, ${p.sector}, photo ${p.hasHeroPhoto}): ${ids.join(', ')}`)
    out(`     scores ${a.picked.map(x => `${x.score}[${Object.entries(x.parts).filter(([, v]) => v).map(([k, v]) => `${k}${v}`).join(' ')}]`).join(' | ')}`)
    check(ids.length >= 2 && ids.length <= 3, `${s.host}: ${ids.length} picks`)
    check(a.picked.some(x => isOutside(x.ref, p)), `${s.host}: at least one pick from outside the client's sector`)
    check(a.picked.some(x => outsideTrade(x.ref, facts.business.trade)), `${s.host}: director's outsideTrade rule is satisfiable`)
    check(a.picked.every(x => !x.ref.usesDefaultSkeleton), `${s.host}: no default skeleton`)
    check(p.hasHeroPhoto || a.picked.every(x => !x.ref.needsPhotos), `${s.host}: no photo-needing reference when the client has no hero photo`)
    check(JSON.stringify(ids) === JSON.stringify(b.picked.map(x => x.ref.id)), `${s.host}: same picks twice`)
    check(new Set(ids).size === ids.length, `${s.host}: picks are distinct`)
  }
  check(new Set(Object.values(picksOf)).size >= 4, `different clients get different picks (${new Set(Object.values(picksOf)).size} distinct of ${SITES.length})`)
  const { facts } = loadTrialInput('www.lessencedayspa.com')
  const none = autoSelect(lib, { ...profileOf(facts, 'C', 'x'), hasHeroPhoto: false, photoCount: 0 })
  check(none.picked.every(x => !x.ref.needsPhotos), 'forced no-photo profile: no photo-needing picks')
  check(none.dropped.some(d => /needs photos/.test(d.reason)), 'forced no-photo profile: photo-needing references are listed as dropped')
}

function part3(): void {
  out('--- part 3: candidate filter')
  const rec = (host: string, title: string, extra: Partial<IndexRecord> = {}): IndexRecord => ({ id: host, source: 'awwwards', title, url: `https://${host}/`, host, tags: ['Clean'], from: [], ...extra })
  const recs: IndexRecord[] = [
    rec('bright-spa.com', 'Bright Spa', { from: ['trade:spa'] }), rec('demo.webflow.io', 'Spa template'), rec('x.com', 'x'), rec('tpl.com', 'Template spa', { template: true }),
    { ...rec('nourl.com', 'No url'), url: null, host: null }, rec('known.com', 'Known spa', { from: ['trade:spa'] }), rec('plain-agency.com', 'Plain agency', { tags: ['Clean', 'Minimal', 'Studio'] }),
    rec('wellness-two.com', 'Wellness Two', { from: ['trade:wellness'], seenIn: ['awwwards', 'landbook'] }),
  ]
  const c = candidatesOf(recs, { perSector: 1, general: 5, skipHosts: new Set(['known.com']) })
  const hosts = c.map(x => x.host)
  check(!hosts.includes('demo.webflow.io') && !hosts.includes('x.com') && !hosts.includes('tpl.com') && !hosts.includes('nourl.com'), 'demo hosts, social hosts, templates and url-less records are excluded')
  check(!hosts.includes('known.com'), 'hosts already in the hand library are skipped')
  check(c.filter(x => x.sector === 'wellness').length === 1 && c.find(x => x.sector === 'wellness')?.host === 'wellness-two.com', 'per-sector cap keeps the higher-prior site')
  check(c.find(x => x.host === 'plain-agency.com')?.sector === 'general', 'style tags alone do not make a site a cleaning business')
}

const hand = loadReferences()
check(hand.length >= 15, `${hand.length} hand references loaded`)
part1(hand)
part2(hand)
part3()
out(bad === 0 ? 'all checks passed' : `${bad} checks FAILED`)
process.exit(bad === 0 ? 0 : 1)
