import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { HandoffPending } from '../ai/pitchJson'
import { DesignBrief, Facts, LedgerRowSchema, PhotoVerdict } from '../pitch/types'
import type { DesignInput, SectionMapRow, Tier } from '../pitch/types'
import { DirectorError, direct, libraryInteractions, skeletonMarkers, validateBrief } from '../pitch/designDirector'
import { loadReferences, outsideTrade } from '../pitch/director/library'
import { DirectorReply } from '../pitch/director/prompt'
import { evalStatic } from '../lib/pitchEval'
import { archetypeIdOf, offerArchetypes } from '../pitch/director/archetypes'
import { LAYOUT_FAMILIES, familyOf, layoutProblems, layoutSignature } from '../pitch/director/layouts'
import { diversityProblems, photoFamilyProblems } from '../pitch/director/layoutRules'
import { baseCss, withPadding } from '../pitch/build/assemble'
import { seedOf } from '../pitch/director/seed'
import { ON_ACCENT } from '../pitch/director/validateArt'
import { best, contrast } from '../pitch/kit/color'
import { photoKey } from '../pitch/classifyPhotos'
import { loadGolden } from '../pitch/floor/goldenFacts'

// Card C3 + R2 done-when check (offline, replay cache by default).
// Usage: npx ts-node --transpile-only src/scripts/checkDirector.ts
// To answer new director requests: PITCH_AI_MODE=handoff (PITCH_HANDOFF_DIR to
// keep request files apart), write the <id>.response.json files, rerun.

