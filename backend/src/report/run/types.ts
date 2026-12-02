import type { JsonOptions } from '../../ai/provider'
import type { Getter } from '../collect/website/http'
import type { LinkOpener } from '../collect/website/types'
import type { ActorRunner } from '../collect/website/apify'
import type { ReportData, Unavailable } from '../types'
import type { CallCache } from './callCache'
import type { RunSession } from './session'
import type { CallRecord } from './runStore'
import type { ReviewHook } from './reviewStep'

// Shared types of the report run (card R3.2).

// The fixed stage list the progress callback reports on, in the order a run starts them.
export const STAGES = ['locations', 'review', 'treatments', 'standing', 'grids', 'aiCheck', 'otherNames', 'backlinks', 'volumes', 'profiles', 'siteAudit', 'website', 'derive', 'narrative', 'render'] as const
export type StageName = (typeof STAGES)[number]
export type StageState = 'running' | 'done' | 'unavailable' | 'skipped' | 'waiting'
export interface Progress { stage: StageName; state: StageState; detail: string }

export interface RunOptions {
  session: RunSession
  runDir: string
  onProgress?: (p: Progress) => void
  // Narrative stage: JSON mode (handoff by default for local runs), cache and handoff folders default to the run folder.
  narrative?: JsonOptions
  // 'template': write the narrative from the report's fixed wording with no model call (also set for every run by REPORT_NARRATIVE=template).
  narrativeMode?: 'ai' | 'template'
  // Tests: a fake HTTP getter and link opener keep the website stage and the service lookup off the network.
  get?: Getter
  openLinks?: LinkOpener | null
  // Tests: replaces the DNS check of the website and audit stages (no lookup), and the wait between audit polls.
  isPublic?: (host: string) => Promise<boolean>
  auditSleep?: (ms: number) => Promise<void>  // also the wait between rank grid polls
  // Answers kept from earlier runs for the paid Apify reads (website crawl, Maps search); same store as the OpenSEO call cache.
  apifyCache?: CallCache
  // Tests: a fake hosted (Apify) site reader; the website stage then reads only through it.
  apifyRun?: ActorRunner
  // The review step (reviewStep.ts). Absent: no check and no question (the command-line run, tests).
  review?: ReviewHook
  // Skip the HTML, PDF and PNG output (tests that only compare data).
  skipRender?: boolean
  // ISO date (YYYY-MM-DD) of the run; default: the date in run.json, else today.
  runDate?: string
}

export type Page = number
export interface Note { page: Page; text: string }

// The measured sections a run holds once collection has ended, before anything is derived from them. Absent keys were not reached.
export type CollectedSections = Partial<Pick<ReportData, 'standing' | 'grids' | 'otherNames' | 'profiles' | 'backlinks' | 'volumes' | 'aiCheck' | 'website'>>

// `collected` is set on a failed or invalid run that got as far as collecting, so the server can keep what was paid for.
export type RunOutcome =
  | { status: 'complete'; data: ReportData; html: string; pdf: Buffer; runDir: string; calls: CallRecord[]; warnings: string[]; issues: string[] }
  | { status: 'narrative-pending'; runDir: string; requestPath: string; responsePath: string; calls: CallRecord[]; warnings: string[] }
  | { status: 'invalid'; runDir: string; issues: string[]; calls: CallRecord[]; warnings: string[]; collected?: CollectedSections }
  | { status: 'failed'; runDir: string; reason: string; calls: CallRecord[]; warnings: string[]; collected?: CollectedSections }

export const gone = (reason: string): Unavailable => ({ status: 'unavailable', reason })

const COLLECTED_KEYS = ['standing', 'grids', 'otherNames', 'profiles', 'backlinks', 'volumes', 'aiCheck', 'website'] as const

// The measured sections of whatever a run holds when it ends (the sections, the assembled body or the full data); undefined when it holds none.
export function collectedOf(from: unknown): CollectedSections | undefined {
  if (!from || typeof from !== 'object') return undefined
  const have = from as Record<string, unknown>
  const found = COLLECTED_KEYS.flatMap(k => (have[k] === undefined ? [] : [[k, have[k]] as const]))
  return found.length ? (Object.fromEntries(found) as CollectedSections) : undefined
}
