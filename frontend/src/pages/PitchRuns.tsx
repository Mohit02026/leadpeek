import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'

interface Run {
  id: string; host: string; status: 'queued' | 'extracting' | 'writing' | 'done' | 'failed'; startedAt: string; error?: string
  capUsd: number; modelUsd?: number; apifyUsd?: number; seoFailures?: number; defectsFirst?: string[]; defectsFinal?: string[]; notes?: string[]
  calls?: Array<{ label: string; usd: number; stop: string }>
}

const LAST = 'lp_pitch_run'
const UNITS = { minutes: 1, hours: 60, days: 1440 } as const
type Unit = keyof typeof UNITS
const WORKING: Run['status'][] = ['queued', 'extracting', 'writing']
const STATUS_TEXT: Record<Run['status'], string> = { queued: 'Queued', extracting: 'Reading the live site', writing: 'Writing and checking the page', done: 'Done', failed: 'Failed' }

export default function PitchRuns() {
  const [host, setHost] = useState('')
  const [run, setRun] = useState<Run | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [html, setHtml] = useState<string | null>(null)
  const [amount, setAmount] = useState('24')
  const [unit, setUnit] = useState<Unit>('hours')
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async (id: string) => {
    try { setRun(await api.get<Run>(`/pitch-one-shot/${id}`)) } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the run') }
  }, [])

  useEffect(() => { const id = localStorage.getItem(LAST); if (id) void load(id) }, [load])
  useEffect(() => {
    if (!run || !WORKING.includes(run.status)) return
    const t = setInterval(() => void load(run.id), 5000)
    return () => clearInterval(t)
  }, [run, load])

  async function start() {
    setError(''); setBusy(true); setHtml(null); setLink(null)
    try {
      const { runId } = await api.post<{ runId: string }>('/pitch-one-shot', { host: host.trim().toLowerCase() })
      localStorage.setItem(LAST, runId)
      await load(runId)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start the run') } finally { setBusy(false) }
  }

  // The page is fetched with the login header and shown in a sandboxed frame (no access to this app's storage or cookies).
  async function showPage() {
    if (!run) return
    const res = await fetch(`/api/pitch-one-shot/${run.id}/page`, { headers: { Authorization: `Bearer ${localStorage.getItem('lp_token') ?? ''}` } })
    if (res.ok) setHtml(await res.text()); else setError('Could not load the page')
  }

  async function makeLink() {
    if (!run) return
    const minutes = Math.round(Number(amount) * UNITS[unit])
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 525_600) { setError('Expiry must be between 1 minute and 1 year'); return }
    setError('')
    try {
      const r = await api.post<{ url: string; expiresAt: string }>(`/pitch-one-shot/${run.id}/share`, { minutes })
      setLink({ url: `${window.location.origin}${r.url}`, expiresAt: r.expiresAt }); setCopied(false)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create the link') }
  }

  const working = run ? WORKING.includes(run.status) : false
  return (
    <div className="px-8 py-7 min-h-full">
      <div className="mb-7">
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Page runs</h1>
        <p className="text-sm text-slate-400 mt-0.5">Write a new landing page for a prepared client, check it, keep it, share it</p>
      </div>

      <div className="bg-white rounded-2xl shadow-card p-6 mb-6">
        <label className="text-xs font-semibold text-slate-500 uppercase tracking-wide" htmlFor="host">Client site</label>
        <div className="flex gap-3 mt-2">
          <input id="host" value={host} onChange={e => setHost(e.target.value)} placeholder="numaspa.com" className="flex-1 max-w-sm border border-slate-200 rounded-lg px-3 py-2 text-sm" />
          <button onClick={start} disabled={busy || working || !host.trim()} className="bg-sky-600 text-white text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-40 cursor-pointer">
            {working ? 'Running…' : 'Start run'}
          </button>
        </div>
        <p className="text-xs text-slate-400 mt-2">Each run is capped in dollars on the server. Only prepared clients can be run.</p>
        {error && <p role="alert" className="text-sm text-red-600 mt-3">{error}</p>}
      </div>

      {run && (
        <div className="bg-white rounded-2xl shadow-card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-sm font-semibold text-slate-900">{run.host}</p>
              <p className="text-xs text-slate-400">{new Date(run.startedAt).toLocaleString()}</p>
            </div>
            <span className={`text-xs font-semibold rounded-full px-3 py-1 ${run.status === 'done' ? 'bg-emerald-100 text-emerald-700' : run.status === 'failed' ? 'bg-red-100 text-red-600' : 'bg-sky-100 text-sky-700'}`}>{STATUS_TEXT[run.status]}</span>
          </div>

          {run.status === 'failed' && <p className="text-sm text-red-600">{run.error}</p>}

          {run.status === 'done' && (
            <>
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm mb-5">
                <div><dt className="text-xs text-slate-400">Model cost</dt><dd className="font-semibold">${(run.modelUsd ?? 0).toFixed(2)}</dd></div>
                <div><dt className="text-xs text-slate-400">Scraper cost</dt><dd className="font-semibold">${(run.apifyUsd ?? 0).toFixed(2)}</dd></div>
                <div><dt className="text-xs text-slate-400">Defects (first → final)</dt><dd className="font-semibold">{run.defectsFirst?.length ?? 0} → {run.defectsFinal?.length ?? 0}</dd></div>
                <div><dt className="text-xs text-slate-400">SEO failures</dt><dd className="font-semibold">{run.seoFailures ?? 0}</dd></div>
              </dl>
              {!!run.defectsFinal?.length && <ul className="text-xs text-amber-700 mb-4 list-disc pl-5">{run.defectsFinal.map(d => <li key={d}>{d}</li>)}</ul>}
              {!!run.notes?.length && <p className="text-xs text-slate-400 mb-4">{run.notes.join(' · ')}</p>}

              <div className="flex flex-wrap items-end gap-3 mb-4">
                <button onClick={showPage} className="border border-slate-200 text-sm font-semibold rounded-lg px-4 py-2 cursor-pointer hover:bg-slate-50">View saved page</button>
                <div>
                  <label className="text-xs font-semibold text-slate-500 block mb-1" htmlFor="expiry">Share link expires after</label>
                  <div className="flex gap-2">
                    <input id="expiry" type="number" min={1} value={amount} onChange={e => setAmount(e.target.value)} className="w-24 border border-slate-200 rounded-lg px-3 py-2 text-sm" />
                    <select aria-label="Expiry unit" value={unit} onChange={e => setUnit(e.target.value as Unit)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm">
                      <option value="minutes">minutes</option><option value="hours">hours</option><option value="days">days</option>
                    </select>
                    <button onClick={makeLink} className="bg-slate-900 text-white text-sm font-semibold rounded-lg px-4 py-2 cursor-pointer">Create share link</button>
                  </div>
                </div>
              </div>

              {link && (
                <div className="bg-slate-50 rounded-lg p-3 text-sm mb-4">
                  <p className="break-all font-mono text-xs text-slate-700">{link.url}</p>
                  <div className="flex items-center gap-3 mt-2">
                    <button onClick={() => { void navigator.clipboard.writeText(link.url); setCopied(true) }} className="text-sky-600 font-semibold text-xs cursor-pointer">{copied ? 'Copied' : 'Copy link'}</button>
                    <span className="text-xs text-slate-400">Expires {new Date(link.expiresAt).toLocaleString()}</span>
                  </div>
                </div>
              )}
              {html && <iframe title="Saved page" sandbox="allow-scripts" srcDoc={html} className="w-full h-[800px] border border-slate-200 rounded-lg" />}
            </>
          )}
        </div>
      )}
    </div>
  )
}
