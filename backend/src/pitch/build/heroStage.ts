import type { Facts, TrailEntry } from '../types'
import { auditIssues } from './audit'
import { copyIssues, heroRubricIssues, issueText, lintIssues, measureIssues, structureIssues } from './checks'
import { copyCheck } from './copyCheck'
import { ask, entry, page, toPart } from './env'
import type { Env } from './env'
import { phoneDisplay } from './facts'
import { floorPart } from './floor'
import { heroUser, retryUser } from './prompt'
import type { Reply } from './reply'
import type { HeroPart, Issue, Row } from './types'

// Call 1: HERO FIRST. The model writes header + hero and sets the page's
// identity; code builds a one-section page and measures it (audit, copy, kit
// lint, hero rubric items, injected measure loop and render probe). A failing
// hero is rebuilt at most twice before the rest of the page is composed.

export const HERO_REBUILDS = 2

function rows(env: Env): { header: Row; hero: Row } {
  const hero = env.brief.sections.find(s => s.kind === 'hero')
  if (!hero) throw new Error('DesignBrief has no hero row')
  const header = env.brief.sections.find(s => s.kind === 'header')
    ?? { id: 'header', kind: 'header' as const, referenceId: hero.referenceId, referenceMove: 'quiet header with the name and the call action', ledgerRows: [], facts: ['business.name', 'phone'] }
  return { header, hero }
}

const trade = (f: Facts): string => f.business.trade.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase())

// Deterministic page text when the builder's title or meta fails the copy check.
export function floorText(f: Facts): { title: string; meta: string } {
  const name = f.business.name.value
  const title = `${trade(f)} in ${f.business.city} | ${name}`
  const meta = [`${name}, ${f.business.trade.replace(/-/g, ' ')} in ${f.business.city}.`, phoneDisplay(f) ? `Call ${phoneDisplay(f)}.` : ''].join(' ').trim()
  return { title: title.length <= 60 ? title : name.slice(0, 60), meta: meta.slice(0, 155) }
}

const issue = (rowId: string, source: Issue['source'], message: string): Issue => ({ rowId, source, message })

function textIssues(env: Env, p: HeroPart): Issue[] {
  const out = copyCheck(`<p>${p.title}</p><p>${p.meta}</p>`, env.facts).map(i => issue(p.hero.row.id, 'copy', `title/meta ${i.kind}: "${i.text}" - ${i.message}`))
  if (p.title.length < 10 || p.title.length > 60) out.push(issue(p.hero.row.id, 'format', `page_title is ${p.title.length} characters (10 to 60)`))
  if (p.meta.length < 50 || p.meta.length > 155) out.push(issue(p.hero.row.id, 'format', `meta_description is ${p.meta.length} characters (50 to 155)`))
  return out
}

function fromReply(env: Env, r: Reply, rw: { header: Row; hero: Row }, trail: TrailEntry[]): { part: HeroPart; issues: Issue[] } | Issue[] {
  const hb = r.blocks.find(b => b.id === rw.header.id), xb = r.blocks.find(b => b.id === rw.hero.id)
  if (!hb || !xb) return [issue(rw.hero.id, 'format', `the reply needs <block id="${rw.header.id}"> and <block id="${rw.hero.id}">`)]
  const h = toPart(env, rw.header, hb, trail), x = toPart(env, rw.hero, xb, trail)
  const fallback = floorText(env.facts)
  const part: HeroPart = { header: h.part, hero: x.part, title: r.title ?? fallback.title, meta: r.meta ?? fallback.meta, sharedCss: r.sharedCss ?? '' }
  const issues = [...h.issues, ...x.issues].map(m => issue(rw.hero.id, 'structure', m))
  issues.push(...auditIssues(r.audit, env.facts, env.ledger).map(m => issue(rw.hero.id, 'audit', m)))
  return { part, issues }
}

// Photo-led hero: the hero photo must be in the hero (its size is the probe's job).
function photoIssues(env: Env, p: HeroPart): Issue[] {
  const photo = env.facts.photos.hero
  if (env.brief.tier !== 'A' || !photo || p.hero.html.includes(photo.url)) return []
  return [issue(p.hero.row.id, 'structure', `tier A: the hero must show the hero photo ${photo.url} large`)]
}

async function heroIssues(env: Env, p: HeroPart): Promise<Issue[]> {
  const html = page(env, p, [p.header, p.hero], null)
  const out = [...[p.header, p.hero].flatMap(x => [...copyIssues(x, env.facts), ...structureIssues(x)]), ...textIssues(env, p), ...photoIssues(env, p)]
  out.push(...lintIssues(html, p.hero.row.id), ...heroRubricIssues(html, p.hero.row.id))
  if (env.measure) out.push(...measureIssues(await env.measure(html), p.hero.row.id))
  if (env.probe) out.push(...(await env.probe(html)).map(m => issue(p.hero.row.id, 'probe', m)))
  return out
}

// After the last rebuild: blocks whose copy, lint or audit still fails go to the floor.
function settle(env: Env, best: { part: HeroPart; issues: Issue[] }, trail: TrailEntry[]): HeroPart {
  const hard = best.issues.filter(i => i.source === 'copy' || i.source === 'lint' || i.source === 'audit')
  if (!hard.length) {
    if (best.issues.length) trail.push(entry(env, 'obstacle', `hero ships with ${best.issues.length} open issue(s) after ${HERO_REBUILDS} rebuilds`, { issues: issueText(best.issues) }))
    return best.part
  }
  trail.push(entry(env, 'floor', 'header and hero replaced by the floor version: copy, audit or kit lint still failing', { issues: issueText(hard) }))
  const text = textIssues(env, best.part).length ? floorText(env.facts) : { title: best.part.title, meta: best.part.meta }
  return { ...best.part, ...text, header: floorPart(best.part.header.row, env.facts, []), hero: floorPart(best.part.hero.row, env.facts, []), sharedCss: '' }
}

type Best = { part: HeroPart; issues: Issue[] } | null

async function attempt(env: Env, prompt: string, rw: { header: Row; hero: Row }, trail: TrailEntry[]): Promise<{ text: string; got: Best; issues: Issue[] }> {
  const a = await ask(env, prompt)
  if ('error' in a) return { text: a.text, got: null, issues: [issue(rw.hero.id, 'format', a.error)] }
  const got = fromReply(env, a.reply, rw, trail)
  if (Array.isArray(got)) return { text: a.text, got: null, issues: got }
  const issues = [...got.issues, ...(await heroIssues(env, got.part))]
  return { text: a.text, got: { part: got.part, issues }, issues }
}

export async function buildHero(env: Env, trail: TrailEntry[]): Promise<HeroPart> {
  const rw = rows(env)
  const user = heroUser(env.ctx, rw.header, rw.hero)
  let prompt = user, best: Best = null
  for (let n = 0; n <= HERO_REBUILDS; n++) {
    const r = await attempt(env, prompt, rw, trail)
    trail.push(entry(env, 'round', `hero attempt ${n + 1}: ${r.issues.length} issue(s)`, { issues: issueText(r.issues) }))
    if (r.got && (!best || r.issues.length < best.issues.length)) best = r.got
    if (r.got && !r.issues.length) return r.got.part
    prompt = retryUser(user, r.text, issueText(r.issues))
  }
  if (!best) throw new Error('builder hero: no reply in the tagged format after all rebuilds')
  return settle(env, best, trail)
}
