import { useState } from 'react'
import type { CityReading, RunEstimate } from '../lib/seoTypes'

// The confirm step before a report run. The server only starts a run from the estimate shown here.

interface Props {
  estimate: RunEstimate
  websiteOnly: boolean
  // Set when the last "Check services" found OpenSEO or Apify unusable: the run would fail, so Start stays off.
  blocked: string
  busy: boolean
  error: string
  onRecalculate: (maxCalls: number) => void
  onConfirm: () => void
  onClose: () => void
}

type Steps = RunEstimate['plan']['steps']

const STAGE_LABELS: Array<[string, string]> = [
  ['locations', 'Google profiles and reviews'],
  ['treatments', 'The searches to check'],
  ['standing', 'Map rankings at each front door and city search results'],
  ['grids', 'Map rank grids'],
  ['aiCheck', 'AI assistant answers (ChatGPT, Perplexity, Gemini, Claude)'],
  ['otherNames', 'Other names and listings at your address'],
  ['backlinks', 'Backlinks'],
  ['volumes', 'Monthly search volumes'],
  ['profiles', 'Google profile comparison'],
  ['siteAudit', 'Site audit (reused when it is less than 4 days old)'],
  ['website', 'Website check'],
]

// Fixed label order so the list reads the same for every plan; unknown stages are skipped.
function checkLabels(steps: Steps): string[] {
  const present = new Set(steps.filter(s => s.calls > 0).map(s => s.stage))
  return STAGE_LABELS.filter(([stage]) => present.has(stage)).map(([, label]) => label)
}

interface LimitProps {
  estimate: RunEstimate
  busy: boolean
  onRecalculate: (maxCalls: number) => void
}

function LimitControl({ estimate, busy, onRecalculate }: LimitProps) {
  const [limit, setLimit] = useState(String(estimate.maxCalls))
  const value = Number(limit)
  const valid = Number.isInteger(value) && value >= 10 && value <= estimate.serverMaxCalls
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="text-xs font-semibold text-slate-500" htmlFor="seo-limit">Limit</label>
      <input id="seo-limit" type="number" min={10} max={estimate.serverMaxCalls} value={limit} onChange={e => setLimit(e.target.value)}
        className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-sky-500/30" />
      <button type="button" disabled={!valid || busy || value === estimate.maxCalls} onClick={() => onRecalculate(value)}
        className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40">Update estimate</button>
      <span className="text-xs text-slate-400">The server allows at most {estimate.serverMaxCalls} lookups.</span>
    </div>
  )
}

// One line per location that has a city. A name shared by several states is a warning, not a block: the run still works.
function CityLines({ readings }: { readings: CityReading[] }) {
  const shown = readings.map((r, i) => ({ r, i })).filter(({ r }) => r.status !== 'none')
  if (!shown.length) return null
  return (
    <div className="space-y-1.5">
      {shown.map(({ r, i }) => {
        const prefix = readings.length > 1 ? `Location ${i + 1}: ` : ''
        const text = r.note ?? (r.status === 'unknown' ? `Searching in: ${r.typed} (used as typed)` : `Searching in: ${r.place ?? r.typed}`)
        return r.status === 'ambiguous'
          ? <p key={i} className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{prefix}{text}</p>
          : <p key={i} className="text-xs text-slate-600">{prefix}{text}</p>
      })}
    </div>
  )
}

export default function SeoEstimateDialog({ estimate, websiteOnly, blocked, busy, error, onRecalculate, onConfirm, onClose }: Props) {
  const { plan } = estimate
  const hasPaidStep = plan.steps.some(s => s.note.includes('PAID'))
  const labels = checkLabels(plan.steps)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Report estimate">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Run this report?</h2>
            <p className="text-xs text-slate-500">{estimate.config.company.name} · {estimate.config.company.url}</p>
          </div>
          <button onClick={onClose} disabled={busy} aria-label="Close" className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600">✕</button>
        </div>
        <div className="space-y-4 overflow-y-auto px-6 py-4">
          {estimate.businessType ? <p className="text-xs text-slate-500">Business type: {estimate.businessType}</p> : null}
          <CityLines readings={estimate.cityReadings ?? []} />
          <div className="space-y-2 text-sm text-slate-700">
            <p>This will make about {plan.totalCalls} data lookups and stop at {estimate.maxCalls} at most.</p>
            <p>It usually takes 5 to 15 minutes.</p>
            <p className="text-xs text-slate-500">Uses OpenSEO credits. OpenSEO doesn't show the exact amount.</p>
          </div>
          {hasPaidStep && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              If there is no site audit from the last 4 days, a new one is run. That one costs extra.
            </p>
          )}
          {plan.warnings.map(w => <p key={w} className="text-xs text-amber-700">{w}</p>)}
          <details className="rounded-xl border border-slate-100 px-4 py-3 text-sm text-slate-700">
            <summary className="cursor-pointer font-semibold text-slate-700">See what it will check</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-600">
              {labels.map(label => <li key={label}>{label}</li>)}
            </ul>
          </details>
          <details className="rounded-xl border border-slate-100 px-4 py-3 text-sm text-slate-700">
            <summary className="cursor-pointer font-semibold text-slate-700">Change the limit</summary>
            <div className="mt-3">
              <LimitControl key={estimate.estimateId} estimate={estimate} busy={busy} onRecalculate={onRecalculate} />
            </div>
          </details>
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-100 px-6 py-4">
          {websiteOnly && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Only the website was entered. We'll try to find the Google profile from it, which can fail or pick a nearby place for businesses without a storefront. Adding the Google profile link or the city gives a more accurate report.
            </p>
          )}
          {blocked && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{blocked}</p>}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={onConfirm} disabled={busy || Boolean(blocked)} className="rounded-lg bg-[#0369A1] px-5 py-2 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50">
              {busy ? 'Working…' : 'Start report'}
            </button>
            <button onClick={onClose} disabled={busy} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
          </div>
        </div>
      </div>
    </div>
  )
}
