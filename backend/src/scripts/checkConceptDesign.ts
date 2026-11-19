import fs from 'node:fs'
import path from 'node:path'
import type { BrandAnchors } from '../pitch/brand/anchors'
import { ConceptBrief, validateConcept } from '../pitch/concept'
import type { ConceptContext } from '../pitch/concept'
import type { RivalPattern } from '../pitch/concept/competitors/pattern'
import { buildConceptUser, conceptSystem } from '../pitch/concept/prompt'
import { designProblems } from '../pitch/concept/validateDesign'
import { pickLayoutReference } from '../pitch/concept/layoutRef'
import { outsideTrade } from '../pitch/director/library'
import { recipeIds, routingText } from '../pitch/concept/knowledge/recipes'
import { loadTrialInput } from '../pitch/trial/inputs'

// Offline check of the design-knowledge variants on Numa's real facts and its measured rivals. No model.
//   npx ts-node --transpile-only src/scripts/checkConceptDesign.ts
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const root = path.resolve(__dirname, '../../../research/pitch-pipeline')
const facts = loadTrialInput('numaspa.com').facts
const anchors = JSON.parse(fs.readFileSync(path.join(root, 'brand', 'numaspa-com.anchors.json'), 'utf8')) as BrandAnchors
const rivals = (JSON.parse(fs.readFileSync(path.join(root, 'competitors', 'numaspa.com.json'), 'utf8')) as { rivals: RivalPattern[] }).rivals
// The saved file may come from a designer run and already carry layoutMoves; the checks add them where they need them.
const { layoutMoves: _savedMoves, ...savedNoMoves } = ConceptBrief.parse((JSON.parse(fs.readFileSync(path.join(root, 'concept', 'numaspa.com.concept.json'), 'utf8')) as { concept: unknown }).concept)
void _savedMoves
const saved = ConceptBrief.parse(savedNoMoves)
const interactions = ['count-up-proof', 'sticky-call-bar']
const base = { facts, anchors, interactions }
const sector = 'wellness'

const dial = (value: number, consequence: string) => ({ value, consequence })
const withDesign = ConceptBrief.parse({
  ...saved,
  designRead: {
    audience: 'Adults in Newport News choosing a medical aesthetics provider they can trust with their face and skin',
    visualLanguage: 'quiet clinical catalogue with a warm serif voice',
    mode: 'redesign-overhaul', recipe: 'apple-hig', recipeAdaptation: 'One large treatment photograph on a pure white ground, warmed by the serif display and the sage accent instead of cold blue.',
    dials: { variance: dial(5, 'the hero photo bleeds off the right edge while later sections stay on a stable grid'), motion: dial(3, 'only a count-up on the proof figures'), density: dial(4, 'one idea per section with generous gaps'), assets: dial(7, 'the treatment and team photographs carry the hero and the providers block'), fidelity: dial(7, 'white ground, serif display and the tan accent are kept') },
  },
  memorableMoment: 'The treatment photograph runs to the page edge beside a very large serif headline, so the first screen is one confident image and one line.',
  memorableSection: saved.sections[0].id,
  genericVersion: 'A centred headline over a stock smiling-face photo, three icon cards of services, a booking button repeated in every section.',
  howThisDiffers: 'An edge-bleeding real treatment photograph with the headline set beside it, services as a plain typographic list and the phone as the only action.',
  differsFrom: rivals.slice(0, 2).map(r => ({ competitor: r.name, dimensions: ['typography', 'imagery'], how: 'Serif display and a photograph-led first screen where this rival is plain sans type on white.' })),
})

const fullCtx = { ...base, design: { variant: 'full' as const, sector, rivals } }
const none = validateConcept(withDesign, fullCtx)
check(rivals.length === 3, `three measured rivals are loaded (${rivals.map(r => r.domain).join(', ')})`)
const baseline = validateConcept(saved, { ...base, design: { variant: 'base', sector, rivals } })
check(!baseline.some(p => /designRead|memorable|differsFrom/.test(p)), 'the base variant asks for none of the design fields')
check(none.filter(p => /designRead|recipe|visualLanguage|dials|memorable|generic|differsFrom|rival/i.test(p)).length === 0, `a complete design concept has no design problems${none.length ? ` (other: ${none.join(' | ').slice(0, 160)})` : ''}`)

