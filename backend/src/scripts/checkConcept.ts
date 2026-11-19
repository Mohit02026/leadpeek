import fs from 'node:fs'
import path from 'node:path'
import { deriveAnchors } from '../pitch/brand/anchors'
import type { BrandAnchors } from '../pitch/brand/anchors'
import { ConceptBrief, validateConcept } from '../pitch/concept'
import { factMenu, photoMenu } from '../pitch/concept/refs'
import { loadTrialInput } from '../pitch/trial/inputs'

// Offline check of the concept brief validator on Numa Spa's real facts and brand anchors. No model.
//   npx ts-node --transpile-only src/scripts/checkConcept.ts
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const BRAND = path.resolve(__dirname, '../../../research/pitch-pipeline/brand')
const facts = loadTrialInput('numaspa.com').facts
const saved = JSON.parse(fs.readFileSync(path.join(BRAND, 'numaspa-com.anchors.json'), 'utf8')) as BrandAnchors
const anchors: BrandAnchors = { ...saved, wordmark: { ...saved.wordmark, logoOnDark: saved.wordmark.logoOnDark ?? /white/i.test(saved.wordmark.imageUrl ?? '') } }
void deriveAnchors
const interactions = ['reveal-on-scroll', 'marquee']
const ctx = { facts, anchors, interactions }
const menu = factMenu(facts).map(m => m.ref)
const has = (r: string): boolean => menu.includes(r)

const note = 'two columns, text left on the ground colour, photo bleeding right, generous space, phone set as plain text'
const good = ConceptBrief.parse({
  instantImpression: 'A calm white clinic page where the Numa name and the nurse credentials arrive before anything is sold.',
  quality: 'clinical-premium', energy: 'calm', tone: ['clinical', 'calm'],
  concept: 'A catalogue of treatments set in quiet serif type, each one backed by the people who perform it.',
  ground: 'light', accentUse: 'highlights', typeCharacter: 'serif', fontPair: ['Newsreader', 'Hanken Grotesk'], wordmark: 'text',
  heroArchetype: 'inset-caption',
  sections: [
    { id: 'hero', kind: 'hero', purpose: 'Say who this is and give the phone', facts: ['phone', 'tagline'].filter(has), photo: 'photo:0', layoutFamily: 'inset-media', note },
    { id: 'credentials', kind: 'proof', purpose: 'Show the people and credentials behind the treatments', facts: ['credential:0', 'credential:1', 'team:0', 'founded', 'rating'].filter(has), photo: 'photo:1', layoutFamily: 'asymmetric-split', note },
    { id: 'treatments', kind: 'services', purpose: 'List what is offered, plainly', facts: ['service:0', 'service:1', 'service:2', 'service:3', 'service:4'].filter(has), photo: null, layoutFamily: 'definition-stack', note },
    { id: 'words', kind: 'reviews', purpose: 'Let clients speak', facts: ['review:0', 'review:1'].filter(has), photo: null, layoutFamily: 'pull-quote-wall', note },
    { id: 'call', kind: 'contact', purpose: 'Close on the phone number', facts: ['phone', 'address', 'hours'].filter(has), photo: null, layoutFamily: 'contact-statement', note },
  ],
  signature: [], departures: [{ anchor: 'wordmark', reason: 'The only logo file is the white variant, invisible on the light ground, so the name is set in type.' }],
})
const problems = (mut: (c: ConceptBrief) => ConceptBrief): string[] => validateConcept(mut(structuredClone(good)), ctx)
const mentions = (p: string[], s: string): boolean => p.some(x => x.includes(s))

const base = validateConcept(good, ctx)
check(base.length === 0, `a well-formed concept on real Numa facts has no problems${base.length ? `: ${base.join(' | ')}` : ''}`)
check(photoMenu(facts).length >= 2, 'the photo menu has Numa photos')
check(mentions(problems(c => ({ ...c, sections: c.sections.map((s, i) => (i === 0 ? { ...s, facts: [...s.facts, 'service:0'] } : s)) })), 'each fact appears in one section only'), 'a fact used in two sections is rejected')
check(mentions(problems(c => ({ ...c, sections: c.sections.map((s, i) => (i === 1 ? { ...s, facts: ['service:99'] } : s)) })), 'service:99'), 'a fact ref that is not in the menu is rejected')
check(mentions(problems(c => ({ ...c, sections: c.sections.map((s, i) => (i === 2 ? { ...s, photo: 'photo:0' } : s)) })), 'more than one section'), 'one photo in two sections is rejected')
check(mentions(problems(c => ({ ...c, sections: c.sections.map((s, i) => (i === 4 ? { ...s, facts: ['address'] } : s)) })), 'contact section must bind "phone"'), 'a contact section without the phone is rejected')
check(mentions(problems(c => ({ ...c, sections: c.sections.map((s, i) => (i === 3 ? { ...s, layoutFamily: 'definition-stack' } : s)) })), 'neighbours'), 'neighbouring sections with one layout family are rejected')
check(mentions(problems(c => ({ ...c, sections: c.sections.map((s, i) => (i === 3 ? { ...s, layoutFamily: 'cards-on-photo' } : s)) })), 'suits'), 'a family used on a kind it does not suit is rejected')
check(mentions(problems(c => ({ ...c, heroArchetype: 'no-such-archetype' })), 'heroArchetype'), 'an unknown hero archetype is rejected')
check(mentions(problems(c => ({ ...c, heroArchetype: 'type-poster-figure' })), 'no photo'), 'a no-photo archetype with a hero photo is rejected')
check(mentions(problems(c => ({ ...c, fontPair: ['Comic Sans'] })), 'not in the allowed list'), 'a font outside the list is rejected')
check(mentions(problems(c => ({ ...c, typeCharacter: 'sans' })), 'does not match the display font'), 'type character must match the display font')
check(mentions(problems(c => ({ ...c, ground: 'dark', departures: [] })), 'ground'), 'leaving the ground without a reason is rejected')
check(!mentions(problems(c => ({ ...c, ground: 'dark', departures: [...c.departures, { anchor: 'ground', reason: 'Dark ground makes the treatment photos glow against it.' }] })), 'departure for "ground"'), 'leaving the ground with a reason is accepted')
check(mentions(problems(c => ({ ...c, accentUse: 'none' })), 'accent colour'), 'dropping the client accent without a reason is rejected')
check(!mentions(problems(c => ({ ...c, wordmark: 'logo-image', departures: [] })), 'logo'), 'a white logo on a light ground is allowed (shown black)')
check(mentions(problems(c => ({ ...c, wordmark: 'text', departures: [] })), 'logo image'), 'setting the name as text when the client has a logo file needs a reason')
check(mentions(problems(c => ({ ...c, sections: c.sections.map(s => ({ ...s, facts: s.facts.filter(r => !/^(credential|team|founded|offer|differentiator)/.test(r)) })) })), 'proof sells'), 'a page that uses none of the credentials or team is rejected')
check(mentions(problems(c => ({ ...c, sections: c.sections.map(s => ({ ...s, facts: s.facts.filter(r => !r.startsWith('review:')) })) })), 'shows one'), 'a page that shows no review is rejected when the client has reviews')
check(mentions(problems(c => ({ ...c, concept: `${c.concept} Over 12000 happy clients.` })), '12000'), 'a number that is not in the facts is rejected')
check(mentions(problems(c => ({ ...c, sections: [{ ...c.sections[1], id: 'a' }, ...c.sections.slice(1)] })), 'first section must be the hero'), 'the first section must be the hero')
check(mentions(problems(c => ({ ...c, signature: ['made-up'] })), 'signature ids'), 'an unknown signature detail is rejected')

process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
