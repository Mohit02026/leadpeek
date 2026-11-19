import { z } from 'zod'
import { DesignBrief, Facts, LedgerRowSchema, Teardown } from './types'
import type { TrailEntry } from './types'
import { blamed } from './build/checks'
import { copySource } from './build/copyCheck'
import { entry, makeEnv, page } from './build/env'
import type { Env } from './build/env'
import { phoneDisplay, phoneHref } from './build/facts'
import { floorPart } from './build/floor'
import { buildHero } from './build/heroStage'
import { buildSections } from './build/sectionStage'
import { callBar, PAGE_LEVEL } from './build/snippets'
import { socialKit } from './build/social'
import { makeSystem } from './build/system'
import type { BuildInput, BuildResult, HeroPart, Part } from './build/types'

// Card C4 (re-architected in R1): skill phases 6 and 7 unattended.
//   1 CODE  design system from the first reference's teardown; accent from the
//           brief, else the hero photo, else the teardown (never the old site)
//   2 AI    call 1: header + hero, measured and rebuilt (max 2) before the rest
//   3 AI    call 2: every remaining section composed in ONE reply with the hero
//           as context (a head/tail split only for very long maps); a failing
//           block gets one targeted rebuild with the rest of the page as context
//   4 CODE  one self-contained HTML page: tokens (light + dark), JSON-LD from Facts,
//           title/meta/H1, canonical, noindex, skip link, concept label, social
//           icon links, hotlinked photos, library interactions, reduced-motion path
// Replies are tagged text (<audit>, <block id>), not JSON (see build/llm.ts).
// In handoff mode a pending answer surfaces as HandoffPending or BuildPending.

export type { BuildInput, BuildResult } from './build/types'
export { BuildPending } from './build/types'
export { BUILDER_SYSTEM } from './build/systemPrompt'

const Input = z.object({ facts: Facts, brief: DesignBrief, ledger: z.array(LedgerRowSchema), teardowns: z.array(Teardown).min(1) }).passthrough()

// Interactions such as the sticky call bar live at the end of <body>, filled by code.
function pageLevelBar(env: Env): string | null {
  const wants = env.brief.sections.some(s => s.interaction && PAGE_LEVEL.has(s.interaction))
  const display = phoneDisplay(env.facts), href = phoneHref(env.facts)
  if (!wants || !display || !href) return null
  const contact = env.brief.sections.find(s => s.kind === 'contact')
  const label = env.facts.hours.length ? 'Hours and address' : 'Contact details'
  return callBar({ display, href }, contact?.id ?? null, label)
}

function order(env: Env, hero: HeroPart, sections: Part[]): Part[] {
  const all = [hero.header, hero.hero, ...sections]
  const pos = new Map(env.brief.sections.map((s, i) => [s.id, i]))
  return all.sort((a, b) => (pos.get(a.row.id) ?? -1) - (pos.get(b.row.id) ?? -1))
}

// A block that breaks kit lint only next to the others goes to the floor (one pass).
function finalPage(env: Env, hero: HeroPart, parts: Part[], trail: TrailEntry[]): string {
  const bar = pageLevelBar(env)
  let html = page(env, hero, parts, bar)
  const bad = blamed(html, parts)
  if (!bad.size) return html
  trail.push(entry(env, 'floor', `kit lint on the assembled page names ${[...bad].join(', ')}; floor version used`))
  const fixed = parts.map(p => (bad.has(p.row.id) ? floorPart(p.row, env.facts, []) : p))
  html = page(env, hero, fixed, bar)
  return html
}

export async function buildPage(input: BuildInput): Promise<BuildResult> {
  const parsed = Input.parse(input)
  const at = input.at ?? new Date().toISOString()
  const raw = { facts: parsed.facts, brief: parsed.brief, ledger: parsed.ledger, teardowns: parsed.teardowns, json: input.json, measure: input.measure, probe: input.probe }
  const sys = makeSystem(raw.facts, raw.brief, raw.teardowns, at, { lock: input.lockScheme })
  const env = makeEnv(raw, sys, at)
  const trail: TrailEntry[] = [...sys.trail, entry(env, 'decision', `copy validator: ${copySource()}`)]
  const hero = await buildHero(env, trail)
  const sections = await buildSections(env, hero, trail)
  const html = finalPage(env, hero, order(env, hero, sections), trail)
  trail.push(entry(env, 'decision', `page assembled: ${env.brief.sections.map(s => s.id).join(' > ')}`, { bytes: html.length, builderCalls: env.calls.n, socials: socialKit().source }))
  return { html, system: sys.system, trail }
}