const mut = (f: (c: ConceptBrief) => Partial<ConceptBrief>): string[] => validateConcept({ ...withDesign, ...f(withDesign) } as ConceptBrief, fullCtx)
const has = (p: string[], s: string): boolean => p.some(x => x.includes(s))
check(has(validateConcept({ ...saved, designRead: undefined }, { ...base, design: { variant: 'skill', sector, rivals } }), 'designRead is missing'), 'the skill variant requires the Design Read')
check(has(mut(c => ({ designRead: { ...c.designRead!, visualLanguage: 'modern and clean' } })), 'empty label'), 'an empty visual language is rejected')
check(has(mut(c => ({ designRead: { ...c.designRead!, recipe: 'some-other-recipe' } })), 'routed candidates'), 'a recipe outside the routing is rejected')
check(has(mut(c => ({ designRead: { ...c.designRead!, mode: 'redesign-preserve' } })), 'fidelity 8 or more'), 'preserve mode needs high fidelity')
check(has(mut(c => ({ memorableSection: 'no-such-section' })), 'not one of the section ids'), 'the memorable section must exist')
check(has(mut(() => ({ memorableMoment: undefined })), 'memorable moment'), 'the memorable moment is required')
check(has(mut(c => ({ howThisDiffers: c.genericVersion })), 'repeats genericVersion'), 'a plan identical to the generic version is rejected')
check(has(mut(() => ({ differsFrom: [] })), 'no entry for the rival'), 'the top two rivals each need a differsFrom entry')
check(has(mut(c => ({ differsFrom: [...(c.differsFrom ?? []), { competitor: 'Totally Unknown Spa', dimensions: ['colour', 'layout'], how: 'Different colour and layout from this one.' }] })), 'not one of the measured rivals'), 'an unknown rival is rejected')

check(recipeIds('wellness').includes('apple-hig') && /warmer|warm/i.test(routingText('wellness')), 'wellness routes to apple-hig, made warmer')
check(routingText('home-trades').includes('mailchimp-freddie'), 'home trades route to their own schools')
const sys = conceptSystem('full'), user = buildConceptUser(facts, anchors, [], { variant: 'full', rivals })
check(sys.includes('designRead') && sys.includes('differsFrom') && !conceptSystem('base').includes('designRead'), 'only the extended variants ask for the new fields')
check(user.includes('<design_knowledge>') && user.includes('<competitors>') && !buildConceptUser(facts, anchors, [], { variant: 'base' }).includes('<design_knowledge>'), 'only the extended variants carry the knowledge and the rivals')
check(rivals.every(r => user.includes(r.name) && user.includes(r.summary)), 'every measured rival appears in the prompt with its measured pattern')

