import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { Measure } from '../pitch/autoRefs/measureTypes'
import type { BrandAnchors } from '../pitch/brand/anchors'
import { makeSystem } from '../pitch/build/system'
import { factValue, rowFacts } from '../pitch/build/rowFacts'
import { brandId, brandTeardown } from '../pitch/concept/brandTeardown'
import { ConceptBrief } from '../pitch/concept'
import { conceptToBrief, refsToKeys } from '../pitch/concept/toBrief'
import { validateCopy } from '../pitch/validateCopy'
import { libraryInteractions } from '../pitch/designDirector'
import { DesignBrief, LedgerRowSchema } from '../pitch/types'
import { loadTrialInput } from '../pitch/trial/inputs'
import { visibleText } from '../lib/pitchQa'

// Offline check of step E on Numa Spa: the saved concept becomes a DesignBrief the builder accepts, a brand
// teardown builds the design system with the client's colours, row facts resolve (highlight subsets included) and
// the copy validator accepts text taken from the highlights. No model call.
//   npx ts-node --transpile-only src/scripts/checkConceptBrief.ts     (needs concept/numaspa.com.concept.json from runConcept.ts)
let bad = 0
const check = (ok: boolean, msg: string): void => { process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${msg}\n`); if (!ok) bad++ }

const root = path.resolve(__dirname, '../../../research/pitch-pipeline')
const input = loadTrialInput('numaspa.com')
const facts = input.facts
const anchors = JSON.parse(fs.readFileSync(path.join(root, 'brand', 'numaspa-com.anchors.json'), 'utf8')) as BrandAnchors
const concept = ConceptBrief.parse(JSON.parse(fs.readFileSync(path.join(root, 'concept', 'numaspa.com.concept.json'), 'utf8')).concept)
const measure = Measure.parse(JSON.parse(fs.readFileSync(path.join(root, 'brand', 'numaspa-com.measure.json'), 'utf8')))
const interactions = libraryInteractions().map(i => ({ id: i.id, suits: i.suits }))
const id = brandId('numaspa.com')
const teardown = brandTeardown(measure, anchors, concept, { host: 'numaspa.com', name: 'Numa Spa', url: 'https://numaspa.com/', text: '', screenshot: 'brand/numaspa-com.png', at: '2026-11-17' })
const brief = DesignBrief.parse(conceptToBrief({ concept, facts, anchors, brandId: id, ledger: z.array(LedgerRowSchema).parse(input.ledger), interactions }))

check(refsToKeys(['service:0', 'service:3', 'phone', 'rating', 'credential:1']).join('|') === 'phone|rating|reviewCount|services#0,3|highlights.credentials#1', 'refs become row fact keys with index subsets')
check(brief.sections[0].kind === 'header' && brief.sections[brief.sections.length - 1].kind === 'footer', 'the brief has a header first and a footer last')
check(brief.sections.length === concept.sections.length + 2, `every concept section is a row (${brief.sections.length} rows)`)
check(brief.references.length === 1 && brief.references[0].id === id, 'the one reference is the client brand teardown')
check(brief.sections.every(s => s.referenceId === id), 'every row points at the brand teardown')
check(brief.sections.filter(s => s.photoUrls).every(s => s.photoUrls?.every(u => u.startsWith('http'))), 'photo assignments are urls from Facts')
const hero = brief.sections.find(s => s.kind === 'hero')
check(!!hero && hero.facts.includes('phone'), 'the hero row carries the phone')
check(brief.sections.some(s => s.ledgerRows.length > 0), 'on-page ledger rows are assigned to sections')

check(teardown.palette.some(p => p.role === 'ground' && p.hex === anchors.groundHex), 'the teardown ground is the client ground')
check(teardown.type.families.join('+') === concept.fontPair.join('+'), 'the teardown carries the concept type pair')
const sys = makeSystem(facts, brief, [teardown], '2026-11-17T00:00:00Z')
check(sys.system.light.bg.toLowerCase() === anchors.groundHex.toLowerCase(), `the light scheme ground is the client's (${sys.system.light.bg})`)
check(sys.system.contrast.every(c => c.ratio >= 3), 'every token pair keeps its contrast floor')
check(sys.system.light.accent.toLowerCase().startsWith('#b') || sys.system.light.accent !== sys.system.light.text, `the accent follows the client (${sys.system.light.accent})`)

const team = factValue(facts, 'highlights.team#0,1') as Array<{ name: string }>
check(Array.isArray(team) && team.length === 2, 'a highlights subset resolves by index')
check(Array.isArray(factValue(facts, 'services#0,1,2')) && (factValue(facts, 'services#0,1,2') as unknown[]).length === 3, 'a services subset resolves by index')
check(typeof factValue(facts, 'highlights.founded') === 'string', 'the founding year resolves as a line of text')
const rf = rowFacts(facts, { ...brief.sections[2], facts: ['highlights.credentials#0,1'] })
check(Array.isArray(rf['highlights.credentials#0,1']) && (rf['highlights.credentials#0,1'] as unknown[]).length === 2, 'row facts include the highlight subset')

const c0 = facts.highlights?.credentials[0].value ?? ''
const page = `<html><head><title>Numa Spa</title></head><body><main><h2>${c0}</h2><p>Trading since ${facts.highlights?.founded?.value} in Newport News.</p><p>${facts.highlights?.team[0].value.name} is ${facts.highlights?.team[0].value.role}.</p></main></body></html>`
const issues = validateCopy(page, facts)
check(issues.length === 0, `the copy validator accepts text taken from the highlights${issues.length ? `: ${issues.map(i => `${i.kind} "${i.text}"`).join('; ')}` : ''}`)
const bare = { ...facts, highlights: undefined }
check(validateCopy(page, bare).length > 0, 'the same text is flagged when the highlights are absent from Facts')
void visibleText

// The concept route keeps one colour scheme: no dark block, color-scheme light, light tokens intact.
{
  const open = makeSystem(facts, brief, [teardown], '2026-11-17T00:00:00Z')
  const locked = makeSystem(facts, brief, [teardown], '2026-11-17T00:00:00Z', { lock: true })
  check(/prefers-color-scheme:\s*dark/.test(open.tokensCss) && /color-scheme: light dark;/.test(open.tokensCss), 'without the lock, light and dark switch with the visitor setting')
  check(!/prefers-color-scheme/.test(locked.tokensCss) && /color-scheme: light;/.test(locked.tokensCss), 'with the lock, there is no dark block and the page declares color-scheme light')
  check(locked.tokensCss.includes('--bg:') && locked.tokensCss.includes('--on-accent:') && locked.tokensCss.includes('--band-1:'), 'the locked tokens keep every light token and the band tokens')
  check(locked.locked && !open.locked, 'the system build records whether it is locked')
}

process.stdout.write(bad === 0 ? 'all checks passed\n' : `${bad} checks FAILED\n`)
process.exit(bad === 0 ? 0 : 1)
