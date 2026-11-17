import { HandoffPending } from '../../ai/pitchJson'
import type { TrailEntry } from '../types'
import { auditIssues } from './audit'
import { copyIssues, issueText, lintIssues, structureIssues } from './checks'
import { fallbackText } from './copyCheck'
import { ask, entry, page, toPart } from './env'
import type { Env } from './env'
import { floorPart } from './floor'
import { fixUser, restUser, retryUser } from './prompt'
import type { HeroSoFar } from './prompt'
import type { Reply } from './reply'
import { BuildPending } from './types'
import type { HeroPart, Issue, Part, Row } from './types'

// Call 2: the rest of the page COMPOSED IN ONE PASS. Every remaining section
// map row is written in one reply, with the accepted header + hero and the whole
// map as context, so the model sets one rhythm instead of restarting per section.
// A very long map is split into a head and a tail call (the tail sees the head).
// Each block is then checked on a probe page; a failing block gets one targeted
// rebuild (that block only, the rest of the page as context), then the floor.

export const ONE_CALL_MAX_ROWS = 9

const issue = (rowId: string, source: Issue['source'], message: string): Issue => ({ rowId, source, message })

function chunks(rows: Row[]): Row[][] {
  if (rows.length <= ONE_CALL_MAX_ROWS) return [rows]
  const half = Math.ceil(rows.length / 2)
  return [rows.slice(0, half), rows.slice(half)]
}

function check(env: Env, hero: HeroPart, part: Part, norm: string[]): Issue[] {
  const probe = page(env, hero, [hero.header, hero.hero, part], null)
  return [...norm.map(m => issue(part.row.id, 'structure', m)), ...copyIssues(part, env.facts), ...structureIssues(part), ...lintIssues(probe, part.row.id)]
}

// Audit lines are checked against Facts and blamed on the block whose text carries them.
function auditFor(env: Env, r: Reply, parts: Part[]): Issue[] {
  const bad = auditIssues(r.audit, env.facts, env.ledger)
  return bad.flatMap(m => {
    const quoted = /"([^"]+)"/.exec(m)?.[1] ?? ''
    const owner = parts.find(p => quoted && p.html.includes(quoted))
    return owner ? [issue(owner.row.id, 'audit', m)] : []
  })
}

interface Checked { parts: Map<string, Part>; issues: Map<string, Issue[]> }

function checkReply(env: Env, hero: HeroPart, rows: Row[], r: Reply, trail: TrailEntry[]): Checked {
  const parts = new Map<string, Part>(), issues = new Map<string, Issue[]>()
  for (const row of rows) {
    const b = r.blocks.find(x => x.id === row.id)
    if (!b) { issues.set(row.id, [issue(row.id, 'format', `the reply had no <block id="${row.id}">`)]); continue }
    const got = toPart(env, row, b, trail)
    parts.set(row.id, got.part)
    issues.set(row.id, check(env, hero, got.part, got.issues))
  }
  for (const i of auditFor(env, r, [...parts.values()])) issues.get(i.rowId)?.push(i)
  return { parts, issues }
}

async function composeChunk(env: Env, hero: HeroPart, rows: Row[], soFar: HeroSoFar, trail: TrailEntry[]): Promise<Checked> {
  const user = restUser(env.ctx, rows, soFar)
  let a = await ask(env, user)
  if ('error' in a) {
    trail.push(entry(env, 'round', `composition reply not in the tagged format; asked again: ${a.error}`))
    a = await ask(env, retryUser(user, a.text, [a.error]))
  }
  if ('error' in a) return { parts: new Map(), issues: new Map(rows.map(r => [r.id, [issue(r.id, 'format', 'error' in a ? a.error : '')]])) }
  trail.push(entry(env, 'decision', `composed ${rows.length} section(s) in one call: ${a.reply.notes.slice(0, 300)}`))
  return checkReply(env, hero, rows, a.reply, trail)
}