// locked variant: the client's own faces and colours stay; a face the client has that Google Fonts lacks is replaced and says so.
{
  const lockedCtx = { ...base, design: { variant: 'locked' as const, sector, rivals: [] } }
  const dep = [{ anchor: 'typeface' as const, reason: 'Ethnic Serif is not on Google Fonts; Newsreader is the closest refined serif.' }, ...withDesign.departures.filter(d => d.anchor !== 'typeface')]
  const typeOnly = (c: ConceptBrief, ctx: ConceptContext): string[] => validateConcept(c, ctx).filter(p => /font|typeface|banned|typeCharacter/i.test(p))
  const pair = (fontPair: string[], departures = dep): ConceptBrief => ConceptBrief.parse({ ...withDesign, fontPair, typeCharacter: 'serif', departures })
  check(anchors.displayFamily === 'Ethnic Serif' && anchors.bodyFamily === 'Jost', "Numa's own faces are Ethnic Serif (not on Google Fonts) and Jost (on Google Fonts)")
  check(typeOnly(pair(['Newsreader', 'Jost']), lockedCtx).length === 0, "keeping the client's body face Jost and replacing the unavailable display face passes")
  check(typeOnly(pair(['Newsreader', 'Albert Sans']), lockedCtx).some(p => p.includes('"Jost"')), "a typeface departure that names only Ethnic Serif does not excuse swapping Jost")
  check(typeOnly(pair(['Newsreader', 'Albert Sans'], [{ anchor: 'typeface' as const, reason: 'Ethnic Serif is not on Google Fonts, and Jost reads too thin for body text on a phone.' }]), lockedCtx).length === 0, 'a departure that names the swapped face and a readability reason excuses it')
  check(typeOnly(pair(['Newsreader', 'Albert Sans'], withDesign.departures.filter(d => d.anchor !== 'typeface')), lockedCtx).some(p => p.includes('"Jost"')), 'a swap with no typeface departure is rejected')
  check(typeOnly(pair(['Newsreader', 'Jost']), fullCtx).some(p => p.includes('"Jost"') && p.includes('allowed list')), 'outside the locked variant Jost is still not an allowed font')
  const own = { ...anchors, displayFamily: 'Fraunces', bodyFamily: 'Jost' }
  const frCtx = { facts, anchors: own, interactions, design: { variant: 'locked' as const, sector, rivals: [] } }
  check(typeOnly(pair(['Fraunces', 'Jost'], []), frCtx).length === 0, "the client's own Fraunces is kept even though the kit bans it for its own picks")
  check(typeOnly(pair(['Fraunces', 'Jost'], []), { ...frCtx, design: { variant: 'skill' as const, sector, rivals: [] } }).some(p => /banned|allowed list/.test(p)), 'the same face is refused when the client does not own it')
  const sysL = conceptSystem('locked'), userL = buildConceptUser(facts, anchors, [], { variant: 'locked', rivals })
  check(sysL.includes('locked to their own site') && sysL.includes('designRead') && !sysL.includes('differsFrom') && !sysL.includes('Differ from the local rivals'), 'the locked system prompt locks colour and type, keeps the Design Read and drops the rival step')
  check(!/^1\. Read the brand anchors/m.test(sysL) && !/^8\. Pick the type pair/m.test(sysL), 'both the anchor step and the type step were replaced, not appended to')
  check(userL.includes('<client_fonts>') && userL.includes('use exactly "Jost"') && /Ethnic Serif, not available/.test(userL) && userL.includes('<usage_rules>') && !userL.includes('<competitors>'), 'the user prompt names the client fonts, the usage rules and no rivals')
  check(/client's own available faces \(also allowed\): Jost/.test(userL) && !/also allowed/.test(buildConceptUser(facts, anchors, [], { variant: 'skill' })), 'Jost is offered only in the locked variant')
  check(designProblems(withDesign, { variant: 'locked', sector, rivals: [] }, facts).length === 0, 'a locked concept carries no rival requirement')
}

// designer variant: locked + one layout-only reference.
{
  const ref = pickLayoutReference(facts.business.trade, anchors, !!facts.photos.hero)
  const again = pickLayoutReference(facts.business.trade, anchors, !!facts.photos.hero)
  check(ref.id === again.id && !ref.usesDefaultSkeleton && ref.needsPhotos === !!facts.photos.hero, `the layout reference is chosen by code and repeatably (${ref.id}), not the default skeleton, and suits a client with photos`)
  check(outsideTrade(ref, facts.business.trade), 'it comes from outside the client trade')
  const sys = conceptSystem('designer'), user = buildConceptUser(facts, anchors, [], { variant: 'designer', rivals, layout: ref })
  check(sys.includes('layoutMoves') && sys.includes('layout comes from') === false && /9\. Layout comes from <layout_reference>/.test(sys) && sys.includes('locked to their own site'), 'the designer system prompt adds the layout step to the locked prompt')
  check(user.includes('<layout_reference>') && user.includes(ref.name) && user.includes('LAYOUT ONLY') && user.includes('<client_fonts>') && !user.includes('<competitors>'), 'the user prompt carries the layout reference, the client fonts and no rivals')
  check(!/#[0-9a-fA-F]{6}/.test(user.slice(user.indexOf('<layout_reference>'), user.indexOf('</layout_reference>'))), 'the layout block carries no colour values and no font names')
  check(!buildConceptUser(facts, anchors, [], { variant: 'locked', rivals, layout: ref }).includes('<layout_reference>'), 'the locked variant does not carry the layout reference')
  const dctx = { variant: 'designer' as const, sector, rivals: [] }
  const withMoves = ConceptBrief.parse({ ...withDesign, layoutMoves: ['Photo bleeds off one edge beside a large serif line, as in the reference hero.', 'Services run as a plain captioned list under the hero, one idea per row.'] })
  check(designProblems(withMoves, dctx, facts).length === 0, 'a concept with two layout moves has no design problems')
  check(designProblems(withDesign, dctx, facts).some(p => p.includes('layoutMoves')), 'the designer variant requires layout moves')
  check(designProblems(withDesign, { ...dctx, variant: 'locked' as const }, facts).every(p => !p.includes('layoutMoves')), 'the locked variant does not')
}

process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
