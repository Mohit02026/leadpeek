export type SeoStatus = 'running' | 'complete' | 'partial' | 'failed'
export type Severity = 'critical' | 'warning' | 'info'

export interface SeoReportRow {
  id: string
  domain: string
  version: number
  business_type: string
  status: SeoStatus
  error: string | null
  template_id: string | null
  slug: string | null
  lead_id: string | null
  progress: string | null
  created_at: string
  completed_at: string | null
  // 1 = the old report (rendered by the old renderer), 2 = the 13-page report.
  report_version: number
  pdf_status: 'ready' | 'unavailable' | null
}

export interface SeoFinding {
  severity: Severity
  title: string
  type: string
  category: string
  count: number
  fix: string
  urls: string[]
}

export interface KeywordRow {
  keyword: string
  volume: number | null
  mapPosition: number | null
  organicRank: number | null
  winners: string[]
}

export interface SeoProfile {
  title: string
  categories: string[]
  rating: number | null
  reviews: number | null
  breakdown: Record<string, number>
  address: string
  phone: string
  website: string
  claimed: boolean
}

export interface SeoBacklinks {
  backlinks: number
  referringDomains: number
  rank: number | null
  topDomains: Array<{ domain: string; backlinks: number }>
}

export interface SeoNarrative {
  coverLines: string[]
  coverGold: string
  intro: string
  chips: string[]
  shortHeadline: string[]
  stats: Array<{ value: string; label: string; text: string; tone: 'good' | 'bad' }>
  fixToday: { title: string; text: string }
  working: string
  notWorking: string
  standHeadline: string[]
  standCallout: string
  websiteHeadline: string[]
  websiteIntro: string
  websiteCards: Array<{ kicker: string; title: string; text: string }>
  planIntro: string
  plan: Array<{ when: string; title: string; detail: string }>
  tracking: Array<{ what: string; today: string; target: string }>
  // Missing on reports stored before they were added.
  profileAdvice?: string
  planCloser?: string
  riskNote?: string
  needs?: string
}

export interface SeoReportData {
  domain: string
  targetUrl: string
  businessType: string
  businessName: string
  city: string
  generatedAt: string
  pagesCrawled: number
  counts: Record<Severity, number>
  findings: SeoFinding[]
  notes: string[]
  keywords: KeywordRow[]
  profile: SeoProfile | null
  backlinks: SeoBacklinks | null
  ranked: Array<{ keyword: string; rank: number; volume: number }>
  narrative: SeoNarrative
}

export interface SeoReportDetail extends SeoReportRow {
  report: SeoReportData | null
  previewUrl: string | null
  pdf_note: string | null
  narrative_source: 'ai' | 'handoff' | 'template' | null
  run_max_calls: number | null
  run_calls_used: number | null
  // Google's categories for the focus location (13-page reports), and whether a typed sector is not among them.
  profileCategories: string[]
  sectorDiffers: boolean
}

// 13-page report: the estimate shown before a run, and the progress of a run.
export interface RunPlanStep { stage: string; tool: string; calls: number; credits: number | null; note: string }

export interface RunCallPlan {
  steps: RunPlanStep[]
  totalCalls: number
  creditsStated: number
  notStated: string[]
  maxCalls: number | null
  warnings: string[]
}

// What the server will read a typed city as. 'ambiguous' lists the states that share the name; 'none' means no city was typed.
export interface CityReading {
  typed: string
  status: 'exact' | 'fuzzy' | 'ambiguous' | 'unknown' | 'none'
  place?: string
  states?: string[]
  note?: string
}

// One place from Google's list. `label` is the display text; `googleName` and `googleCode` identify the place to the server.
export interface GoogleSuggestion {
  label: string
  city: string
  region: string
  county: string | null
  googleName: string
  googleCode: number
  type: string
}

// The Google place a location was picked from. Only a pick sends it; a typed city has none.
export interface GooglePick { name: string; code: number }

export interface RunEstimate {
  estimateId: string
  planHash: string
  expiresAt: string
  businessType: string
  maxCalls: number
  serverMaxCalls: number
  config: { company: { name: string; url: string }; locations: Array<{ city?: string; address?: string; phone?: string }> }
  plan: RunCallPlan
  // Absent on an estimate made by an older server.
  cityReadings?: CityReading[]
}

export type RunStageState = 'pending' | 'running' | 'done' | 'unavailable' | 'skipped' | 'waiting'

// The check a running report waits on before it buys anything (fit and spelling). `fixes` are offers, never applied unless accepted.
export interface ReviewQuestion {
  fit: 'yes' | 'maybe' | 'no'
  reason: string
  fixes: Array<{ typed: string; suggestion: string }>
  source: 'ai' | 'wordlist'
  typedType: string
  typedServices: string[]
  businessName: string
  google: Array<{ title: string | null; categories: string[] }>
}

export type ReviewAnswer =
  | { choice: 'typed'; type: string; services: string[]; fresh?: boolean }
  | { choice: 'google'; fresh?: boolean }
  | { choice: 'cancel' }

// The search terms a running report will buy volume for. `primaries` are Google's main category words for the business.
export interface TermRow { term: string; volume: number | null; primary: boolean; suggested: boolean }

export interface TermsQuestion {
  kind: 'terms'
  businessName: string
  terms: TermRow[]
  primaries: string[]
  typedServices: string[]
  warning: string | null
}

export type TermsAnswer =
  | { choice: 'suggested' }
  | { choice: 'terms'; terms: string[] }
  | { choice: 'cancel' }

export const isTermsQuestion = (q: ReviewQuestion | TermsQuestion): q is TermsQuestion => 'kind' in q && q.kind === 'terms'

export interface RunStatus {
  id: string
  status: SeoStatus
  error: string | null
  stages: Array<{ stage: string; state: RunStageState; detail: string }>
  callsUsed: number
  maxCalls: number | null
  pdfStatus: 'ready' | 'unavailable' | null
  pdfNote: string | null
  narrativeSource: 'ai' | 'handoff' | 'template' | null
  createdAt: string
  // Absent on an older server; null when the run is not waiting for an answer.
  review?: ReviewQuestion | TermsQuestion | null
}

export interface RunEstimateInput {
  leadId?: string
  url: string
  businessName: string
  businessType: string
  locations: Array<{ city: string; region: string; address: string; phone: string; profileUrl: string; google?: GooglePick }>
  services: string[]
  maxCalls?: number
  fresh?: boolean
}

export interface SeoTemplate {
  id: string
  name: string
  description: string
}

// Fixed templates only for now; generated templates will be added later.
export const SEO_TEMPLATES: SeoTemplate[] = [
  { id: 'standard', name: 'Standard report', description: 'Neutral page with a summary, findings and a step-by-step plan.' },
]

// GET /seo/health: one line per paid service the report run depends on.
export type ServiceState = 'ok' | 'empty' | 'down'
export interface ServiceHealth { service: 'anthropic' | 'openseo' | 'apify'; label: string; state: ServiceState; message: string }
export interface HealthResult { ok: boolean; checkedAt: string; services: ServiceHealth[] }
