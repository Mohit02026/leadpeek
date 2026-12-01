import { useState } from 'react'
import { api } from '../lib/api'
import type { HealthResult, ServiceHealth } from '../lib/seoTypes'

// One button that asks the server whether Anthropic, OpenSEO and Apify are usable. A green line shows only when all three are;
// otherwise each service that is not healthy is named with the reason. Anthropic cannot stop a run (the wording falls back to
// template text), so the form blocks starting only for the other two.

export function blockingProblem(health: HealthResult | null): string {
  const bad = health?.services.filter(s => s.service !== 'anthropic' && s.state !== 'ok') ?? []
  return bad.length ? `${bad.map(s => s.label).join(' and ')} not ready. Fix that first, or the run will fail.` : ''
}

function ProblemLine({ s }: { s: ServiceHealth }) {
  const stops = s.service !== 'anthropic'
  return (
    <p className={`rounded-lg px-3 py-2 text-xs ${stops ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-800'}`}>
      <span className="font-semibold">{s.label}:</span> {s.message}
    </p>
  )
}

export default function SeoServiceCheck({ health, onResult }: { health: HealthResult | null; onResult: (h: HealthResult | null) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run() {
    setBusy(true)
    setError('')
    try {
      onResult(await api.get<HealthResult>('/seo/health'))
    } catch (err) {
      onResult(null)
      setError(err instanceof Error ? err.message : 'Could not check the services')
    } finally {
      setBusy(false)
    }
  }

  const problems = health?.services.filter(s => s.state !== 'ok') ?? []
  return (
    <div className="space-y-2" aria-live="polite">
      <button type="button" onClick={() => void run()} disabled={busy}
        className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
        {busy ? 'Checking…' : 'Check services'}
      </button>
      {health?.ok && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">All services are ready: Anthropic, OpenSEO and Apify.</p>}
      {problems.map(s => <ProblemLine key={s.service} s={s} />)}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
