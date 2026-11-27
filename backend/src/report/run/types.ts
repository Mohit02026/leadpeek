import type { JsonOptions } from '../../ai/provider'
import type { Getter } from '../collect/website/http'
import type { LinkOpener } from '../collect/website/types'
import type { ActorRunner } from '../collect/website/apify'
import type { ReportData, Unavailable } from '../types'
import type { CallCache } from './callCache'
import type { RunSession } from './session'
import type { CallRecord } from './runStore'

// Shared types of the report run (card R3.2).

// The fixed stage list the progress callback reports on, in the order a run starts them.
export const STAGES = ['locations', 'treatments', 'standing', 'grids', 'aiCheck', 'otherNames', 'backlinks', 'volumes', 'profiles', 'siteAudit', 'website', 'derive', 'narrative', 'render'] as const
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
  // Skip the HTML, PDF and PNG output (tests that only compare data).
  skipRender?: boolean
  // ISO date (YYYY-MM-DD) of the run; default: the date in run.json, else today.
  runDate?: string
}

export type Page = number
export interface Note { page: Page; text: string }

export type RunOutcome =
  | { status: 'complete'; data: ReportData; html: string; pdf: Buffer; runDir: string; calls: CallRecord[]; warnings: string[]; issues: string[] }
  | { status: 'narrative-pending'; runDir: string; requestPath: string; responsePath: string; calls: CallRecord[]; warnings: string[] }
  | { status: 'invalid'; runDir: string; issues: string[]; calls: CallRecord[]; warnings: string[] }
  | { status: 'failed'; runDir: string; reason: string; calls: CallRecord[]; warnings: string[] }

export const gone = (reason: string): Unavailable => ({ status: 'unavailable', reason })