const GOLDEN = path.resolve(__dirname, '../../../research/pitch-pipeline/golden')
const out = (s: string): void => { process.stdout.write(`${s}\n`) }
let failed = 0
const expect = (ok: boolean, label: string): void => { out(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failed++ }

interface Site { host: string; trade: string; city: string; tier: Tier }
const SITES: Site[] = [
  { host: 'www.conwayelectric.com', trade: 'electrician', city: 'Albuquerque', tier: 'B' },
  { host: 'www.trianglecrc.com', trade: 'chiropractor', city: 'Raleigh', tier: 'A' },
  { host: 'www.stephen.photography', trade: 'photographer', city: 'Richmond', tier: 'A' },
  { host: 'crystalclearpainting.com', trade: 'painter', city: 'Salt Lake City', tier: 'B' },
  { host: 'www.lessencedayspa.com', trade: 'spa', city: 'Reno', tier: 'C' },
]

const file = (host: string, name: string): string => path.join(GOLDEN, host, name)
const readJson = (host: string, name: string): unknown => JSON.parse(fs.readFileSync(file(host, name), 'utf8'))

// The hero's dominant colours come from the round-b photo verdicts (checkPhotos --save).
function withHeroColours(host: string, facts: Facts): Facts {
  const hero = facts.photos.hero
  if (!hero || !fs.existsSync(file(host, 'photo-verdicts.json'))) return facts
  const verdicts = z.array(PhotoVerdict).parse(readJson(host, 'photo-verdicts.json'))
  const match = verdicts.find(v => photoKey(v.url) === photoKey(hero.url) && v.colors?.length)
  return match ? { ...facts, photos: { ...facts.photos, hero: { ...hero, colors: match.colors } } } : facts
}

// Hand-verified facts.json where it exists, else Facts derived from expected.json truth (goldenFacts).
function loadInput(host: string): DesignInput {
  const facts = fs.existsSync(file(host, 'facts.json')) ? Facts.parse(readJson(host, 'facts.json')) : loadGolden(host).facts
  const ledger = z.array(LedgerRowSchema).parse(readJson(host, 'ledger.json'))
  return { facts: withHeroColours(host, facts), ledger, protect: [] }
}

function printBrief(site: Site, b: DesignBrief, input: DesignInput): void {
  const onPage = input.ledger.filter(r => r.scope === 'On-page').map(r => r.id)
  const carried = new Set(b.sections.flatMap(s => s.ledgerRows))
  out(`\n== ${site.host} (${site.trade}, tier ${b.tier})`)
  for (const r of b.references) out(`  ref ${r.id}${r.outsideTrade ? ' [outside trade]' : ''}: ${r.why}`)
  out(`  archetype: ${b.heroArchetype ?? '-'}`)
  out(`  rhythm: ${b.rhythm ?? '-'}`)
  out(`  accent: ${b.accentHex ?? '-'} | fonts: ${b.fontPair.join(' + ')} | spectacle: ${b.spectacle ?? 'none'}`)
  out(`  sections: ${b.sections.map(s => s.kind + (s.interaction ? `(${s.interaction})` : '')).join(' > ')}`)
  out(`  layouts: ${layoutSignature(b).join(' > ')}`)
  out(`  ledger: ${onPage.filter(id => carried.has(id)).length}/${onPage.length} On-page rows carried`)
}

function siteChecks(site: Site, b: DesignBrief, input: DesignInput): void {
  const onPage = input.ledger.filter(r => r.scope === 'On-page').map(r => r.id)
  const carried = new Set(b.sections.flatMap(s => s.ledgerRows))
  expect(onPage.every(id => carried.has(id)), `${site.host}: every On-page ledger row carried`)
  expect(skeletonMarkers(b).length < 3, `${site.host}: not the default skeleton (${skeletonMarkers(b).join(', ') || 'no markers'})`)
  const on = b.accentHex ? best(ON_ACCENT, b.accentHex) : null
  expect(!!b.accentHex && !!on && contrast(on, b.accentHex) >= 4.5, `${site.host}: accent ${b.accentHex ?? 'missing'} present, label ${on ?? '-'} at ${on && b.accentHex ? contrast(on, b.accentHex) : 0}:1`)
}

async function runSite(site: Site): Promise<{ brief: DesignBrief; input: DesignInput } | null> {
  const input = loadInput(site.host)
  try {
    const { brief, trail } = await direct(input, { trade: site.trade, city: site.city, tier: site.tier, domain: site.host })
    printBrief(site, DesignBrief.parse(brief), input)
    out(`  trail: ${trail.length} entries (${trail.filter(t => t.kind === 'round').length} repair rounds); ${trail.find(t => /^picked/.test(t.message))?.message.split('; ').find(m => m.startsWith('accent')) ?? ''}`)
    siteChecks(site, brief, input)
    return { brief, input }
  } catch (e) {
    if (e instanceof HandoffPending) out(`\n== ${site.host}: PENDING handoff ${e.responsePath}`)
    else if (e instanceof DirectorError) out(`\n== ${site.host}: INVALID\n  ${e.problems.join('\n  ')}`)
    else throw e
    expect(false, `${site.host}: valid brief`)
    return null
  }
}

const differ = (vals: string[]): boolean => new Set(vals).size === vals.length

function compare(briefs: DesignBrief[]): void {
  out('\n== structure across the five briefs')
  expect(briefs.length === SITES.length, `${SITES.length} valid briefs`)
  if (briefs.length !== SITES.length) return
  const archetypes = briefs.map(b => archetypeIdOf(b.heroArchetype ?? ''))
  expect(new Set(archetypes).size >= 4, `at least 4 different hero archetypes (${archetypes.join(', ')})`)
  expect(differ(briefs.map(b => layoutSignature(b).join('>'))), 'section layout signatures pairwise different')
  expect(differ(briefs.map(b => b.references.map(r => r.id).sort().join('+'))), 'reference pairs differ')
  expect(differ(briefs.map(b => b.sections.map(s => s.kind).join('>'))), 'section orders or kinds differ')
}

// Same client again with its own brief as trade history: archetype and layouts must be rejected.
function checkHistory(site: Site, brief: DesignBrief, input: DesignInput): void {
  out(`\n== history: ${site.host} brief replayed as its own recent brief`)
  const problems = validateBrief(brief, { facts: input.facts, ledger: input.ledger, tier: site.tier, trade: site.trade, library: loadReferences(), interactions: libraryInteractions(), recent: [brief] })
  expect(problems.some(p => /hero archetype .* recent brief/.test(p)), 'rejects the same hero archetype for the same trade')
  expect(problems.some(p => /section layouts match recent brief/.test(p)), 'rejects the same section layout signature for the same trade')
}

function checkSeed(input: DesignInput): void {
  out('\n== seeded tie-break')
  const ids = (d: string) => offerArchetypes(input.facts, [], seedOf(d)).offered.map(a => a.id).join(',')
  expect(ids('crystalclearpainting.com') === ids('www.crystalclearpainting.com'), 'same domain gives the same offer')
  const others = ['a-painter.com', 'b-painter.com', 'c-painter.com'].map(ids)
  expect(new Set([ids('crystalclearpainting.com'), ...others]).size > 1, 'equal facts with other domains give a different offer order')
}

// A brief built by hand to break several rules at once.
function badBrief(): DesignBrief {
  const move = 'giant display word set on a full-width colour band'
  const row = (id: string, kind: DesignBrief['sections'][number]['kind'], facts: string[], ledgerRows: number[], interaction?: string) =>
    ({ id, kind, referenceId: 'oatly', referenceMove: move, ledgerRows, facts, layout: 'oversized-type | giant words', ...(interaction ? { interaction } : {}) })
  return {
    tier: 'B',
    references: [{ id: 'oatly', why: 'hand-lettered display voice on framed panels', outsideTrade: true }, { id: 'rewiring-america', why: 'type-only centred statement on solid colour', outsideTrade: true }],
    lead: 'the phone number', heroPattern: 'type-only statement on a solid colour field', fontPair: ['Archivo'], paletteNote: 'amber field, ink text',
    heroArchetype: 'big-bold-hero: huge words', accentHex: '#0E9F6E',
    sections: [
      row('header', 'header', ['business.name', 'phone'], [5]),
      row('hero', 'hero', ['business.name', 'business.city', 'tagline'], [2, 6], 'scroll-text-reveal'),
      row('services', 'services', ['services'], [7, 8]),
      row('reviews', 'reviews', ['reviews'], []),
      row('about', 'about', ['tagline'], [], 'parallax-gallery'),
      row('contact', 'contact', ['phone', 'hours', 'address'], [3]),
      row('footer', 'footer', ['phone', 'hours'], [4]),
    ],
    spectacle: 'scroll-text-reveal',
  }
}

function checkBad(): void {
  out('\n== deliberately bad brief (Conway)')
  const input = loadInput('www.conwayelectric.com')
  const site = SITES[0]
  const problems = validateBrief(badBrief(), { facts: input.facts, ledger: input.ledger, tier: site.tier, trade: site.trade, library: loadReferences(), interactions: libraryInteractions(), recent: [] })
  for (const p of problems) out(`  - ${p}`)
  expect(problems.some(p => /On-page ledger row 1 /.test(p)), 'rejects the missing On-page ledger row')
  expect(problems.some(p => /reviews section "reviews" but Facts has no reviews/.test(p)), 'rejects a reviews section with no reviews')
  expect(problems.some(p => /2 spectacle interactions/.test(p)), 'rejects two spectacle interactions')
  expect(problems.some(p => /hero archetype "big-bold-hero" is not in the archetype list/.test(p)), 'rejects an invented hero archetype')
  expect(problems.some(p => /neighbours with the same layout family/.test(p)), 'rejects neighbouring sections with the same layout')
  expect(problems.some(p => /rhythm is missing/.test(p)), 'rejects a brief without rhythm')
  expect(problems.some(p => /accent #0E9F6E is not near/.test(p)), 'rejects an accent from no source')
}

// The stored director answer for a site, turned into a brief the way direct() does it.
// interactions=false strips every section interaction, to test the interaction rule.
function briefOf(key: string, site: Site, interactions: boolean): DesignBrief {
  const stored = JSON.parse(fs.readFileSync(path.join(GOLDEN, 'ai-cache', `${key}.json`), 'utf8')) as { response: unknown }
  const reply = DirectorReply.parse(stored.response)
  const library = loadReferences()
  const references = reply.references.map(x => {
    const t = library.find(l => l.id === x.id)
    return { id: x.id, why: x.why, outsideTrade: t ? outsideTrade(t, site.trade) : true }
  })
  const sections = reply.sections.map(s => (interactions ? s : { ...s, interaction: undefined }))
  return DesignBrief.parse({ tier: site.tier, references, lead: reply.lead, heroPattern: reply.heroPattern, fontPair: reply.fontPair, paletteNote: reply.paletteNote,
    sections, spectacle: reply.spectacle, heroArchetype: reply.heroArchetype, rhythm: reply.rhythm, accentHex: reply.accentHex.toUpperCase() })
}

// Tier A/B briefs need exactly one library interaction; tier C needs none.
function checkInteractionRule(): void {
  out('\n== interaction rule (stored answers, interactions stripped)')
  const ctx = (site: Site) => ({ facts: loadInput(site.host).facts, ledger: loadInput(site.host).ledger, tier: site.tier, trade: site.trade, library: loadReferences(), interactions: libraryInteractions(), recent: [] })
  const triangle = SITES[1], crystal = SITES[3], essence = SITES[4]
  const onA = briefOf('403dd425205d21aa2b256efea86bced73581ddf9889adeb43c3262c96589af5f', triangle, true)
  const noA = briefOf('403dd425205d21aa2b256efea86bced73581ddf9889adeb43c3262c96589af5f', triangle, false)
  const ruleA = /needs exactly one library interaction/
  expect(!validateBrief(onA, ctx(triangle)).some(p => ruleA.test(p)), `${triangle.host} tier A brief with one interaction passes the rule`)
  expect(validateBrief(noA, ctx(triangle)).some(p => ruleA.test(p)), `${triangle.host} tier A brief with no interaction is rejected`)
  const noB = briefOf('3a149e1e75aa39311bfbc26ef3dd36c8df84b9cf5d59bfcdde2e1705fc95a0dc', crystal, true)
  expect(validateBrief(noB, ctx(crystal)).some(p => ruleA.test(p)), `${crystal.host} tier B cached brief with no interaction is rejected`)
  const noC = briefOf('99fb0605f314f8a542ccbf6bc0f91afe194a861d52d304699fac0020e446f08f', essence, false)
  expect(!validateBrief(noC, ctx(essence)).some(p => ruleA.test(p)), `${essence.host} tier C brief with no interaction is accepted`)
}

// Rubric: a tier C page with no hooks passes 'interaction'; a tier A page without them fails.
function checkRubricInteraction(): void {
  out('\n== rubric interaction criterion (static)')
  const page = '<main><section><h1>Studio</h1><p>Plain page.</p></section></main>'
  const check = (tier: Tier) => evalStatic(page, undefined, { tier }).find(r => r.id === 'interaction')
  const c = check('C'), a = check('A')
  expect(c?.ok === true && c.detail === 'tier C: no interaction required', 'tier C page with no scripted hooks passes interaction')
  expect(a?.ok === false, 'tier A page with no scripted hooks fails interaction')
}

// TT3 rules on synthetic briefs: no cache, no facts. Rows are built by row().
type Kind = SectionMapRow['kind']
const row = (id: string, kind: Kind, fam: string, padding?: string): SectionMapRow => ({
  id, kind, referenceId: 'oatly', referenceMove: 'a move of at least twenty characters', ledgerRows: [], facts: ['phone'],
  layout: `${fam} | three columns on the ground, the phone set at the right edge with wide gutters`, ...(padding ? { padding } : {}),
}) as unknown as SectionMapRow
const brief = (sections: SectionMapRow[]): DesignBrief => ({
  tier: 'B', references: [{ id: 'oatly', why: 'a reason of at least twenty characters', outsideTrade: true }, { id: 'rewiring-america', why: 'a reason of at least twenty characters', outsideTrade: true }],
  lead: 'x', heroPattern: 'x', fontPair: ['Archivo'], paletteNote: 'x', sections, spectacle: null,
})
const base = (contact = 'contact-statement', services = 'definition-stack'): DesignBrief => brief([
  row('header', 'header', 'bar'), row('hero', 'hero', 'full-bleed'), row('services', 'services', services),
  row('reviews', 'reviews', 'pull-quote-wall'), row('areas', 'areas', 'areas-running-line'), row('contact', 'contact', contact), row('footer', 'footer', 'footer-columns'),
])
const swap = (b: DesignBrief, id: string, r: SectionMapRow): DesignBrief => ({ ...b, sections: b.sections.map(s => (s.id === id ? r : s)) })

function checkDiversityRules(): void {
  out('\n== TT3 layout rules (synthetic briefs)')
  const every = brief([
    row('header', 'header', 'bar'), row('hero', 'hero', 'full-bleed'), row('about', 'about', 'staggered-editorial'), row('services', 'services', 'definition-stack'),
    row('gallery', 'gallery', 'cards-on-photo'), row('approach', 'about', 'inline-sentence-list'), row('proof', 'proof', 'split-proof-band'), row('reviews', 'reviews', 'pull-quote-wall'),
    row('areas', 'areas', 'areas-running-line'), row('contact', 'contact', 'contact-statement'), row('footer', 'footer', 'footer-columns'),
  ])
  const fams = new Set(every.sections.map(s => familyOf(s.layout)))
  expect(['cards-on-photo', 'inline-sentence-list', 'contact-statement', 'split-proof-band', 'staggered-editorial', 'definition-stack', 'pull-quote-wall', 'areas-running-line'].every(f => fams.has(f)), 'a brief uses every new family')
  expect([...layoutProblems(every), ...diversityProblems(every), ...photoFamilyProblems(every, true)].length === 0, 'the every-new-family brief is valid')
  expect([...layoutProblems(base()), ...diversityProblems(base())].length === 0, 'the base brief is valid')
  expect(diversityProblems(base('contact-statement'), [base('contact-statement')]).some(p => /recent brief/.test(p)), 'a contact repeating the last brief contact is rejected')
  expect(diversityProblems(base('spec-table'), [base('contact-statement')]).length === 0, 'a different contact from the last brief is accepted')
  const older = [base('spec-table'), base('contact-statement'), base('contact-statement'), base('contact-statement'), base('contact-statement')]
  expect(diversityProblems(base('spec-table'), older).length === 0, 'a contact used only before the last 4 briefs is accepted')
  const three = brief([row('header', 'header', 'bar'), row('hero', 'hero', 'centred-column'), row('services', 'services', 'definition-stack'), row('about', 'about', 'centred-column'),
    row('reviews', 'reviews', 'definition-stack'), row('contact', 'contact', 'centred-column'), row('footer', 'footer', 'bar')])
  expect(diversityProblems(three).some(p => /uses 3 distinct layout families/.test(p)), 'a brief with only 3 distinct families is rejected')
  const adjacent = swap(base(), 'reviews', row('reviews', 'reviews', 'definition-stack'))
  expect(layoutProblems(adjacent).some(p => /neighbours with the same layout family "definition-stack"/.test(p)), 'adjacent sections with the same family are rejected')
  const pads = (p?: string): DesignBrief => swap(base(), 'areas', row('areas', 'areas', 'areas-running-line', p))
  expect(['airy', 'normal', 'tight'].every(p => diversityProblems(pads(p)).length === 0), 'padding hints airy, normal and tight are accepted')
  expect(diversityProblems(pads('huge')).some(p => /padding "huge" is not/.test(p)), 'an invalid padding hint is rejected')
  expect(diversityProblems(base('spec-table', 'index-list')).some(p => /both ruled lists/.test(p)), 'services and contact both ruled is rejected')
  expect(diversityProblems(swap(base(), 'footer', row('footer', 'footer', 'spec-table'))).some(p => /footer uses the ruled list/.test(p)), 'a ruled footer is rejected')
  expect(diversityProblems(base('definition-stack', 'definition-stack')).some(p => /both use/.test(p)), 'contact and services with the same family are rejected')
  const photo = swap(base(), 'areas', row('areas', 'areas', 'cards-on-photo'))
  expect(photoFamilyProblems(photo, false).length === 1 && photoFamilyProblems(photo, true).length === 0, 'a photo family is rejected without own photos')
  expect(layoutProblems(swap(base(), 'services', row('services', 'services', 'contact-statement'))).some(p => /suits contact/.test(p)), 'a family used outside its suited kinds is rejected')
  expect(Object.keys(LAYOUT_FAMILIES).filter(f => f !== 'bar' && f !== 'footer-columns').length === 22, 'body families: 22 (was 14 before TT3)')
}

function checkPaddingClass(): void {
  out('\n== TT3 padding class')
  expect(withPadding('<section id="a" class="wrap pad-2">x</section>', 'tight') === '<section id="a" class="wrap pad-3">x</section>', 'tight section gets pad-3 and loses pad-2')
  expect(withPadding('<section id="a" class="wrap pad-2">x</section>', 'normal') === '<section id="a" class="wrap pad-2">x</section>', 'normal section keeps pad-2')
  expect(withPadding('<section id="a" class="pad-3">x</section>', 'airy') === '<section id="a">x</section>', 'airy section takes no class (default --pad-1)')
  expect(withPadding('<section id="a" class="flush">x</section>', 'tight') === '<section id="a" class="flush">x</section>', 'flush section ignores the hint')
  expect(withPadding('<section id="a">x</section>', undefined) === '<section id="a">x</section>', 'no hint leaves the builder class alone')
  expect(baseCss(1).includes('main > section.pad-3 { padding-block: var(--pad-3, var(--pad-1)); }'), 'base CSS has the pad-3 class')
}

async function main(): Promise<void> {
  checkDiversityRules()
  checkPaddingClass()
  checkInteractionRule()
  checkRubricInteraction()
  const done: Array<{ site: Site; brief: DesignBrief; input: DesignInput }> = []
  for (const site of SITES) {
    const r = await runSite(site)
    if (r) done.push({ site, ...r })
  }
  compare(done.map(d => d.brief))
  if (done[0]) checkHistory(done[0].site, done[0].brief, done[0].input)
  checkSeed(loadInput('crystalclearpainting.com'))
  checkBad()
  out(`\n${failed === 0 ? 'ALL PASS' : `${failed} FAILED`}`)
  process.exit(failed === 0 ? 0 : 1)
}

main().catch((e: unknown) => { process.stderr.write(`${e instanceof Error ? e.stack ?? e.message : String(e)}\n`); process.exit(1) })
