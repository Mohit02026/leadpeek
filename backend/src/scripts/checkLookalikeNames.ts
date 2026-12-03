import type { CollectContext } from '../report/collect/context'
import { stamp } from '../report/collect/context'
import { buildBacklinks, brandNames, cutSentence, cleanName, isFailure, namesInAnswer, ownDomainLabel, type ParsedBacklinks, type ReferringDomain } from '../report/collect/backlinks'
import { buildOtherNames, type AiAnswerInput, type Discovery } from '../report/collect/otherNames'
import { isOk } from '../report/types'
import { check, fails, glowContext } from './checkBacklinks'
import { out } from './checkLocations'

// Usage: npx ts-node --transpile-only src/scripts/checkLookalikeNames.ts
// Offline. Two regressions seen on the Newtown replay once the company name became the Google profile title:
//  1. a lookalike domain that resembles the client's domain but not its (longer) name is still a lookalike;
//  2. an AI answer sentence that runs on into a name ("Newtown Termite & Pest Control. It has ...") is cut
//     at the sentence end, so it is the client's own name, not another business.
// Abbreviations ending in a dot ("Inc.", "Co.") must keep their names whole.

const NEWTOWN = 'Newtown Termite & Pest Control'
const NEWTOWN_DOMAIN = 'newtownpestcontrol.com'
const link = (domain: string, links: number): ReferringDomain => ({ domain, links, rank: null, spam: null, since: null })

function newtownContext(base: CollectContext): CollectContext {
  return { ...base, company: { ...base.company, name: NEWTOWN, domain: NEWTOWN_DOMAIN } }
}

function sentenceRules(): void {
  check(cutSentence(`${NEWTOWN}. It has`) === NEWTOWN, 'cutSentence: a sentence after the name ends the name')
  check(cutSentence(`${NEWTOWN}. It`) === NEWTOWN, 'cutSentence: a single-word sentence after the name ends the name')
  check(cutSentence(NEWTOWN) === NEWTOWN, 'cutSentence: a name with no sentence break is unchanged')
  check(cutSentence(`${NEWTOWN}.`) === `${NEWTOWN}.`, 'cutSentence: a trailing full stop alone is kept (the caller trims it)')
  check(cutSentence("Todd's Pest Control Service Inc.") === "Todd's Pest Control Service Inc.", "cutSentence: \"Todd's Pest Control Service Inc.\" stays intact")
  check(cutSentence("Todd's Pest Control Inc. Dallas") === "Todd's Pest Control Inc. Dallas", 'cutSentence: "Inc." in the middle of a name does not cut it')
  check(cutSentence('Acme Plumbing Co. Houston') === 'Acme Plumbing Co. Houston', 'cutSentence: "Co." in the middle of a name does not cut it')
  check(cleanName(`${NEWTOWN}. It has served Newtown since 1998`) === NEWTOWN, 'cleanName: sentence bleed is cut from a SERP title')
  check(cleanName("Todd's Pest Control Service Inc.") === "Todd's Pest Control Service Inc.", 'cleanName: "Inc." name stays intact')
  const answer = `Several firms serve the area. ${NEWTOWN}. It has been operating since 1998 and is rated highly.`
  const names = namesInAnswer(answer, 'newtown')
  check(names.length === 1 && names[0] === NEWTOWN, `namesInAnswer: the answer sentence is not part of the name (got ${JSON.stringify(names)})`)
  check(namesInAnswer('Acme Plumbing Co. Dallas is good', 'acme').includes('Acme Plumbing Co. Dallas'), 'namesInAnswer: "Co." inside a name stays whole')
}

function ownDomainRules(): void {
  check(ownDomainLabel(NEWTOWN_DOMAIN) === 'newtownpestcontrol', 'ownDomainLabel: the registrable label of the client domain')
  check(ownDomainLabel('www.book.glowmedspa.co.uk') === 'glowmedspa', 'ownDomainLabel: subdomain and two-part suffix removed')
}

function lookalikeDomainCheck(ctx: CollectContext): void {
  const parsed: ParsedBacklinks = {
    referringDomains: 4, totalLinks: 40, authorityScore: 20, domainsRead: true, droppedRows: 0,
    domains: [link('homeadvisor.com', 30), link('nepapestcontrol.com', 3), link('newtownpestcontrol.net', 2), link('texasmoldhelp.com', 5)],
  }
  const section = buildBacklinks(parsed, stamp(ctx, 'get_backlinks_overview', NEWTOWN_DOMAIN), brandNames(ctx), ctx)
  check(!isFailure(section) && section.lookalikeDomain?.domain === 'nepapestcontrol.com', 'backlinks: nepapestcontrol.com (3 links) found as the lookalike of the client domain')
  check(!isFailure(section) && section.lookalikeDomain?.links === 3, 'backlinks: lookalike carries its link count')
  const onlyOwn = buildBacklinks({ ...parsed, domains: [link('homeadvisor.com', 30), link('texasmoldhelp.com', 5)] }, stamp(ctx, 'get_backlinks_overview', NEWTOWN_DOMAIN), brandNames(ctx), ctx)
  check(!isFailure(onlyOwn) && onlyOwn.lookalikeDomain === null, 'backlinks: no lookalike when no domain resembles the client name or domain')
}

function otherNamesChecks(ctx: CollectContext): void {
  const base: Discovery = { doors: [], serps: [], profiles: [] }
  const answer: AiAnswerInput = {
    assistant: 'ChatGPT', locationId: ctx.locations[0]?.id, prompt: 'pest control near me',
    text: `Newtown Termite & Pest Control. It has a long record of local service. Other firms also exist.`,
  }
  const withAnswer = buildOtherNames(base, ctx, { aiAnswers: [answer] })
  check(isOk(withAnswer) && !withAnswer.items.some(i => i.name.includes('. It')), 'otherNames: no item carries the ". It" sentence bleed')
  check(isOk(withAnswer) && !withAnswer.items.some(i => i.name === NEWTOWN), 'otherNames: the client own name in an AI answer is not a different business')

  const withDomains = buildOtherNames(base, ctx, { referringDomains: [link('nepapestcontrol.com', 3)] })
  const hit = isOk(withDomains) ? withDomains.items.find(i => i.name === 'nepapestcontrol.com') : undefined
  check(hit?.kind === 'different-business', 'otherNames: referring domain nepapestcontrol.com is a different-business item')
  check(isOk(withDomains) && !withDomains.items.some(i => i.name === NEWTOWN_DOMAIN), 'otherNames: the client own domain is never an item')
}

async function main(): Promise<number> {
  const base = await glowContext({ callStructured: () => Promise.reject(new Error('offline')) })
  const ctx = newtownContext(base)
  out('== sentence cut and own-name rules')
  sentenceRules()
  ownDomainRules()
  out('\n== lookalike domain against the client domain label')
  lookalikeDomainCheck(ctx)
  out('\n== other names: sentence bleed and referring domain lookalike')
  otherNamesChecks(ctx)
  out(fails.length ? `\nFAIL ${fails.length} check(s): ${fails.join('; ')}` : '\nPASS all checks')
  return fails.length ? 1 : 0
}

main().then(code => process.exit(code)).catch((e: unknown) => { out(`FAIL ${e instanceof Error ? e.stack ?? e.message : String(e)}`); process.exit(1) })
