import fs from 'node:fs'
import type { UsageEntry } from './pitchJson'

// A hard spend limit for live model calls: PITCH_MAX_USD=<dollars>. Without it nothing changes.
// The check runs before each call, so the last call can overshoot by its own cost.

// US dollars per million tokens, [input, output]. An unknown model is priced like the dearest one.
const PRICES: Readonly<Record<string, readonly [number, number]>> = {
  'claude-fable-5-2': [8, 40],
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
}
const DEAREST: readonly [number, number] = [8, 40]

export class SpendCapExceeded extends Error {
  constructor(public readonly spent: number, public readonly cap: number) {
    super('spend cap reached: $' + spent.toFixed(2) + ' used of $' + cap.toFixed(2) + '; no further model calls')
    this.name = 'SpendCapExceeded'
  }
}

export const costOf = (e: Pick<UsageEntry, 'model' | 'inputTokens' | 'outputTokens'>): number => {
  const [i, o] = PRICES[e.model] ?? DEAREST
  return (e.inputTokens * i + e.outputTokens * o) / 1_000_000
}

// A run is several processes (concept, build, judge). When PITCH_USAGE_LOG is set, what earlier processes already wrote
// there counts toward the cap too, so one log file means one budget.
let prior: number | null = null
function priorUsd(): number {
  if (prior !== null) return prior
  const file = process.env.PITCH_USAGE_LOG
  if (!file || !fs.existsSync(file)) return (prior = 0)
  const sum = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).reduce((s, l) => s + Number((JSON.parse(l) as { usd?: number }).usd ?? 0), 0)
  return (prior = sum)
}

export const spentUsd = (entries: readonly UsageEntry[]): number => priorUsd() + entries.filter(e => !e.cached).reduce((s, e) => s + costOf(e), 0)

export const capUsd = (): number | null => {
  const n = Number(process.env.PITCH_MAX_USD)
  return Number.isFinite(n) && n > 0 ? n : null
}

let reporting = false

// Prints the total when the process ends, so a capped run always says what it spent.
function reportAtExit(entries: readonly UsageEntry[], cap: number): void {
  if (reporting) return
  reporting = true
  process.on('exit', () => {
    const live = entries.filter(e => !e.cached)
    const tin = live.reduce((s, e) => s + e.inputTokens, 0)
    const tout = live.reduce((s, e) => s + e.outputTokens, 0)
    process.stderr.write('[spend] $' + spentUsd(entries).toFixed(2) + ' of the $' + cap.toFixed(2) + ' cap, ' + live.length + ' live calls, ' + tin + ' tokens in, ' + tout + ' out\n')
  })
}

export function assertUnderCap(entries: readonly UsageEntry[]): void {
  const cap = capUsd()
  if (cap === null) return
  reportAtExit(entries, cap)
  const spent = spentUsd(entries)
  if (spent >= cap) throw new SpendCapExceeded(spent, cap)
}
