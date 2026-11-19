import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import PitchRunSteps from '../components/PitchRunSteps'
import type { StepRun } from '../components/PitchRunSteps'
import ShareLinks from '../components/ShareLinks'

interface Run extends StepRun {
  id: string; host: string; startedAt: string; error?: string
  capUsd: number; modelUsd?: number; apifyUsd?: number; seoFailures?: number; defectsFirst?: string[]; defectsFinal?: string[]; notes?: string[]
}

const LAST = 'lp_pitch_run'
const WORKING: Run['status'][] = ['queued', 'extracting', 'writing']

// Test screen: run the page job for a host that already has prepared facts. Leads use the New design panel on their own page.
export default function PitchRuns() {
  const [host, setHost] = useState('')
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [html, setHtml] = useState<string | null>(null)

  const load = useCallback(async (id: string) => {
    try { setRun(await api.get<Run>(`/pitch-one-shot/${id}`)) } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the run') }
  }, [])

  useEffect(() => { const id = localStorage.getItem(LAST); if (id) void load(id) }, [load])
  useEffect(() => {
    if (!run || !WORKING.includes(run.status)) return
    const t = setInterval(() => void load(run.id), 3000)
    return () => clearInterval(t)
  }, [run, load])

  async function start() {
    setError(''); setBusy(true); setHtml(null)
    try {
      const { runId } = await api.post<{ runId: string }>('/pitch-one-shot', { host: host.trim().toLowerCase() })
      localStorage.setItem(LAST, runId)
      await load(runId)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start the run') } finally { setBusy(false) }
  }

  // Fetched with the login header and shown in a sandboxed frame (no access to this app's storage or cookies).
  async function showPage() {
    if (!run) return
    const res = await fetch(`/api/pitch-one-shot/${run.id}/page`, { headers: { Authorization: `Bearer ${localStorage.getItem('lp_token') ?? ''}` } })
    if (res.ok) setHtml(await res.text()); else setError('Could not load the page')
  }

  const working = run ? WORKING.includes(run.status) : false
  return (
    <div className="px-8 py-7 min-h-full">
      <div className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Page runs</h1>
        <p className="text-sm text-slate-400 mt-0.5">Run the page job for a site with prepared facts. For leads, use New design on the lead's page.</p>
      </div>

      <div className="bg-white rounded-2xl shadow-card p-6 mb-6">
        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide" htmlFor="host">Client site</label>
        <div className="flex gap-3 mt-2">
          <input id="host" value={host} onChange={e => setHost(e.target.value)} placeholder="numaspa.com" className="flex-1 max-w-sm border border-slate-200 rounded-lg px-3 py-2 text-sm" />
          <button onClick={start} disabled={busy || working || !host.trim()} className="bg-sky-600 text-white text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-40 cursor-pointer">{working ? 'Running…' : 'Start run'}</button>
        </div>
        {error && <p role="alert" className="text-sm text-red-600 mt-3">{error}</p>}
      </div>

      {run && (
        <div className="bg-white rounded-2xl shadow-card p-6">
          <div className="mb-4">
            <p className="text-sm font-semibold text-slate-900">{run.host}</p>
            <p className="text-xs text-slate-400">{new Date(run.startedAt).toLocaleString()}</p>
          </div>
          <div className="mb-6"><PitchRunSteps run={run} /></div>
          {run.status === 'done' && (
            <>
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-5">
                <div><dt className="text-xs text-slate-400">Model cost</dt><dd className="font-semibold">${(run.modelUsd ?? 0).toFixed(2)}</dd></div>
                <div><dt className="text-xs text-slate-400">Scraper cost</dt><dd className="font-semibold">${(run.apifyUsd ?? 0).toFixed(2)}</dd></div>
                <div><dt className="text-xs text-slate-400">Defects (first → final)</dt><dd className="font-semibold">{run.defectsFirst?.length ?? 0} → {run.defectsFinal?.length ?? 0}</dd></div>
                <div><dt className="text-xs text-slate-400">SEO failures</dt><dd className="font-semibold">{run.seoFailures ?? 0}</dd></div>
              </dl>
              {!!run.defectsFinal?.length && <ul className="text-xs text-amber-700 mb-4 list-disc pl-5">{run.defectsFinal.map(d => <li key={d}>{d}</li>)}</ul>}
              <div className="flex items-start gap-3 mb-4">
                <button onClick={showPage} className="border border-slate-200 text-sm font-semibold rounded-lg px-4 py-2 cursor-pointer hover:bg-slate-50">View saved page</button>
                <div className="flex-1"><ShareLinks runId={run.id} /></div>
              </div>
              {html && <iframe title="Saved page" sandbox="allow-scripts" srcDoc={html} className="w-full h-[800px] border border-slate-200 rounded-lg" />}
            </>
          )}
        </div>
      )}
    </div>
  )
}
