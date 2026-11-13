import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { INDUSTRY_GROUPS } from '../data/templates'
import SeoRunProgress from '../components/SeoRunProgress'
import { SEO_TEMPLATES } from '../lib/seoTypes'
import type { SeoReportDetail, SeoReportRow, SeoStatus } from '../lib/seoTypes'

const STATUS_STYLE: Record<SeoStatus, string> = {
  running: 'bg-sky-100 text-sky-700',
  complete: 'bg-emerald-100 text-emerald-700',
  partial: 'bg-amber-100 text-amber-700',
  failed: 'bg-red-100 text-red-600',
}

const POLL_MS = 3000
const INPUT = 'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/30'

function fmt(iso: string) {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

async function fetchPdf(id: string): Promise<string> {
  const res = await fetch(`/api/seo/${id}/pdf`, { headers: { Authorization: `Bearer ${localStorage.getItem('lp_token') ?? ''}` } })
  if (!res.ok) throw new Error('Could not build the PDF')
  return URL.createObjectURL(await res.blob())
}

function RunForm({ onStarted }: { onStarted: (row: SeoReportRow) => void }) {
  const [url, setUrl] = useState('')
  const [type, setType] = useState('')
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [keywords, setKeywords] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      onStarted(await api.post<SeoReportRow>('/seo', { url, businessType: type, businessName: name, city, keywords }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the report')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl shadow-card p-5 space-y-4">
      <div className="flex flex-col md:flex-row gap-3">
        <label className="flex-1">
          <span className="block text-xs font-semibold text-slate-500 mb-1.5">Website URL</span>
          <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" required className={INPUT} />
        </label>
        <label className="md:w-64">
          <span className="block text-xs font-semibold text-slate-500 mb-1.5">Business type</span>
          <select value={type} onChange={e => setType(e.target.value)} required className={`${INPUT} bg-white`}>
            <option value="" disabled>Select a type…</option>
            {INDUSTRY_GROUPS.map(g => (
              <optgroup key={g.id} label={g.label}>
                {g.types.map(t => <option key={t} value={t}>{t}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className="flex flex-col md:flex-row gap-3">
        <label className="flex-1">
          <span className="block text-xs font-semibold text-slate-500 mb-1.5">Business name <span className="font-normal text-slate-400">(for the Google profile and map pack)</span></span>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="Glow Medspa Houston" className={INPUT} />
        </label>
        <label className="md:w-64">
          <span className="block text-xs font-semibold text-slate-500 mb-1.5">City</span>
          <input value={city} onChange={e => setCity(e.target.value)} placeholder="Houston, TX" className={INPUT} />
        </label>
      </div>
      <label className="block">
        <span className="block text-xs font-semibold text-slate-500 mb-1.5">Searches to check <span className="font-normal text-slate-400">(optional, comma separated, up to 8 — we add the obvious local ones)</span></span>
        <input value={keywords} onChange={e => setKeywords(e.target.value)} placeholder="med spa houston, laser hair removal houston" className={INPUT} />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy}
          className="rounded-lg bg-[#0369A1] px-5 py-2 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-50">
          {busy ? 'Starting…' : 'Run report'}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </form>
  )
}

function PdfSection({ report }: { report: SeoReportDetail }) {
  const [error, setError] = useState('')

  async function view() {
    const tab = window.open('', '_blank')
    try {
      const href = await fetchPdf(report.id)
      if (tab) tab.location.href = href
    } catch (err) {
      tab?.close()
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  async function download() {
    try {
      const a = document.createElement('a')
      a.href = await fetchPdf(report.id)
      a.download = `seo-report-${report.domain}-v${report.version}.pdf`
      a.click()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    }
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-800 mb-2">PDF report</h3>
      <div className="flex gap-2">
        <button onClick={view} className="rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#075985]">View PDF</button>
        <button onClick={download} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Download</button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function WebsiteSection({ report }: { report: SeoReportDetail }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function open() {
    setBusy(true)
    setError('')
    try {
      const { leadId } = await api.post<{ leadId: string }>(`/seo/${report.id}/lead`, {})
      navigate(`/leads/${leadId}/template?type=${encodeURIComponent(report.business_type)}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
      setBusy(false)
    }
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-800 mb-1">Website template</h3>
      <p className="text-xs text-slate-500 mb-2">Pick a design for this business and deploy it, using the same editor as your leads. Opens with the name, phone and business type already filled in.</p>
      <button onClick={open} disabled={busy}
        className="rounded-lg border border-[#0369A1]/30 bg-sky-50 px-4 py-2 text-sm font-semibold text-[#0369A1] hover:bg-sky-100 disabled:opacity-50">
        {busy ? 'Opening…' : report.lead_id ? 'Open template editor' : 'Choose template'}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  )
}

function LandingSection({ report, onChanged }: { report: SeoReportDetail; onChanged: () => void }) {
  const [selected, setSelected] = useState<string | null>(report.template_id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function generate() {
    if (!selected) return
    setBusy(true)
    setError('')
    try {
      await api.post(`/seo/${report.id}/template`, { templateId: selected })
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-800 mb-2">Landing page</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {SEO_TEMPLATES.map(t => (
          <button key={t.id} type="button" onClick={() => setSelected(t.id)}
            className={`text-left rounded-xl border p-3 transition-colors ${selected === t.id ? 'border-[#0369A1] bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}>
            <p className="text-sm font-semibold text-slate-800">{t.name}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t.description}</p>
          </button>
        ))}
        <div className="rounded-xl border border-dashed border-slate-200 p-3 opacity-60">
          <p className="text-sm font-semibold text-slate-800">AI-generated template</p>
          <p className="text-xs text-slate-500 mt-0.5">Coming later.</p>
        </div>
      </div>
      <button onClick={generate} disabled={!selected || busy}
        className="mt-3 rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-40">
        {busy ? 'Generating…' : report.slug ? 'Regenerate page' : 'Generate landing page'}
      </button>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      {report.previewUrl && (
        <div className="mt-4 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
          <span className="flex-1 truncate text-xs text-slate-600">{report.previewUrl}</span>
          <button onClick={() => navigator.clipboard.writeText(report.previewUrl ?? '')} className="text-xs font-semibold text-slate-600 hover:text-slate-900">Copy</button>
          <a href={report.previewUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-[#0369A1] hover:underline">Open in new tab ↗</a>
        </div>
      )}
    </div>
  )
}

function OutputPanel({ report, onChanged }: { report: SeoReportDetail; onChanged: () => void }) {
  const title = `${report.domain} · v${report.version}`
  return (
    <div className="bg-white rounded-2xl shadow-card p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[report.status]}`}>{report.status}</span>
      </div>
      {report.status === 'running' && <SeoRunProgress progress={report.progress} startedAt={report.created_at} />}
      {report.status === 'failed' && <p className="text-sm text-red-600">{report.error ?? 'The report failed.'}</p>}
      {(report.status === 'complete' || report.status === 'partial') && (
        <div className="space-y-6">
          {report.status === 'partial' && <p className="text-sm text-amber-700">Some checks failed — the report lists them.</p>}
          <PdfSection report={report} />
          <WebsiteSection report={report} />
          <LandingSection key={report.id} report={report} onChanged={onChanged} />
        </div>
      )}
    </div>
  )
}

export default function SeoReports() {
  const [rows, setRows] = useState<SeoReportRow[]>([])
  const [selected, setSelected] = useState<SeoReportDetail | null>(null)

  const loadRows = useCallback(() => api.get<SeoReportRow[]>('/seo').then(setRows), [])
  const loadDetail = useCallback((id: string) => api.get<SeoReportDetail>(`/seo/${id}`).then(setSelected), [])

  useEffect(() => { void loadRows() }, [loadRows])

  const running = selected?.status === 'running' || rows.some(r => r.status === 'running')
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      void loadRows()
      if (selected) void loadDetail(selected.id)
    }, POLL_MS)
    return () => clearInterval(timer)
  }, [running, selected, loadRows, loadDetail])

  async function started(row: SeoReportRow) {
    await loadRows()
    await loadDetail(row.id)
  }

  return (
    <div className="px-8 py-7 min-h-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">SEO Reports</h1>
        <p className="text-sm text-slate-400 mt-0.5">Audit any website and get a PDF plus a shareable page</p>
      </div>

      <RunForm onStarted={started} />
      {selected && <OutputPanel report={selected} onChanged={() => void loadDetail(selected.id)} />}

      <div className="bg-white rounded-2xl shadow-card overflow-hidden">
        {rows.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-400">No reports yet</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-xs uppercase tracking-wider text-slate-400">
                <th className="px-5 py-3">Website</th><th className="px-5 py-3">Type</th>
                <th className="px-5 py-3">Status</th><th className="px-5 py-3">Run</th><th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-5 py-3 font-medium text-slate-800">{r.domain} <span className="text-slate-400">v{r.version}</span></td>
                  <td className="px-5 py-3 text-slate-500">{r.business_type}</td>
                  <td className="px-5 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[r.status]}`}>{r.status === 'running' && <span className="h-2 w-2 animate-pulse rounded-full bg-sky-500" />}{r.status}</span></td>
                  <td className="px-5 py-3 text-slate-400">{fmt(r.created_at)}</td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={() => void loadDetail(r.id)} className="text-xs font-semibold text-[#0369A1] hover:underline">Open</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
