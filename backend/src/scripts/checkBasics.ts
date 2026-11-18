import fs from 'node:fs'
import path from 'node:path'
import { buildSystem, renderTokensCss } from '../pitch/kit/buildSystem'
import { kitLint } from '../pitch/kit/kitLint'
import { selectPhotos } from '../pitch/classifyPhotos'
import { floorPage } from '../pitch/floorPage'
import { balanceFooter } from '../pitch/build/assemble'
import { loadReferences } from '../pitch/director/library'
import { GOLDEN } from '../pitch/floor/goldenFacts'
import { partBFailures } from '../pitch/qa/tells'
import { repeatedListFailures } from '../pitch/qa/repeatedList'
import { loadTrialInput } from '../pitch/trial/inputs'
import { PhotoVerdict } from '../pitch/types'
import type { Tier } from '../pitch/types'

// Offline check of the "basics" fixes: each new rule catches the real defect it was written for,
// and none of them fires on the floor pages. Usage: npx ts-node --transpile-only src/scripts/checkBasics.ts
const TRIAL = path.resolve(__dirname, '../../../research/pitch-pipeline/trial2')
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }
const ruleHits = (html: string, rule: string): number => kitLint(html).filter(f => f.rule === rule).length

// Pages produced before the fixes (saved copies of the earlier runs).
const numaOld = fs.readFileSync(path.join(TRIAL, 'before-fix', 'numaspa.com.html'), 'utf8')
const lessenceOld = fs.readFileSync(path.join(TRIAL, 'before-fix', 'www.lessencedayspa.com.html'), 'utf8')

check(ruleHits(numaOld, 'phone-edge') === 1, 'phone-edge: the old Numa page (--edge min 80px) is flagged')
check(repeatedListFailures(numaOld).length >= 1, `repeated-list: the 15-item services list shown twice on the old Numa page is flagged (${repeatedListFailures(numaOld).length})`)
check(partBFailures(numaOld).some(f => f.check === 'tell-narration'), 'tell-narration: "in this photo" / "further down the page" on the old Numa page is flagged')
check(ruleHits(lessenceOld, 'unstyled-list') >= 1, `unstyled-list: the old day spa Hours list is flagged (${ruleHits(lessenceOld, 'unstyled-list')})`)

// A margin of 176px on desktop must give 16-24px on a phone.
const first = loadReferences().find(t => t.id === 'quilt') ?? loadReferences()[0]
const sys = buildSystem({ ...first, grid: { ...first.grid, margin: 176 } }, { accent: '#8A6B3F', name: 'Test' })
const tokens = `<!doctype html><html><head><style>${renderTokensCss(sys)}</style></head><body><main><section><h2>x</h2></section></main></body></html>`
const edge = /--edge:\s*clamp\((\d+)px/.exec(renderTokensCss(sys))
check(!!edge && Number(edge[1]) >= 16 && Number(edge[1]) <= 24, `a 176px desktop edge gives a ${edge ? edge[1] : '?'}px phone edge`)
check(ruleHits(tokens, 'phone-edge') === 0, 'phone-edge: the generated tokens pass the rule')

// Clean text must not trigger the narration rule.
const clean = '<main><h1>Med spa in Newport News</h1><p>Botox, fillers and facials from a team with nurse injectors.</p></main>'
check(!partBFailures(clean).some(f => f.check === 'tell-narration'), 'tell-narration: ordinary business copy is not flagged')

// Hero photo: a treatment or work photo beats a group shot outside the building.
const verdicts = PhotoVerdict.array().parse(JSON.parse(fs.readFileSync(path.join(GOLDEN, 'numaspa.com', 'photo-verdicts.json'), 'utf8')))
const sel = selectPhotos(verdicts)
process.stdout.write(`   Numa hero now: ${sel.hero ? `${sel.hero.kind} | ${sel.hero.alt.slice(0, 90)}` : 'none'}\n`)
check(!!sel.hero && sel.hero.kind !== 'team' && !/building|exterior|outside|siding/i.test(sel.hero.alt), 'hero photo: Numa no longer leads with the group shot outside the building')

// None of the new rules or checks may fire on a floor page.
const SITES: Array<{ host: string; tier: Tier }> = [
  { host: 'www.conwayelectric.com', tier: 'B' }, { host: 'www.trianglecrc.com', tier: 'A' }, { host: 'www.stephen.photography', tier: 'A' },
  { host: 'crystalclearpainting.com', tier: 'B' }, { host: 'www.lessencedayspa.com', tier: 'C' }, { host: 'numaspa.com', tier: 'A' },
]
for (const s of SITES) {
  const { facts } = loadTrialInput(s.host)
  const html = floorPage(facts, s.tier, { noindex: true }).html
  const kit = kitLint(html).filter(f => ['phone-edge', 'unstyled-list'].includes(f.rule))
  const rest = [...repeatedListFailures(html), ...partBFailures(html).filter(f => f.check === 'tell-narration')]
  check(kit.length === 0 && rest.length === 0, `floor page ${s.host}: no new rule fires${kit.length + rest.length ? ` (${[...kit.map(k => k.message), ...rest.map(r => r.message)].join(' | ').slice(0, 160)})` : ''}`)
}
// A footer closed twice by the builder is balanced before the concept label goes in.
{
  const two = '<footer id="footer"><p>x</p></footer>\n</footer>'
  const one = '<footer id="footer"><p>x</p></footer>'
  const closes = (h: string): number => (h.match(/<\/footer\s*>/gi) ?? []).length
  check(closes(balanceFooter(two)) === 1 && balanceFooter(two).startsWith('<footer id="footer"><p>x</p>'), 'a footer closed twice is balanced to one closing tag')
  check(balanceFooter(one) === one, 'a balanced footer is returned unchanged')
}
process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
