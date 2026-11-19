import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import PitchRunSteps from './PitchRunSteps'
import type { StepRun } from './PitchRunSteps'
import ShareLinks from './ShareLinks'

// The new page for a lead: create it, update it as many times as wanted (each run is a new version), watch the steps with a
// timer, view any version, and give out expiring links. Replaces "deploy only": nothing is public until a link is created.

interface Version { runId: string; version: number; createdAt: string; modelUsd: number; apifyUsd: number; defects: number; seoFailures: number }
interface Latest extends StepRun { id: string; version?: number }
interface State { versions: Version[]; latest: Latest | null }

const WORKING = ['queued', 'extracting', 'writing']

export default function LeadPitchPanel({ leadId, hasWebsite }: { leadId: string; hasWebsite: boolean }) {
  const [state, setState] = useState<State>({ versions: [], latest: null })
  const [refresh, setRefresh] = useState(false)
  const [error, setError] = useState('')
  const [starting, setStarting] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [html, setHtml] = useState<{ runId: string; text: string } | null>(null)

  const load = useCallback(() => api.get<State>(`/pitch-one-shot/lead/${leadId}`).then(setState).catch(() => undefined), [leadId])
  useEffect(() => { void load() }, [load])
  const working = !!state.latest && WORKING.includes(state.latest.status)
  useEffect(() => {
    if (!working) return
    const t = setInterval(() => void load(), 3000)
    return () => clearInterval(t)
  }, [working, load])

  async function start() {
    setError(''); setStarting(true)
    try { await api.post(`/pitch-one-shot/lead/${leadId}/run`, { refresh }); await load() } catch (e) { setError(e instanceof Error ? e.message : 'Could not start') } finally { setStarting(false) }
  }

  // Fetched with the login header and shown in a sandboxed frame, so the generated page cannot reach this app's storage.
  async function view(runId: string) {
    const res = await fetch(`/api/pitch-one-shot/${runId}/page`, { headers: { Authorization: `Bearer ${localStorage.getItem('lp_token') ?? ''}` } })
    if (res.ok) setHtml({ runId, text: await res.text() }); else setError('Could not load the page')
  }

  const top = state.versions[0]
  return (
    <div className="bg-white rounded-2xl shadow-card p-6">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider">New design</h2>
          <p className="text-sm text-slate-500 mt-1">Written fresh from this business's own site, checked by code, kept as a version. Nothing is public until you create a link.</p>
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          <button onClick={start} disabled={starting || working || !hasWebsite} className="bg-[#0369A1] hover:bg-[#0284C7] text-white text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-40 cursor-pointer">
            {working ? 'Working…' : top ? 'Make a new version' : 'Create page'}
          </button>
          {top && <label className="flex items-center gap-1.5 text-xs text-slate-500"><input type="checkbox" checked={refresh} onChange={e => setRefresh(e.target.checked)} /> Read the site's facts again</label>}
        </div>
      </div>
      {!hasWebsite && <p className="text-sm text-slate-400">This lead has no website to read.</p>}
      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}

      {state.latest && (working || state.latest.status === 'failed') && <div className="mb-5"><PitchRunSteps run={state.latest} /></div>}

      {state.versions.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {state.versions.map(v => (
            <li key={v.runId} className="py-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Version {v.version}</p>
                  <p className="text-xs text-slate-400">{new Date(v.createdAt).toLocaleString()} · ${(v.modelUsd + v.apifyUsd).toFixed(2)} · {v.defects ? `${v.defects} issue${v.defects === 1 ? '' : 's'} left` : 'no issues found'}{v.seoFailures ? ` · ${v.seoFailures} SEO failures` : ''}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => (html?.runId === v.runId ? setHtml(null) : void view(v.runId))} className="border border-slate-200 text-xs font-semibold rounded-lg px-3 py-1.5 cursor-pointer hover:bg-slate-50">{html?.runId === v.runId ? 'Hide' : 'View'}</button>
                  <button onClick={() => setOpen(open === v.runId ? null : v.runId)} className="bg-slate-900 text-white text-xs font-semibold rounded-lg px-3 py-1.5 cursor-pointer">{open === v.runId ? 'Close' : 'Share link'}</button>
                </div>
              </div>
              {open === v.runId && <div className="mt-3"><ShareLinks runId={v.runId} /></div>}
              {html?.runId === v.runId && <iframe title={`Version ${v.version}`} sandbox="allow-scripts" srcDoc={html.text} className="w-full h-[760px] border border-slate-200 rounded-lg mt-3" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
