import type { z } from 'zod'
import { HandoffPending } from '../../ai/pitchJson'
import type { JsonOptions } from '../../ai/pitchJson'
import type { DesignBrief, DesignSystem, EvalFailure, Facts, LedgerRowSchema, SectionMapRow, Teardown, TrailEntry } from '../types'

// Shapes shared by the builder (card C4) and its helpers.

export type LedgerRow = z.infer<typeof LedgerRowSchema>
export type Row = SectionMapRow

export interface BuildInput {
  facts: Facts
  brief: DesignBrief
  ledger: LedgerRow[]
  // Teardowns of brief.references (any order); the first reference's teardown drives the system.
  teardowns: Teardown[]
  // The measure-fix loop (C5), injected by the orchestrator. Runs on the hero page.
  measure?: (html: string) => Promise<EvalFailure[]>
  // Optional render probe for the hero (photo share of the first screen, H1 fold),
  // injected by checks and the orchestrator; returns problems as plain sentences.
  probe?: (html: string) => Promise<string[]>
  json?: JsonOptions
  // Keep one colour scheme (the concept route); omitted means light and dark switch with the visitor setting.
  lockScheme?: boolean
  // Fixed timestamp for trail entries (golden runs); default now.
  at?: string
}

export interface BuildResult { html: string; system: DesignSystem; trail: TrailEntry[] }

// One block of markup plus the CSS that styles it (scoped to the block's id by code).
export interface Block { html: string; css: string }

// A built page part, after code normalised it.
export interface Part { row: Row; html: string; css: string; floor: boolean }

// The hero and header as built, plus page-level text the hero call decides.
export interface HeroPart { header: Part; hero: Part; title: string; meta: string; sharedCss: string }

// A problem found in one part; fed back to the builder on a rebuild.
export interface Issue { rowId: string; source: 'copy' | 'lint' | 'structure' | 'measure' | 'rubric' | 'audit' | 'probe' | 'format'; message: string }

// Several handoff requests written in one pass (sections are asked in parallel).
export class BuildPending extends HandoffPending {
  constructor(public readonly all: HandoffPending[]) {
    super(all[0].stage, all[0].id, all[0].requestPath, all[0].responsePath)
    this.name = 'BuildPending'
    this.message = `builder is waiting for ${all.length} handoff response(s): ${all.map(p => p.responsePath).join(', ')}`
  }
}
