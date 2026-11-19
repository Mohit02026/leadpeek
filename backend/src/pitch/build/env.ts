import type { JsonOptions } from '../../ai/pitchJson'
import type { DesignBrief, EvalFailure, Facts, Teardown, TrailEntry } from '../types'
import { clientUrls, digits, normaliseUrl, photos } from './facts'
import type { PhotoRef } from './facts'
import type { FragmentRules } from './fragment'
import { normalise } from './fragment'
import { askText } from './llm'
import type { PromptCtx } from './promptViews'
import { parseReply, ReplyFormatError } from './reply'
import type { Reply } from './reply'
import { scopeCss } from './scopeCss'
import { BUILDER_SYSTEM } from './systemPrompt'
import type { SystemBuild } from './system'
import { bodyIndex, tokenTable } from './system'
import { assemble, baseCss } from './assemble'
import type { Block, LedgerRow, Part, Row } from './types'

// Everything one build run shares, plus the small operations every stage uses.

export const STAGE = 'builder'

export interface Env {
  facts: Facts
  brief: DesignBrief
  ledger: LedgerRow[]
  sys: SystemBuild
  rules: FragmentRules
  ctx: PromptCtx
  json?: JsonOptions
  measure?: (html: string) => Promise<EvalFailure[]>
  probe?: (html: string) => Promise<string[]>
  at: string
  // Model calls made by this build (the target is 2 per page plus repairs).
  calls: { n: number }
}

export interface EnvInput { facts: Facts; brief: DesignBrief; ledger: LedgerRow[]; teardowns: Teardown[]; json?: JsonOptions; measure?: (html: string) => Promise<EvalFailure[]>; probe?: (html: string) => Promise<string[]> }

function logoRefs(brief: DesignBrief, facts: Facts): PhotoRef[] {
  return brief.sections.filter(s => s.kind === 'header').flatMap(s => s.photoUrls ?? [])
    .map(url => ({ url, alt: facts.business.name.value, width: null, height: null, focal: '50 50', role: 'supporting' as const }))
}

export function makeEnv(input: EnvInput, sys: SystemBuild, at: string): Env {
  const { facts, brief, ledger } = input
  const phoneDigits = [facts.phone, ...facts.otherPhones].map(p => digits(p?.value ?? '').slice(-10)).filter(Boolean)
  const rules: FragmentRules = {
    allowed: new Set(clientUrls(facts, ledger).map(normaliseUrl)),
    phoneDigits,
    // The brief may hand the header the client's logo file; it is the one image that is not a verified photo.
    photos: new Map([...photos(facts), ...logoRefs(brief, facts)].map(p => [p.url, p])),
    socials: facts.socials.map(s => s.value),
  }
  const ctx: PromptCtx = { facts, brief, ledger, teardowns: input.teardowns, tokens: tokenTable(sys), base: baseCss(bodyIndex(sys.system)) }
  return { facts, brief, ledger, sys, rules, ctx, at, json: input.json, measure: input.measure, probe: input.probe, calls: { n: 0 } }
}

export const entry = (env: Env, kind: TrailEntry['kind'], message: string, data?: Record<string, unknown>): TrailEntry =>
  ({ stage: STAGE, at: env.at, kind, message, ...(data ? { data } : {}) })

export type Asked = { text: string; reply: Reply } | { text: string; error: string }

// One builder call; a reply that is not in the tagged format comes back as an
// error the stage feeds into its rebuild (a pending handoff still throws).
export async function ask(env: Env, user: string): Promise<Asked> {
  const text = await askText(STAGE, BUILDER_SYSTEM, user, env.json)
  env.calls.n++
  try { return { text, reply: parseReply(text) } } catch (e) {
    if (e instanceof ReplyFormatError) return { text, error: e.message }
    throw e
  }
}

// Builder block -> page part: normalised markup, CSS scoped to the block id.
export function toPart(env: Env, row: Row, block: Block, trail: TrailEntry[]): { part: Part; issues: string[] } {
  const n = normalise(block.html, row, env.rules)
  const s = scopeCss(block.css, row.id, new Set(env.rules.photos.keys()))
  const dropped = [...n.dropped, ...s.dropped]
  if (dropped.length) trail.push(entry(env, 'drop', `${row.id}: removed ${dropped.length} item(s) from the builder's block`, { dropped }))
  return { part: { row, html: n.html, css: s.css, floor: false }, issues: n.issues }
}

export interface PageText { title: string; meta: string; sharedCss: string }

export function page(env: Env, text: PageText, parts: Part[], callBar: string | null): string {
  return assemble({
    facts: env.facts, title: text.title, meta: text.meta, tokensCss: env.sys.tokensCss, fontsHref: env.sys.fontsHref,
    bodySize: bodyIndex(env.sys.system), sharedCss: text.sharedCss, sizeSteps: env.sys.system.sizes.length, parts, callBar,
    ...(process.env.PITCH_MOTION === '1' ? { motion: true } : {}),
  })
}