const soFarOf = (hero: HeroPart, extra: Part[]): HeroSoFar =>
  ({ html: [hero.header, hero.hero, ...extra].map(p => p.html).join('\n'), css: [hero.header, hero.hero, ...extra].map(p => p.css).join('\n'), sharedCss: hero.sharedCss })

async function compose(env: Env, hero: HeroPart, rows: Row[], trail: TrailEntry[]): Promise<Checked> {
  const all: Checked = { parts: new Map(), issues: new Map() }
  for (const c of chunks(rows)) {
    const got = await composeChunk(env, hero, c, soFarOf(hero, [...all.parts.values()]), trail)
    got.parts.forEach((v, k) => all.parts.set(k, v))
    got.issues.forEach((v, k) => all.issues.set(k, v))
  }
  return all
}

// The page as it stands, the failing block marked, for a targeted rebuild.
function pageSoFar(hero: HeroPart, rows: Row[], parts: Map<string, Part>, failing: string): string {
  const html = [hero.header, hero.hero, ...rows.map(r => parts.get(r.id)).filter((p): p is Part => !!p)].map(p =>
    p.row.id === failing ? p.html.replace(/^<(\w+)/, '<$1 data-rebuild="true"') : p.html).join('\n')
  const css = [hero.sharedCss, hero.header.css, hero.hero.css, ...[...parts.values()].filter(p => p.row.id !== failing).map(p => p.css)].join('\n')
  return `${html}\n<style>\n${css}\n</style>`
}

async function fixOne(env: Env, hero: HeroPart, rows: Row[], c: Checked, row: Row): Promise<{ part: Part; trail: TrailEntry[] }> {
  const trail: TrailEntry[] = []
  const issues = issueText(c.issues.get(row.id) ?? [])
  trail.push(entry(env, 'round', `${row.id}: ${issues.length} issue(s); targeted rebuild of this block`, { issues }))
  const a = await ask(env, fixUser(env.ctx, row, pageSoFar(hero, rows, c.parts, row.id), issues))
  const b = 'reply' in a ? a.reply.blocks.find(x => x.id === row.id) : undefined
  if (b && 'reply' in a) {
    const got = toPart(env, row, b, trail)
    const left = [...check(env, hero, got.part, got.issues), ...auditFor(env, a.reply, [got.part])]
    if (!left.length) return { part: got.part, trail }
    trail.push(entry(env, 'floor', `${row.id}: still ${left.length} issue(s) after the targeted rebuild; floor version used`, { issues: issueText(left) }))
  } else trail.push(entry(env, 'floor', `${row.id}: targeted rebuild gave no block; floor version used`))
  return { part: floorPart(row, env.facts, fallbackText(env.facts)), trail }
}

const isPending = (r: PromiseSettledResult<unknown>): r is PromiseRejectedResult => r.status === 'rejected' && r.reason instanceof HandoffPending

async function fixAll(env: Env, hero: HeroPart, rows: Row[], c: Checked, bad: Row[], trail: TrailEntry[]): Promise<Map<string, Part>> {
  const settled = await Promise.allSettled(bad.map(r => fixOne(env, hero, rows, c, r)))
  const pending = settled.filter(isPending).map(r => r.reason as HandoffPending)
  if (pending.length) throw new BuildPending(pending)
  const failed = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected')
  if (failed) throw failed.reason
  const out = new Map<string, Part>()
  settled.forEach((r, i) => { if (r.status === 'fulfilled') { out.set(bad[i].id, r.value.part); trail.push(...r.value.trail) } })
  return out
}

export async function buildSections(env: Env, hero: HeroPart, trail: TrailEntry[]): Promise<Part[]> {
  const rows = env.brief.sections.filter(s => s.kind !== 'header' && s.kind !== 'hero')
  const c = await compose(env, hero, rows, trail)
  const bad = rows.filter(r => (c.issues.get(r.id) ?? []).length > 0)
  const fixed = bad.length ? await fixAll(env, hero, rows, c, bad, trail) : new Map<string, Part>()
  return rows.map(r => fixed.get(r.id) ?? c.parts.get(r.id) ?? floorPart(r, env.facts, fallbackText(env.facts)))
}
